import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z, ZodError } from 'zod';
import crypto from 'crypto';
import { Pool, PoolClient } from 'pg';
import { config } from './config';
import { pool } from './db';
import { audit } from './audit';
import { now, nowMs } from './clock';
import { authenticate, clearSessionCookie, DUMMY_HASH, requireOwner, setSessionCookie, signToken } from './auth';
import { getMember, MEMBER_FILTERS, memberCounts, searchMembers } from './members';
import { pgErrorResponse } from './errors';
import { malawiPhone, normMalawiPhone } from './phone';
import { addDays, dayRangeSql, HttpError, normPhone, todayStr } from './util';

const METHODS = ['cash', 'airtel_money', 'tnm_mpamba', 'bank', 'card'] as const;
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const uuid = z.string().uuid();
const emptyToUndef = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optText = z.preprocess(emptyToUndef, z.string().trim().max(500).optional());
// One money schema everywhere: whole MWK, 0 (or 1) .. 100,000,000.
const money = (min: 0 | 1) => z.number().int().min(min).max(config.maxMoney);
const password = z.string().min(8, 'Password must be at least 8 characters')
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 72, 'Password is too long (max 72 bytes)');
const accountPhone = malawiPhone;
const accountEmail = z.union([z.literal('').transform(() => null), z.string().trim().toLowerCase().email()]).nullable().optional();
// Login lookup: the normalised 0XXXXXXXXX form, plus plain digits so accounts stored before the Malawi rule still match.
const loginPhoneKeys = (s: string) => [normMalawiPhone(s), normPhone(s)].filter((x): x is string => !!x);
const PHONE_USED = 'That phone or email is already used';

async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  let broken: Error | undefined;
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    try {
      await c.query('ROLLBACK');
    } catch (re) {
      broken = re as Error; // connection is unusable: tell the pool to drop it
    }
    throw e;
  } finally {
    c.release(broken);
  }
}

/** Turn a unique violation on owners into the friendly "already used" message. */
async function dupAsUsed<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e: any) {
    if (e?.code === '23505') throw new HttpError(409, PHONE_USED);
    throw e;
  }
}

async function insertPayment(
  c: PoolClient,
  p: { member_id: string; subscription_id?: string | null; amount_mwk: number; method: string; reference?: string; owner_id: string; client_id?: string },
): Promise<{ pay: any; replay: boolean }> {
  const find = async () => {
    const e = (await c.query('SELECT * FROM payments WHERE client_id=$1', [p.client_id])).rows[0];
    if (e && e.member_id !== p.member_id) throw new HttpError(409, 'That request id was already used for something else');
    return e;
  };
  if (p.client_id) {
    const e = await find();
    if (e) return { pay: e, replay: true };
  }
  const seq = (await c.query("SELECT nextval('receipt_seq') AS n")).rows[0].n;
  const receipt_no = `R-${todayStr().slice(0, 4)}-${String(seq).padStart(6, '0')}`;
  const r = await c.query(
    `INSERT INTO payments(member_id, subscription_id, amount_mwk, method, reference, receipt_no, recorded_by, paid_at, client_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (client_id) DO NOTHING RETURNING *`,
    [p.member_id, p.subscription_id ?? null, p.amount_mwk, p.method, p.reference ?? null, receipt_no, p.owner_id, now(), p.client_id ?? null],
  );
  if (!r.rows[0]) return { pay: await find(), replay: true };
  const pay = r.rows[0];
  await audit(c, p.owner_id, 'payment.create', 'payment', pay.id, {
    receipt_no, amount_mwk: p.amount_mwk, method: p.method, member_id: p.member_id,
  });
  return { pay, replay: false };
}

const RECEIPT_SQL = `
SELECT p.*, m.full_name AS member_name, m.member_code, m.phone AS member_phone, o.full_name AS recorded_by_name,
  pl.name AS plan_name, s.start_date, s.end_date
FROM payments p JOIN members m ON m.id = p.member_id
LEFT JOIN owners o ON o.id = p.recorded_by
LEFT JOIN subscriptions s ON s.id = p.subscription_id
LEFT JOIN plans pl ON pl.id = s.plan_id`;

const ACCOUNT_COLS = 'id, full_name, phone, email, role, is_active, created_at';

/** Count a failed attempt; lock the account for 15 minutes after 5. */
async function registerFailure(id: string) {
  await pool.query(
    `UPDATE owners SET
       failed_login_count = CASE WHEN failed_login_count + 1 >= $2 THEN 0 ELSE failed_login_count + 1 END,
       locked_until = CASE WHEN failed_login_count + 1 >= $2 THEN $3::timestamptz ELSE locked_until END
     WHERE id = $1`,
    [id, config.maxFailedLogins, new Date(nowMs() + config.lockMinutes * 60000)]);
}

export function createApp(opts: { rateLimit?: boolean; proxySecret?: string } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  // liveness probe for the host: open, no DB call
  app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
  // When a proxy secret is configured, only the Cloudflare proxy function may reach the API.
  const proxySecret = opts.proxySecret ?? config.proxySecret;
  if (proxySecret) {
    const want = Buffer.from(proxySecret);
    app.use('/api', (req, res, next) => {
      const got = Buffer.from(req.get('x-proxy-secret') ?? '');
      if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return void res.status(403).json({ error: 'Forbidden' });
      next();
    });
  }
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const api = express.Router();

  // never cache API answers
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // CSRF hardening: writes must be same-origin JSON
  api.use((req, _res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const site = req.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none') return next(new HttpError(403, 'Cross-site request blocked'));
    if (!req.is('application/json')) return next(new HttpError(415, 'Content-Type must be application/json'));
    next();
  });

  // ---------- auth ----------
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    skip: () => (opts.rateLimit === undefined ? config.disableRateLimit : !opts.rateLimit),
    message: { error: 'Too many login attempts. Try again in 15 minutes.' },
  });

  api.post('/auth/login', loginLimiter, async (req, res) => {
    const body = z.object({ identifier: z.string().trim().min(1).max(200), password: z.string().min(1).max(500) }).parse(req.body);
    // an identifier with "@" is an email; anything else is a phone number
    const r = body.identifier.includes('@')
      ? await pool.query('SELECT * FROM owners WHERE lower(email) = lower($1)', [body.identifier])
      : await pool.query('SELECT * FROM owners WHERE phone = ANY($1::text[])', [loginPhoneKeys(body.identifier)]);
    const o = r.rows[0];
    // always run bcrypt so a missing account costs the same as a wrong password
    const match = await bcrypt.compare(body.password, o ? o.password_hash : DUMMY_HASH);
    const locked = o?.locked_until && new Date(o.locked_until).getTime() > nowMs();
    const ok = !!o && match && o.is_active && !locked;
    if (!ok) {
      if (o && !locked) await registerFailure(o.id);
      throw new HttpError(401, 'Wrong phone/email or password');
    }
    await pool.query('UPDATE owners SET failed_login_count = 0, locked_until = NULL WHERE id = $1', [o.id]);
    setSessionCookie(res, signToken(o));
    res.json({ owner: { id: o.id, full_name: o.full_name, phone: o.phone, email: o.email, role: o.role } });
  });

  api.post('/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  api.use((req, res, next) => (req.path === '/auth/login' || req.path === '/auth/logout' ? next() : authenticate(req, res, next)));

  api.get('/auth/me', (req, res) => res.json({ owner: req.owner, gym_name: config.gymName, expiring_days: config.expiringDays }));

  // ---------- my account (both roles) ----------
  api.patch('/account', async (req, res) => {
    const b = z.object({ full_name: z.string().trim().min(2).max(120), phone: accountPhone, email: accountEmail }).parse(req.body);
    const r = await dupAsUsed(() => pool.query(
      `UPDATE owners SET full_name=$2, phone=$3, email=$4 WHERE id=$1 RETURNING ${ACCOUNT_COLS}`,
      [req.owner!.id, b.full_name, b.phone, b.email ?? null]));
    await audit(pool, req.owner!.id, 'account.update', 'owner', req.owner!.id, { full_name: b.full_name });
    res.json({ owner: r.rows[0] });
  });
  api.post('/account/password', async (req, res) => {
    const b = z.object({ current_password: z.string().min(1).max(500), new_password: password, confirm_password: z.string() }).parse(req.body);
    if (b.new_password !== b.confirm_password) throw new HttpError(400, 'Passwords do not match');
    const o = (await pool.query('SELECT * FROM owners WHERE id=$1', [req.owner!.id])).rows[0];
    const locked = o.locked_until && new Date(o.locked_until).getTime() > nowMs();
    const match = await bcrypt.compare(b.current_password, o.password_hash);
    if (!match || locked) {
      if (!locked) await registerFailure(o.id);
      throw new HttpError(400, 'Current password is wrong');
    }
    const hash = await bcrypt.hash(b.new_password, 10);
    const u = (await pool.query(
      'UPDATE owners SET password_hash=$2, token_version = token_version + 1, failed_login_count = 0 WHERE id=$1 RETURNING id, role, token_version',
      [o.id, hash])).rows[0];
    await audit(pool, o.id, 'account.password_change', 'owner', o.id, {});
    setSessionCookie(res, signToken(u)); // this device stays signed in, every other one is signed out
    res.json({ ok: true });
  });
  api.post('/account/logout-all', async (req, res) => {
    await pool.query('UPDATE owners SET token_version = token_version + 1 WHERE id=$1', [req.owner!.id]);
    await audit(pool, req.owner!.id, 'account.logout_all', 'owner', req.owner!.id, {});
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // ---------- plans ----------
  const planBody = z.object({
    name: z.string().trim().min(1).max(60),
    duration_days: z.number().int().min(1).max(3650),
    price_mwk: money(0),
    is_active: z.boolean().optional(),
  });
  api.get('/plans', async (req, res) => {
    const all = req.query.all === '1';
    const r = await pool.query(`SELECT * FROM plans ${all ? '' : 'WHERE is_active'} ORDER BY duration_days, name`);
    res.json({ plans: r.rows });
  });
  api.post('/plans', requireOwner, async (req, res) => {
    const b = planBody.parse(req.body);
    const r = await pool.query('INSERT INTO plans(name, duration_days, price_mwk) VALUES ($1,$2,$3) RETURNING *', [b.name, b.duration_days, b.price_mwk]);
    await audit(pool, req.owner!.id, 'plan.create', 'plan', r.rows[0].id, b);
    res.status(201).json({ plan: r.rows[0] });
  });
  api.patch('/plans/:id', requireOwner, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = planBody.partial().parse(req.body);
    const cur = (await pool.query('SELECT * FROM plans WHERE id=$1', [id])).rows[0];
    if (!cur) throw new HttpError(404, 'Plan not found');
    const m = { ...cur, ...b };
    const r = await pool.query('UPDATE plans SET name=$2, duration_days=$3, price_mwk=$4, is_active=$5 WHERE id=$1 RETURNING *', [
      id, m.name, m.duration_days, m.price_mwk, m.is_active,
    ]);
    await audit(pool, req.owner!.id, 'plan.update', 'plan', id, b);
    res.json({ plan: r.rows[0] });
  });

  // ---------- members ----------
  const memberFields = {
    full_name: z.string().trim().min(2).max(120),
    phone: malawiPhone,
    gender: z.preprocess(emptyToUndef, z.enum(['male', 'female']).optional()),
  };
  api.get('/members', async (req, res) => {
    const q = z.object({
      q: z.string().max(100).optional(),
      filter: z.preprocess(emptyToUndef, z.enum(MEMBER_FILTERS as [string, ...string[]]).optional()),
      include_archived: z.enum(['1']).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().min(0).max(100000).default(0),
    }).parse(req.query);
    res.json(await searchMembers(pool, {
      q: q.q, filter: q.filter as any, includeArchived: q.include_archived === '1', limit: q.limit, offset: q.offset,
    }));
  });
  api.post('/members', async (req, res) => {
    const b = z.object(memberFields).parse(req.body);
    const member = await tx(async (c) => {
      const n = (await c.query("SELECT nextval('member_code_seq') AS n")).rows[0].n;
      const code = `GM-${String(n).padStart(4, '0')}`;
      const r = await c.query(
        `INSERT INTO members(member_code, full_name, phone, gender, joined_on, created_by)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [code, b.full_name, b.phone, b.gender ?? null, todayStr(), req.owner!.id],
      );
      await audit(c, req.owner!.id, 'member.create', 'member', r.rows[0].id, { member_code: code, full_name: b.full_name });
      return r.rows[0];
    });
    res.status(201).json({ member: await getMember(pool, member.id) });
  });
  api.get('/members/:id', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const member = await getMember(pool, id);
    if (!member) throw new HttpError(404, 'Member not found');
    const subs = await pool.query(
      `SELECT s.*, p.name AS plan_name FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.member_id=$1 ORDER BY s.start_date DESC`, [id]);
    const pays = await pool.query(`${RECEIPT_SQL} WHERE p.member_id=$1 ORDER BY p.paid_at DESC LIMIT 100`, [id]);
    res.json({ member, subscriptions: subs.rows, payments: pays.rows, suggested_start_date: await suggestedStart(pool, id) });
  });
  async function suggestedStart(db: Pool | PoolClient, memberId: string) {
    const today = todayStr();
    const last = (await db.query(
      `SELECT MAX(end_date) AS e FROM subscriptions WHERE member_id=$1 AND status <> 'cancelled'`, [memberId])).rows[0].e as string | null;
    return last && last >= today ? addDays(last, 1) : today;
  }
  api.get('/members/:id/checkins', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const q = z.object({
      limit: z.coerce.number().int().min(1).max(100).default(30),
      before: z.string().datetime({ offset: true }).optional(),
    }).parse(req.query);
    if (!(await getMember(pool, id))) throw new HttpError(404, 'Member not found');
    const today = todayStr();
    const params: unknown[] = [id];
    let where = 'WHERE member_id = $1';
    if (q.before) { params.push(q.before); where += ' AND checked_in_at < $2'; }
    params.push(q.limit + 1);
    const rows = (await pool.query(
      `SELECT id, member_id, checked_in_at, checked_out_at, allowed, (checked_in_at AT TIME ZONE '${config.tz}')::date::text AS day
       FROM check_ins ${where} ORDER BY checked_in_at DESC LIMIT $${params.length}`, params)).rows;
    const more = rows.length > q.limit;
    const page = more ? rows.slice(0, q.limit) : rows;
    const stats = (await pool.query(
      `SELECT COUNT(*)::bigint AS total, COUNT(*) FILTER (WHERE ${dayRangeSql('checked_in_at', '$2', '$3')})::bigint AS this_month
       FROM check_ins WHERE member_id = $1`, [id, `${today.slice(0, 8)}01`, today])).rows[0];
    res.json({
      check_ins: page, today, total: stats.total, this_month: stats.this_month,
      next_before: more ? page[page.length - 1].checked_in_at : null,
    });
  });
  api.patch('/members/:id', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({ ...memberFields, status: z.enum(['active', 'frozen', 'archived']).optional() }).partial().parse(req.body);
    const cur = (await pool.query('SELECT * FROM members WHERE id=$1', [id])).rows[0];
    if (!cur) throw new HttpError(404, 'Member not found');
    const m: any = { ...cur };
    for (const [k, v] of Object.entries(b)) if (v !== undefined) m[k] = v;
    await pool.query(
      `UPDATE members SET full_name=$2, phone=$3, gender=$4, status=$5 WHERE id=$1`,
      [id, m.full_name, m.phone, m.gender, m.status],
    );
    await audit(pool, req.owner!.id, 'member.update', 'member', id, b);
    res.json({ member: await getMember(pool, id) });
  });

  // ---------- subscriptions + payments ----------
  api.post('/members/:id/subscriptions', async (req, res) => {
    const memberId = uuid.parse(req.params.id);
    const b = z.object({
      client_id: uuid.optional(),
      plan_id: uuid,
      start_date: dateStr.optional(),
      discount_mwk: money(0).default(0),
      payment: z.object({
        amount_mwk: money(0),
        method: z.enum(METHODS),
        reference: optText,
      }).optional(),
    }).parse(req.body);
    const result = await tx(async (c) => {
      const replay = async () => {
        const sub = (await c.query('SELECT * FROM subscriptions WHERE client_id=$1', [b.client_id])).rows[0];
        if (!sub) return null;
        if (sub.member_id !== memberId) throw new HttpError(409, 'That request id was already used for something else');
        const payment = (await c.query('SELECT * FROM payments WHERE client_id=$1', [b.client_id])).rows[0] ?? null;
        return { sub, payment, reactivated: false, replay: true };
      };
      if (b.client_id) {
        const r = await replay();
        if (r) return r;
      }
      const member = await getMember(c, memberId);
      if (!member) throw new HttpError(404, 'Member not found');
      const plan = (await c.query('SELECT * FROM plans WHERE id=$1 AND is_active', [b.plan_id])).rows[0];
      if (!plan) throw new HttpError(400, 'Plan not found or inactive');
      if (b.discount_mwk > plan.price_mwk) throw new HttpError(400, 'Discount cannot be more than the price');
      const today = todayStr();
      const start = b.start_date ?? (await suggestedStart(c, memberId));
      if (start < addDays(today, -30) || start > addDays(today, 60)) {
        throw new HttpError(400, 'Start date must be within 30 days back and 60 days ahead');
      }
      const end = addDays(start, plan.duration_days - 1);
      const due = plan.price_mwk - b.discount_mwk;
      const sub = (await c.query(
        `INSERT INTO subscriptions(member_id, plan_id, start_date, end_date, price_mwk, discount_mwk, amount_due_mwk, created_by, client_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (client_id) DO NOTHING RETURNING *`,
        [memberId, plan.id, start, end, plan.price_mwk, b.discount_mwk, due, req.owner!.id, b.client_id ?? null],
      )).rows[0];
      if (!sub) return (await replay())!;
      await audit(c, req.owner!.id, 'subscription.create', 'subscription', sub.id, { plan: plan.name, start, end, due });
      let reactivated = false;
      if (member.status === 'archived') {
        await c.query(`UPDATE members SET status='active' WHERE id=$1`, [memberId]);
        await audit(c, req.owner!.id, 'member.reactivate', 'member', memberId, { reason: 'plan sold', subscription_id: sub.id });
        reactivated = true;
      }
      let payment = null;
      if (b.payment && b.payment.amount_mwk > 0) {
        payment = (await insertPayment(c, {
          member_id: memberId, subscription_id: sub.id, amount_mwk: b.payment.amount_mwk,
          method: b.payment.method, reference: b.payment.reference, owner_id: req.owner!.id, client_id: b.client_id,
        })).pay;
      }
      return { sub, payment, reactivated, replay: false };
    });
    const receipt = result.payment ? (await pool.query(`${RECEIPT_SQL} WHERE p.id=$1`, [result.payment.id])).rows[0] : null;
    res.status(result.replay ? 200 : 201).json({
      subscription: result.sub, payment: result.payment, receipt, member: await getMember(pool, memberId),
      reactivated: result.reactivated, replay: result.replay,
    });
  });

  api.post('/members/:id/payments', async (req, res) => {
    const memberId = uuid.parse(req.params.id);
    const b = z.object({
      client_id: uuid.optional(),
      amount_mwk: money(1),
      method: z.enum(METHODS),
      reference: optText,
      subscription_id: uuid.optional(),
    }).parse(req.body);
    const out = await tx(async (c) => {
      if (!(await getMember(c, memberId))) throw new HttpError(404, 'Member not found');
      if (b.subscription_id) {
        const s = await c.query('SELECT 1 FROM subscriptions WHERE id=$1 AND member_id=$2', [b.subscription_id, memberId]);
        if (!s.rowCount) throw new HttpError(400, 'Subscription does not belong to this member');
      }
      return insertPayment(c, { ...b, member_id: memberId, owner_id: req.owner!.id });
    });
    const receipt = (await pool.query(`${RECEIPT_SQL} WHERE p.id=$1`, [out.pay.id])).rows[0];
    res.status(out.replay ? 200 : 201).json({ payment: out.pay, receipt, member: await getMember(pool, memberId), replay: out.replay });
  });

  api.get('/payments', async (req, res) => {
    const q = z.object({
      from: dateStr.optional(), to: dateStr.optional(),
      method: z.preprocess(emptyToUndef, z.enum(METHODS).optional()),
      limit: z.coerce.number().int().min(1).max(200).default(50),
      offset: z.coerce.number().int().min(0).max(1000000).default(0),
    }).parse(req.query);
    const today = todayStr();
    const from = q.from ?? `${today.slice(0, 8)}01`;
    const to = q.to ?? today;
    const params: unknown[] = [from, to];
    let where = `WHERE ${dayRangeSql('p.paid_at', '$1', '$2')}`;
    if (q.method) { params.push(q.method); where += ` AND p.method = $3`; }
    const page = await pool.query(
      `${RECEIPT_SQL} ${where} ORDER BY p.paid_at DESC, p.id LIMIT ${q.limit + 1} OFFSET ${q.offset}`, params);
    const agg = await pool.query(
      `SELECT p.method,
         COUNT(*) FILTER (WHERE p.voided_at IS NULL)::bigint AS cnt,
         COALESCE(SUM(p.amount_mwk) FILTER (WHERE p.voided_at IS NULL), 0)::bigint AS total,
         COUNT(*) FILTER (WHERE p.voided_at IS NOT NULL)::bigint AS voided
       FROM payments p ${where} GROUP BY p.method`, params);
    const by_method: Record<string, number> = {};
    let count = 0, total_mwk = 0, voided_count = 0;
    for (const r of agg.rows) {
      count += r.cnt; total_mwk += r.total; voided_count += r.voided;
      if (r.cnt > 0) by_method[r.method] = r.total;
    }
    res.json({
      from, to, payments: page.rows.slice(0, q.limit), has_more: page.rows.length > q.limit,
      totals: { count, total_mwk, voided_count, by_method },
    });
  });
  api.get('/payments/:id', async (req, res) => {
    const r = await pool.query(`${RECEIPT_SQL} WHERE p.id=$1`, [uuid.parse(req.params.id)]);
    if (!r.rows[0]) throw new HttpError(404, 'Payment not found');
    res.json({ receipt: r.rows[0], gym_name: config.gymName });
  });
  api.post('/payments/:id/void', requireOwner, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({ reason: z.string().trim().min(3, 'Give a reason (min 3 characters)').max(300) }).parse(req.body);
    await tx(async (c) => {
      const cur = (await c.query('SELECT * FROM payments WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!cur) throw new HttpError(404, 'Payment not found');
      if (cur.voided_at) throw new HttpError(409, 'Payment is already voided');
      await c.query('UPDATE payments SET voided_at = $3, void_reason = $2 WHERE id = $1', [id, b.reason, now()]);
      await audit(c, req.owner!.id, 'payment.void', 'payment', id, { receipt_no: cur.receipt_no, amount_mwk: cur.amount_mwk, reason: b.reason });
    });
    const r = await pool.query(`${RECEIPT_SQL} WHERE p.id=$1`, [id]);
    res.json({ receipt: r.rows[0] });
  });

  // ---------- check-ins ----------
  api.post('/checkins', async (req, res) => {
    const b = z.object({ client_id: uuid.optional(), member_id: uuid, override: z.boolean().optional() }).parse(req.body);
    const out = await tx(async (c) => {
      const replay = async () => {
        const ci = (await c.query('SELECT * FROM check_ins WHERE client_id=$1', [b.client_id])).rows[0];
        if (!ci) return null;
        if (ci.member_id !== b.member_id) throw new HttpError(409, 'That request id was already used for something else');
        return { check_in: ci, member: await getMember(c, b.member_id), duplicate_override: false, replay: true };
      };
      if (b.client_id) {
        const r = await replay();
        if (r) return r;
      }
      const member = await getMember(c, b.member_id);
      if (!member) throw new HttpError(404, 'Member not found');
      if (member.status === 'archived') {
        throw new HttpError(409, 'Member is archived. Renew to reactivate.', { archived: true, member });
      }
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [b.member_id]);
      const today = todayStr();
      const dup = (await c.query(
        `SELECT checked_in_at FROM check_ins WHERE member_id=$1 AND ${dayRangeSql('checked_in_at', '$2', '$2')} ORDER BY checked_in_at DESC LIMIT 1`,
        [b.member_id, today],
      )).rows[0];
      if (dup && !b.override) {
        throw new HttpError(409, 'Already checked in today', { duplicate: true, last_check_in_at: dup.checked_in_at, member });
      }
      const ci = (await c.query(
        `INSERT INTO check_ins(member_id, subscription_id, checked_in_at, method, allowed, recorded_by, client_id)
         VALUES ($1,$2,$3,'search',$4,$5,$6) ON CONFLICT (client_id) DO NOTHING RETURNING *`,
        [b.member_id, member.current_sub_id ?? null, now(), member.allowed, req.owner!.id, b.client_id ?? null],
      )).rows[0];
      if (!ci) return (await replay())!;
      return { check_in: ci, member, duplicate_override: !!dup, replay: false };
    });
    res.status(out.replay ? 200 : 201).json(out);
  });
  api.post('/checkins/:id/checkout', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const ci = await tx(async (c) => {
      const cur = (await c.query('SELECT * FROM check_ins WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!cur) throw new HttpError(404, 'Check-in not found');
      if (cur.checked_out_at) throw new HttpError(409, 'Already checked out', { checked_out_at: cur.checked_out_at });
      if (new Date(cur.checked_in_at).getTime() >= nowMs()) throw new HttpError(400, 'Check-out must be after check-in');
      if (!(await c.query(`SELECT 1 WHERE ${dayRangeSql('$1::timestamptz', '$2', '$2')}`, [cur.checked_in_at, todayStr()])).rowCount) {
        throw new HttpError(400, 'This visit is from an earlier day and can no longer be checked out');
      }
      const r = (await c.query('UPDATE check_ins SET checked_out_at = $2 WHERE id=$1 RETURNING *', [id, now()])).rows[0];
      await audit(c, req.owner!.id, 'checkin.checkout', 'check_in', id, {
        member_id: cur.member_id, checked_in_at: cur.checked_in_at, checked_out_at: r.checked_out_at,
      });
      return r;
    });
    res.json({ check_in: ci, member: await getMember(pool, ci.member_id) });
  });
  api.get('/checkins/missing-checkout', async (req, res) => {
    const q = z.object({ from: dateStr.optional(), to: dateStr.optional(), days: z.coerce.number().int().min(1).max(365).optional() }).parse(req.query);
    const today = todayStr();
    const from = q.from ?? addDays(today, -(q.days ?? 7));
    const yesterday = addDays(today, -1);
    const to = q.to && q.to < yesterday ? q.to : yesterday; // today is never "missing" yet
    const r = await pool.query(
      `SELECT c.id, c.member_id, c.checked_in_at, (c.checked_in_at AT TIME ZONE '${config.tz}')::date::text AS day, m.full_name, m.member_code, m.phone
       FROM check_ins c JOIN members m ON m.id = c.member_id
       WHERE c.checked_out_at IS NULL AND ${dayRangeSql('c.checked_in_at', '$1', '$2')}
       ORDER BY c.checked_in_at DESC LIMIT 500`, [from, to]);
    res.json({ from, to, check_ins: r.rows, count: r.rows.length });
  });
  api.post('/checkins/:id/set-checkout', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({ time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24 hour)') }).parse(req.body);
    const ci = await tx(async (c) => {
      const cur = (await c.query(
        `SELECT *, (checked_in_at AT TIME ZONE '${config.tz}')::date::text AS day FROM check_ins WHERE id=$1 FOR UPDATE`, [id])).rows[0];
      if (!cur) throw new HttpError(404, 'Check-in not found');
      if (cur.checked_out_at) throw new HttpError(409, 'Already checked out', { checked_out_at: cur.checked_out_at });
      const out = (await c.query(`SELECT (($1::date + $2::time) AT TIME ZONE '${config.tz}') AS t`, [cur.day, b.time])).rows[0].t as Date;
      if (out.getTime() <= new Date(cur.checked_in_at).getTime()) throw new HttpError(400, 'Check-out must be after the check-in time');
      if (out.getTime() > nowMs()) throw new HttpError(400, 'Check-out cannot be in the future');
      const r = (await c.query('UPDATE check_ins SET checked_out_at = $2 WHERE id=$1 RETURNING *', [id, out])).rows[0];
      await audit(c, req.owner!.id, 'checkin.set_checkout', 'check_in', id, {
        member_id: cur.member_id, checked_in_at: cur.checked_in_at, checked_out_at: out, manual: true,
      });
      return r;
    });
    res.json({ check_in: ci });
  });
  api.get('/checkins/today', async (_req, res) => {
    const r = await pool.query(
      `SELECT c.*, m.full_name, m.member_code FROM check_ins c JOIN members m ON m.id=c.member_id
       WHERE ${dayRangeSql('c.checked_in_at', '$1', '$1')} ORDER BY c.checked_in_at DESC`, [todayStr()]);
    res.json({ check_ins: r.rows });
  });

  // ---------- dashboard ----------
  api.get('/dashboard', async (_req, res) => {
    const today = todayStr();
    const monthStart = `${today.slice(0, 8)}01`;
    const [ci, incT, incM, nm, counts, miss] = await Promise.all([
      pool.query(`SELECT COUNT(*)::bigint AS n FROM check_ins WHERE ${dayRangeSql('checked_in_at', '$1', '$1')}`, [today]),
      pool.query(`SELECT COALESCE(SUM(amount_mwk),0)::bigint AS n FROM payments WHERE voided_at IS NULL AND ${dayRangeSql('paid_at', '$1', '$1')}`, [today]),
      pool.query(`SELECT COALESCE(SUM(amount_mwk),0)::bigint AS n FROM payments WHERE voided_at IS NULL AND ${dayRangeSql('paid_at', '$1', '$2')}`, [monthStart, today]),
      pool.query('SELECT COUNT(*)::bigint AS n FROM members WHERE joined_on >= $1', [monthStart]),
      memberCounts(pool),
      pool.query(`SELECT COUNT(*)::bigint AS n FROM check_ins WHERE checked_out_at IS NULL AND ${dayRangeSql('checked_in_at', '$1', '$2')}`, [addDays(today, -7), addDays(today, -1)]),
    ]);
    res.json({
      today, checkins_today: ci.rows[0].n, income_today_mwk: incT.rows[0].n, income_month_mwk: incM.rows[0].n,
      new_members_month: nm.rows[0].n, missing_checkout_count: miss.rows[0].n,
      expiring_count: counts.expiring_count, owing_count: counts.owing_count, owing_total_mwk: counts.owing_total_mwk,
    });
  });

  // ---------- management portal (owner only) ----------
  api.get('/owners', requireOwner, async (_req, res) => {
    const r = await pool.query(`SELECT ${ACCOUNT_COLS} FROM owners ORDER BY role DESC, created_at`);
    res.json({ owners: r.rows });
  });
  // The gym has one owner and one manager: this only ever creates the manager account.
  api.post('/owners', requireOwner, async (req, res) => {
    const b = z.object({
      full_name: z.string().trim().min(2).max(120),
      phone: accountPhone,
      email: accountEmail,
      password,
    }).parse(req.body);
    if ((await pool.query(`SELECT 1 FROM owners WHERE role='manager'`)).rowCount) {
      throw new HttpError(409, 'There is already a manager account');
    }
    const hash = await bcrypt.hash(b.password, 10);
    const r = await dupAsUsed(() => pool.query(
      `INSERT INTO owners(full_name, phone, email, password_hash, role) VALUES ($1,$2,$3,$4,'manager') RETURNING ${ACCOUNT_COLS}`,
      [b.full_name, b.phone, b.email ?? null, hash]));
    await audit(pool, req.owner!.id, 'owner.create', 'owner', r.rows[0].id, { full_name: b.full_name, role: 'manager' });
    res.status(201).json({ owner: r.rows[0] });
  });
  async function managerTarget(id: string) {
    const t = (await pool.query('SELECT id, role FROM owners WHERE id=$1', [id])).rows[0];
    if (!t) throw new HttpError(404, 'Owner not found');
    if (t.role !== 'manager') throw new HttpError(403, 'Owner accounts cannot be changed here');
    return t;
  }
  api.patch('/owners/:id', requireOwner, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({ is_active: z.boolean() }).parse(req.body);
    if (id === req.owner!.id && !b.is_active) throw new HttpError(400, "You can't disable your own account");
    await managerTarget(id);
    const r = await pool.query(
      `UPDATE owners SET is_active=$2, token_version = token_version + CASE WHEN $2 THEN 0 ELSE 1 END WHERE id=$1 RETURNING ${ACCOUNT_COLS}`, [id, b.is_active]);
    await audit(pool, req.owner!.id, b.is_active ? 'owner.enable' : 'owner.disable', 'owner', id, {});
    res.json({ owner: r.rows[0] });
  });
  api.post('/owners/:id/password', requireOwner, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({ new_password: password }).parse(req.body);
    await managerTarget(id);
    const hash = await bcrypt.hash(b.new_password, 10);
    await pool.query(
      'UPDATE owners SET password_hash=$2, token_version = token_version + 1, failed_login_count = 0, locked_until = NULL WHERE id=$1', [id, hash]);
    await audit(pool, req.owner!.id, 'owner.reset_password', 'owner', id, {});
    res.json({ ok: true });
  });

  api.use((_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use('/api', api);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: err.issues.map((i) => i.message).join('; '), issues: err.issues });
    }
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if ((err as any)?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    if ((err as any)?.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
    const mapped = pgErrorResponse(err);
    if (mapped) return res.status(mapped.status).json({ error: mapped.error });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });
  return app;
}
