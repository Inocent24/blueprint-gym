import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomUUID as uid } from 'crypto';
import { advance, ago, app, login, loginManager, MANAGER, OWNER, pool, reset, seedBasics, setNow } from './helpers';
import { addDays, todayStr } from '../src/util';
import { nowMs, setClock } from '../src/clock';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { pgErrorResponse } from '../src/errors';
import { assertTestDb } from './guard';

let plans: Record<string, string>;
beforeEach(async () => {
  await reset();
  plans = await seedBasics();
});
afterAll(() => setClock(null));

async function newMember(agent: any, name = 'Test Member') {
  const r = await agent.post('/api/members').send({ full_name: name, phone: '0881112223' });
  expect(r.status).toBe(201);
  return r.body.member;
}
async function sell(agent: any, memberId: string, plan: string, body: any = {}) {
  return agent.post(`/api/members/${memberId}/subscriptions`).send({ plan_id: plans[plan], ...body });
}
const cookieOf = (res: any) => String(res.headers['set-cookie']).split(';')[0];

describe('auth', () => {
  it('logs in with phone or email, sets httpOnly cookie, and protects routes', async () => {
    expect((await request(app).get('/api/members')).status).toBe(401);
    const { res } = await login();
    expect(res.status).toBe(200);
    expect(res.body.owner.role).toBe('owner');
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/bg_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect((await login('t@x.com')).res.status).toBe(200);
    expect((await login('0999 111-222')).res.status).toBe(200); // phone is normalised to digits
  });
  it('an identifier with @ matches email only, otherwise phone only', async () => {
    await pool.query(`UPDATE owners SET email = '0999111222@x.com' WHERE phone = $1`, [OWNER.phone]);
    expect((await login('0999111222@x.com')).res.status).toBe(200); // email
    expect((await login('0999111222')).res.status).toBe(200); // phone
    expect((await login('t@x.com')).res.status).toBe(401); // old email no longer exists
    expect((await login('test@x.com')).res.status).toBe(401);
    // a phone-looking value never matches an email, and an email never matches a phone column
    await pool.query(`UPDATE owners SET email = '5551234' WHERE phone = $1`, [MANAGER.phone]);
    expect((await login('5551234')).res.status).toBe(401);
  });
  it('rejects wrong passwords; a disabled manager is signed out and cannot log in', async () => {
    expect((await login(OWNER.phone, 'nope')).res.status).toBe(401);
    const { agent: owner } = await login();
    const m = await loginManager();
    expect(m.res.status).toBe(200);
    const mgr = (await owner.get('/api/owners')).body.owners.find((o: any) => o.role === 'manager');
    expect((await owner.patch(`/api/owners/${mgr.id}`).send({ is_active: false })).status).toBe(200);
    expect((await m.agent.get('/api/members')).status).toBe(401);
    expect((await loginManager()).res.status).toBe(401);
    expect((await owner.patch(`/api/owners/${mgr.id}`).send({ is_active: true })).status).toBe(200);
    expect((await loginManager()).res.status).toBe(200);
  });
  it('validates bodies with zod', async () => {
    const { agent } = await login();
    expect((await agent.post('/api/members').send({ full_name: 'x' })).status).toBe(400);
  });
  it('logout clears the cookie', async () => {
    const { agent } = await login();
    const r = await agent.post('/api/auth/logout').send({});
    expect(String(r.headers['set-cookie'])).toMatch(/bg_token=;/);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});

describe('request hardening', () => {
  it('sends Cache-Control: no-store on /api responses', async () => {
    const { agent } = await login();
    expect((await agent.get('/api/auth/me')).headers['cache-control']).toBe('no-store');
    expect((await request(app).get('/api/members')).headers['cache-control']).toBe('no-store');
  });
  it('requires JSON content type on writes and blocks cross-site requests', async () => {
    const { agent } = await login();
    const noType = await agent.post('/api/auth/logout');
    expect(noType.status).toBe(415);
    const form = await agent.post('/api/members').type('form').send('full_name=Abc&phone=0991234567');
    expect(form.status).toBe(415);
    const cross = await agent.post('/api/members').set('Sec-Fetch-Site', 'cross-site').send({ full_name: 'Abc Def', phone: '0991234567' });
    expect(cross.status).toBe(403);
    const same = await agent.post('/api/members').set('Sec-Fetch-Site', 'same-origin').send({ full_name: 'Abc Def', phone: '0991234567' });
    expect(same.status).toBe(201);
    expect((await agent.get('/api/members').set('Sec-Fetch-Site', 'cross-site')).status).toBe(200); // reads are not blocked
  });
  it('rate limits failed logins per IP when enabled (successful ones do not count)', async () => {
    const limited = createApp({ rateLimit: true });
    for (let i = 0; i < 25; i++) await request(limited).post('/api/auth/login').send({ identifier: `0888${i}0000`, password: 'x' });
    const r = await request(limited).post('/api/auth/login').send({ identifier: OWNER.phone, password: OWNER.password });
    expect(r.status).toBe(429);
    const fresh = createApp({ rateLimit: true });
    for (let i = 0; i < 25; i++) expect((await request(fresh).post('/api/auth/login').send({ identifier: OWNER.phone, password: OWNER.password })).status).toBe(200);
  });
  it('test DB guard accepts only localhost /blueprint_gym_test', () => {
    expect(() => assertTestDb('postgres://u@localhost:5432/blueprint_gym_test')).not.toThrow();
    expect(() => assertTestDb('postgres://u@127.0.0.1/blueprint_gym_test')).not.toThrow();
    expect(() => assertTestDb('postgres://u@localhost:5432/blueprint_gym')).toThrow();
    expect(() => assertTestDb('postgres://u@db.example.com/blueprint_gym_test')).toThrow();
    expect(() => assertTestDb('postgres://u@localhost/blueprint_gym_test_x')).toThrow();
    expect(() => assertTestDb('postgres://u@localhost/other?x=/blueprint_gym_test')).toThrow();
    expect(() => assertTestDb(undefined)).toThrow();
  });
});

describe('roles and permissions', () => {
  it('manager gets 403 on void, plans and management; owner is allowed', async () => {
    const { agent: owner } = await login();
    const { agent: mgr, res } = await loginManager();
    expect(res.body.owner.role).toBe('manager');
    const m = await newMember(mgr);
    const sale = await sell(mgr, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    expect(sale.status).toBe(201); // managers sell and record payments
    const payId = sale.body.payment.id;
    expect((await mgr.post(`/api/payments/${payId}/void`).send({ reason: 'mistake made' })).status).toBe(403);
    expect((await mgr.post('/api/plans').send({ name: 'X', duration_days: 5, price_mwk: 100 })).status).toBe(403);
    expect((await mgr.patch(`/api/plans/${plans['Daily']}`).send({ price_mwk: 1 })).status).toBe(403);
    expect((await mgr.get('/api/owners')).status).toBe(403);
    expect((await mgr.post('/api/owners').send({ full_name: 'Third Person', phone: '0888000111', password: 'long-enough-1' })).status).toBe(403);
    const ownerId = (await owner.get('/api/owners')).body.owners.find((o: any) => o.role === 'owner').id;
    expect((await mgr.patch(`/api/owners/${ownerId}`).send({ is_active: false })).status).toBe(403);
    expect((await mgr.post(`/api/owners/${ownerId}/password`).send({ new_password: 'hacked-pass-1' })).status).toBe(403);
    // owner is allowed
    expect((await owner.post(`/api/payments/${payId}/void`).send({ reason: 'mistake made' })).status).toBe(200);
    expect((await owner.post('/api/plans').send({ name: 'Weekly', duration_days: 7, price_mwk: 9000 })).status).toBe(201);
    expect((await owner.patch(`/api/plans/${plans['Daily']}`).send({ price_mwk: 2500 })).status).toBe(200);
  });
  it('members need a valid Malawi mobile number, stored as 0XXXXXXXXX', async () => {
    const { agent } = await login();
    const ok = await agent.post('/api/members').send({ full_name: 'Phone Ok', phone: '0991234567' });
    expect(ok.status).toBe(201);
    expect(ok.body.member.phone).toBe('0991234567');
    const intl = await agent.post('/api/members').send({ full_name: 'Phone Intl', phone: '+265 881 234 567' });
    expect(intl.status).toBe(201);
    expect(intl.body.member.phone).toBe('0881234567');
    for (const bad of ['12345', '0711234567', '099123456']) {
      const r = await agent.post('/api/members').send({ full_name: 'Phone Bad', phone: bad });
      expect(r.status).toBe(400);
      expect(r.body.error).toBe('Enter a valid Malawi number, e.g. 0991 234 567');
    }
    expect((await agent.patch(`/api/members/${ok.body.member.id}`).send({ phone: '0711234567' })).status).toBe(400);
    const upd = await agent.patch(`/api/members/${ok.body.member.id}`).send({ phone: '265-991-234-568' });
    expect(upd.status).toBe(200);
    expect((await agent.get(`/api/members/${ok.body.member.id}`)).body.member.phone).toBe('0991234568');
  });
  it('staff phones follow the same rule and login accepts any form', async () => {
    const { agent } = await login();
    expect((await agent.patch('/api/account').send({ full_name: 'Renamed Owner', phone: '12345', email: '' })).status).toBe(400);
    expect((await login('+265999111222')).res.status).toBe(200);
    expect((await login('265 999 111 222')).res.status).toBe(200);
  });
  it('both roles can use check-in, members, payments list, dashboard, missing check-outs', async () => {
    for (const who of [await login(), await loginManager()]) {
      const a = who.agent;
      const m = await newMember(a, `By ${who.res.body.owner.role}`);
      expect((await sell(a, m.id, 'Daily', { payment: { amount_mwk: 2000, method: 'cash' } })).status).toBe(201);
      expect((await a.post('/api/checkins').send({ member_id: m.id })).status).toBe(201);
      expect((await a.patch(`/api/members/${m.id}`).send({ phone: '0881119999' })).status).toBe(200);
      expect((await a.get('/api/payments')).status).toBe(200);
      expect((await a.get('/api/dashboard')).body.income_month_mwk).toBeGreaterThan(0);
      expect((await a.get('/api/checkins/missing-checkout')).status).toBe(200);
      expect((await a.get('/api/plans?all=1')).status).toBe(200);
    }
  });
  it('the owner creates the one manager account; a second is refused; accounts never created as owner', async () => {
    const { agent } = await login();
    await pool.query(`DELETE FROM owners WHERE role='manager'`);
    const r = await agent.post('/api/owners').send({ full_name: 'New Manager', phone: '+265 888 000 111', email: 'NEW@X.com', password: 'long-enough-1', role: 'owner' });
    expect(r.status).toBe(201);
    expect(r.body.owner).toMatchObject({ role: 'manager', phone: '0888000111', email: 'new@x.com' });
    expect((await agent.post('/api/owners').send({ full_name: 'Another One', phone: '0888000111', password: 'long-enough-1' })).status).toBe(409);
    expect((await login('new@x.com', 'long-enough-1')).res.body.owner.role).toBe('manager');
  });
  it('protects the last active owner', async () => {
    const { agent } = await login();
    const ownerId = (await agent.get('/api/owners')).body.owners.find((o: any) => o.role === 'owner').id;
    expect((await agent.patch(`/api/owners/${ownerId}`).send({ is_active: false })).status).toBe(400); // own account
    // database-level guard: cannot disable or demote the only active owner
    await expect(pool.query(`UPDATE owners SET is_active=false WHERE id=$1`, [ownerId])).rejects.toThrow(/last_active_owner/);
    await expect(pool.query(`UPDATE owners SET role='manager' WHERE id=$1`, [ownerId])).rejects.toThrow(/last_active_owner/);
    // with a second active owner it is allowed again (and the API maps the error)
    await pool.query(`INSERT INTO owners(full_name, phone, password_hash, role) VALUES ('Second','0777','x','owner')`);
    await pool.query(`UPDATE owners SET is_active=false WHERE phone='0777'`);
    expect(pgErrorResponse({ code: 'P0001', message: 'last_active_owner' })).toEqual({ status: 409, error: 'The last active owner cannot be disabled or demoted' });
  });
  it('owner resets the manager password: old password and sessions stop working', async () => {
    const { agent: owner } = await login();
    const m = await loginManager();
    const mgrId = (await owner.get('/api/owners')).body.owners.find((o: any) => o.role === 'manager').id;
    expect((await owner.post(`/api/owners/${mgrId}/password`).send({ new_password: 'short' })).status).toBe(400);
    expect((await owner.post(`/api/owners/${mgrId}/password`).send({ new_password: 'brand-new-pass-1' })).status).toBe(200);
    expect((await m.agent.get('/api/members')).status).toBe(401);
    expect((await loginManager()).res.status).toBe(401);
    expect((await login(MANAGER.phone, 'brand-new-pass-1')).res.status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM audit_log WHERE action='owner.reset_password'`)).rowCount).toBe(1);
  });
});

describe('my account', () => {
  it('changes name, phone (digits, unique) and email (lowercase, unique, optional)', async () => {
    const { agent } = await login();
    const r = await agent.patch('/api/account').send({ full_name: 'Renamed Owner', phone: '+265 999 111 333', email: 'New.Owner@X.com' });
    expect(r.status).toBe(200);
    expect(r.body.owner).toMatchObject({ full_name: 'Renamed Owner', phone: '0999111333', email: 'new.owner@x.com' });
    expect((await agent.patch('/api/account').send({ full_name: 'Renamed Owner', phone: MANAGER.phone, email: '' })).status).toBe(409);
    expect((await agent.patch('/api/account').send({ full_name: 'Renamed Owner', phone: '0999111333', email: 'M@X.com' })).status).toBe(409);
    const cleared = await agent.patch('/api/account').send({ full_name: 'Renamed Owner', phone: '0999111333', email: '' });
    expect(cleared.body.owner.email).toBeNull();
    expect((await agent.get('/api/auth/me')).body.owner.phone).toBe('0999111333');
    expect((await login('0999111333')).res.status).toBe(200);
  });
  it('changes password: wrong current rejected, old cookie invalid, other devices logged out, this one kept', async () => {
    const a = await login();
    const b = await login();
    const oldCookie = cookieOf(a.res);
    const base = { current_password: OWNER.password, new_password: 'a-much-better-pass', confirm_password: 'a-much-better-pass' };
    expect((await a.agent.post('/api/account/password').send({ ...base, current_password: 'wrong' })).status).toBe(400);
    expect((await a.agent.post('/api/account/password').send({ ...base, confirm_password: 'different-pass-1' })).status).toBe(400);
    expect((await a.agent.post('/api/account/password').send({ ...base, new_password: 'short', confirm_password: 'short' })).status).toBe(400);
    const tooLong = 'x'.repeat(73);
    expect((await a.agent.post('/api/account/password').send({ ...base, new_password: tooLong, confirm_password: tooLong })).status).toBe(400);
    const multibyte = 'é'.repeat(37); // 74 bytes
    expect((await a.agent.post('/api/account/password').send({ ...base, new_password: multibyte, confirm_password: multibyte })).status).toBe(400);
    const ok = await a.agent.post('/api/account/password').send(base);
    expect(ok.status).toBe(200);
    expect(String(ok.headers['set-cookie'])).toMatch(/bg_token=/);
    expect((await request(app).get('/api/auth/me').set('Cookie', oldCookie)).status).toBe(401);
    expect((await b.agent.get('/api/auth/me')).status).toBe(401);
    expect((await a.agent.get('/api/auth/me')).status).toBe(200);
    expect((await login(OWNER.phone, OWNER.password)).res.status).toBe(401);
    expect((await login(OWNER.phone, 'a-much-better-pass')).res.status).toBe(200);
  });
  it('log out all devices invalidates every session including this one', async () => {
    const a = await login();
    const b = await login();
    const r = await a.agent.post('/api/account/logout-all').send({});
    expect(r.status).toBe(200);
    expect((await a.agent.get('/api/auth/me')).status).toBe(401);
    expect((await b.agent.get('/api/auth/me')).status).toBe(401);
    expect((await login()).res.status).toBe(200);
  });
});

describe('login lockout and token rules', () => {
  it('locks an account for 15 minutes after 5 failures with a generic message, then recovers', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await login(OWNER.phone, 'wrong');
      expect(r.res.status).toBe(401);
      expect(r.res.body.error).toBe('Wrong phone/email or password');
    }
    const locked = await login(); // correct password, but locked
    expect(locked.res.status).toBe(401);
    expect(locked.res.body.error).toBe('Wrong phone/email or password');
    advance(14 * 60000);
    expect((await login()).res.status).toBe(401);
    advance(2 * 60000);
    expect((await login()).res.status).toBe(200);
    expect((await pool.query('SELECT failed_login_count FROM owners WHERE phone=$1', [OWNER.phone])).rows[0].failed_login_count).toBe(0);
  });
  it('unknown accounts and disabled accounts give the same answer as a wrong password', async () => {
    const unknown = await login('0123456789', 'whatever-1');
    const wrong = await login(OWNER.phone, 'whatever-1');
    expect(unknown.res.status).toBe(401);
    expect(unknown.res.body).toEqual(wrong.res.body);
    await pool.query(`UPDATE owners SET is_active=false WHERE phone=$1`, [MANAGER.phone]);
    const disabled = await loginManager();
    expect(disabled.res.status).toBe(401);
    expect(disabled.res.body).toEqual(wrong.res.body);
  });
  it('JWT: HS256 only, expires after 12h, renews below 6h left, rejects stale token_version or role', async () => {
    const a = await login();
    const cookie = cookieOf(a.res);
    const id = a.res.body.owner.id;
    const claims = jwt.decode(cookie.split('=')[1]) as any;
    expect(claims).toMatchObject({ sub: id, role: 'owner', tv: 0 });
    expect(claims.exp - claims.iat).toBe(12 * 3600);
    // other algorithm is refused even with the right secret
    const hs512 = jwt.sign({ sub: id, role: 'owner', tv: 0 }, config.jwtSecret, { algorithm: 'HS512', expiresIn: 3600 });
    expect((await request(app).get('/api/auth/me').set('Cookie', `bg_token=${hs512}`)).status).toBe(401);
    const none = jwt.sign({ sub: id, role: 'owner', tv: 0 }, '', { algorithm: 'none' as any });
    expect((await request(app).get('/api/auth/me').set('Cookie', `bg_token=${none}`)).status).toBe(401);
    // fresh: no renewal
    expect((await a.agent.get('/api/auth/me')).headers['set-cookie']).toBeUndefined();
    // 7h later (5h left): still valid and the cookie is re-issued with a new expiry
    advance(7 * 3600000);
    const later = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(later.status).toBe(200);
    const renewed = String(later.headers['set-cookie']).split(';')[0].split('=')[1];
    expect((jwt.decode(renewed) as any).exp).toBeGreaterThan(claims.exp);
    // 13h after login the original token is expired
    advance(6 * 3600000);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Cookie', `bg_token=${renewed}`)).status).toBe(200);
    // stale version / changed role
    await pool.query(`UPDATE owners SET token_version = token_version + 1 WHERE id=$1`, [id]);
    expect((await request(app).get('/api/auth/me').set('Cookie', `bg_token=${renewed}`)).status).toBe(401);
  });
});

describe('config', () => {
  it('refuses weak or missing settings', async () => {
    const run = async (env: Record<string, string>) => {
      const saved = { ...process.env };
      Object.assign(process.env, env);
      try {
        const { vi } = await import('vitest');
        vi.resetModules();
        await import('../src/config');
      } finally {
        process.env = saved;
      }
    };
    await expect(run({ JWT_SECRET: 'short' })).rejects.toThrow(/at least 32/);
    await expect(run({ JWT_SECRET: 'change-me-to-a-long-random-string' })).rejects.toThrow(/example/);
    await expect(run({ JWT_SECRET: 'x'.repeat(40), GYM_TZ: 'Mars/Olympus' })).rejects.toThrow(/time zone/);
    await expect(run({ JWT_SECRET: 'x'.repeat(40), DATABASE_URL: '' })).rejects.toThrow(/DATABASE_URL/);
    await expect(run({ JWT_SECRET: 'x'.repeat(40), NODE_ENV: 'production', DISABLE_RATE_LIMIT_FOR_TESTS: '1' })).rejects.toThrow(/production/);
  });
  it('maps database errors to safe responses', async () => {
    expect(pgErrorResponse({ code: '23505' })).toEqual({ status: 409, error: 'That record already exists' });
    for (const code of ['23503', '23514', '22003', '22P02']) expect(pgErrorResponse({ code })?.status).toBe(400);
    expect(pgErrorResponse({ code: 'XX000' })).toBeNull();
    expect(pgErrorResponse(new Error('plain'))).toBeNull();
    // live: a clashing member code surfaces as 409, not a 500 with SQL details
    const { agent } = await login();
    await newMember(agent);
    await pool.query('ALTER SEQUENCE member_code_seq RESTART WITH 1');
    const dup = await agent.post('/api/members').send({ full_name: 'Clash Member', phone: '0881112223' });
    expect(dup.status).toBe(409);
    expect(JSON.stringify(dup.body)).not.toMatch(/member_code|duplicate key/i);
  });
});

describe('subscriptions, payments and balance', () => {
  it('sells a Monthly plan with a part payment and computes balance + end date', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    expect(m.member_code).toBe('GM-0001');
    const today = todayStr();
    const r = await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 30000, method: 'cash' } });
    expect(r.status).toBe(201);
    expect(r.body.subscription.start_date).toBe(today);
    expect(r.body.subscription.end_date).toBe(addDays(today, 29));
    expect(r.body.subscription.amount_due_mwk).toBe(40000);
    expect(r.body.receipt.receipt_no).toMatch(/^R-\d{4}-000001$/);
    expect(r.body.member.balance_mwk).toBe(10000);
    expect(r.body.member.owing).toBe(true);
    const p2 = await agent.post(`/api/members/${m.id}/payments`).send({ amount_mwk: 10000, method: 'airtel_money', reference: 'TX123' });
    expect(p2.status).toBe(201);
    expect(p2.body.receipt.receipt_no).toMatch(/000002$/);
    expect(p2.body.member.balance_mwk).toBe(0);
  });
  it('applies discount and renews starting the day after current end', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await sell(agent, m.id, '2 Weeks', { discount_mwk: 5000, payment: { amount_mwk: 10000, method: 'cash' } });
    const profile = await agent.get(`/api/members/${m.id}`);
    expect(profile.body.member.balance_mwk).toBe(0);
    expect(profile.body.suggested_start_date).toBe(addDays(todayStr(), 14));
    const renew = await sell(agent, m.id, 'Daily');
    expect(renew.body.subscription.start_date).toBe(addDays(todayStr(), 14));
    expect(renew.body.payment).toBeNull();
    expect(renew.body.member.balance_mwk).toBe(2000);
  });
  it('voids a payment (never deletes), restores balance, requires reason, writes audit', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const sale = await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    const payId = sale.body.payment.id;
    expect((await agent.post(`/api/payments/${payId}/void`).send({})).status).toBe(400);
    const v = await agent.post(`/api/payments/${payId}/void`).send({ reason: 'Entered wrong amount' });
    expect(v.status).toBe(200);
    expect(v.body.receipt.voided_at).toBeTruthy();
    expect((await agent.post(`/api/payments/${payId}/void`).send({ reason: 'again again' })).status).toBe(409);
    expect((await agent.get(`/api/members/${m.id}`)).body.member.balance_mwk).toBe(40000);
    expect((await pool.query('SELECT COUNT(*)::int n FROM payments')).rows[0].n).toBe(1);
    const list = await agent.get('/api/payments');
    expect(list.body.totals.total_mwk).toBe(0);
    expect(list.body.totals.voided_count).toBe(1);
    const actions = (await pool.query('SELECT action FROM audit_log ORDER BY id')).rows.map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['member.create', 'payment.create', 'payment.void']));
  });
  it('payments list totals by date and method', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await agent.post(`/api/members/${m.id}/payments`).send({ amount_mwk: 2000, method: 'cash' });
    await agent.post(`/api/members/${m.id}/payments`).send({ amount_mwk: 3000, method: 'bank' });
    const r = await agent.get(`/api/payments?from=${todayStr()}&to=${todayStr()}`);
    expect(r.body.totals).toMatchObject({ count: 2, total_mwk: 5000, by_method: { cash: 2000, bank: 3000 } });
    expect((await agent.get(`/api/payments?from=2000-01-01&to=2000-01-02`)).body.payments).toHaveLength(0);
  });
  it('uses one money rule everywhere (max 100,000,000, whole numbers, no negatives)', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const pay = (amount_mwk: number) => agent.post(`/api/members/${m.id}/payments`).send({ amount_mwk, method: 'cash' });
    expect((await pay(100_000_001)).status).toBe(400);
    expect((await pay(0)).status).toBe(400);
    expect((await pay(-5)).status).toBe(400);
    expect((await pay(10.5)).status).toBe(400);
    expect((await pay(100_000_000)).status).toBe(201);
    expect((await sell(agent, m.id, 'Daily', { payment: { amount_mwk: 100_000_001, method: 'cash' } })).status).toBe(400);
    expect((await sell(agent, m.id, 'Daily', { discount_mwk: 100_000_001 })).status).toBe(400);
    expect((await sell(agent, m.id, 'Daily', { discount_mwk: -1 })).status).toBe(400);
    expect((await sell(agent, m.id, 'Daily', { discount_mwk: 5000 })).status).toBe(400); // more than the price
    const { agent: owner } = await login();
    expect((await owner.post('/api/plans').send({ name: 'Big', duration_days: 3, price_mwk: 100_000_001 })).status).toBe(400);
  });
  it('sums above the int32 range without overflow (balance, totals, dashboard)', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    // 3 x 100,000,000 = 300,000,000 > no overflow concern for int4 sum per row, but SUM must be bigint beyond 2.1bn
    await pool.query(
      `INSERT INTO payments(member_id, amount_mwk, method, receipt_no, paid_at)
       SELECT $1, 100000000, 'cash', 'BIG-' || g, $2 FROM generate_series(1, 25) g`, [m.id, new Date(nowMs())]);
    const list = await agent.get('/api/payments');
    expect(list.body.totals.total_mwk).toBe(2_500_000_000);
    expect((await agent.get('/api/dashboard')).body.income_month_mwk).toBe(2_500_000_000);
    expect((await agent.get(`/api/members/${m.id}`)).body.member.balance_mwk).toBe(-2_500_000_000);
  });
});

describe('idempotency', () => {
  it('a payment sent twice with the same client_id is stored once with one receipt', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const client_id = uid();
    const body = { client_id, amount_mwk: 5000, method: 'cash' };
    const a = await agent.post(`/api/members/${m.id}/payments`).send(body);
    const b = await agent.post(`/api/members/${m.id}/payments`).send(body);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.receipt.receipt_no).toBe(a.body.receipt.receipt_no);
    expect(b.body.payment.id).toBe(a.body.payment.id);
    expect((await pool.query('SELECT COUNT(*)::int n FROM payments')).rows[0].n).toBe(1);
    const [c, d] = await Promise.all([1, 2].map(() => agent.post(`/api/members/${m.id}/payments`).send({ ...body, client_id: uid() })));
    expect(new Set([c.body.receipt.receipt_no, d.body.receipt.receipt_no]).size).toBe(2);
  });
  it('concurrent identical requests still create one payment', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const body = { client_id: uid(), amount_mwk: 1000, method: 'cash' };
    const rs = await Promise.all([1, 2, 3].map(() => agent.post(`/api/members/${m.id}/payments`).send(body)));
    expect(rs.every((r) => r.status < 300)).toBe(true);
    expect(new Set(rs.map((r) => r.body.payment.id)).size).toBe(1);
    expect((await pool.query('SELECT COUNT(*)::int n FROM payments')).rows[0].n).toBe(1);
  });
  it('a plan sale (subscription + payment) sent twice creates one of each', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const body = { client_id: uid(), plan_id: plans['Monthly'], payment: { amount_mwk: 20000, method: 'cash' } };
    const a = await agent.post(`/api/members/${m.id}/subscriptions`).send(body);
    const b = await agent.post(`/api/members/${m.id}/subscriptions`).send(body);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.subscription.id).toBe(a.body.subscription.id);
    expect(b.body.receipt.receipt_no).toBe(a.body.receipt.receipt_no);
    expect((await pool.query('SELECT COUNT(*)::int n FROM subscriptions')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT COUNT(*)::int n FROM payments')).rows[0].n).toBe(1);
    expect(b.body.member.balance_mwk).toBe(20000);
  });
  it('a check-in retry returns the same record instead of a duplicate warning', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    const body = { client_id: uid(), member_id: m.id };
    const a = await agent.post('/api/checkins').send(body);
    const b = await agent.post('/api/checkins').send(body);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.check_in.id).toBe(a.body.check_in.id);
    expect((await pool.query('SELECT COUNT(*)::int n FROM check_ins')).rows[0].n).toBe(1);
    // same id for another member is refused
    const other = await newMember(agent, 'Other Person');
    expect((await agent.post('/api/checkins').send({ client_id: body.client_id, member_id: other.id })).status).toBe(409);
  });
});

describe('upcoming, frozen and archived members', () => {
  it('a plan that starts in the future is "upcoming", not active, and not allowed in yet', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const start = addDays(todayStr(), 5);
    const s = await sell(agent, m.id, 'Monthly', { start_date: start, payment: { amount_mwk: 40000, method: 'cash' } });
    expect(s.status).toBe(201);
    expect(s.body.member).toMatchObject({ state: 'upcoming', allowed: false, start_date: start, color: 'orange' });
    const ci = await agent.post('/api/checkins').send({ member_id: m.id });
    expect(ci.status).toBe(201);
    expect(ci.body.check_in.allowed).toBe(false);
    expect(ci.body.check_in.subscription_id).toBeNull();
    expect((await agent.get('/api/members?filter=active')).body.members).toHaveLength(0);
  });
  it('the current plan wins over an upcoming one; check-ins link to the current subscription', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const cur = await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    const next = await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } }); // starts day 31
    expect(next.body.subscription.start_date).toBe(addDays(todayStr(), 30));
    const member = (await agent.get(`/api/members/${m.id}`)).body.member;
    expect(member.state).toBe('active');
    expect(member.end_date).toBe(cur.body.subscription.end_date);
    expect(member.next_start_date).toBe(next.body.subscription.start_date);
    const ci = await agent.post('/api/checkins').send({ member_id: m.id });
    expect(ci.body.check_in.subscription_id).toBe(cur.body.subscription.id);
  });
  it('a plan renewed in advance is not flagged "expiring"', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await sell(agent, m.id, 'Monthly', { start_date: addDays(todayStr(), -27), payment: { amount_mwk: 40000, method: 'cash' } }); // ends in 2 days
    expect((await agent.get(`/api/members/${m.id}`)).body.member.state).toBe('expiring');
    await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } }); // starts right after
    expect((await agent.get(`/api/members/${m.id}`)).body.member.state).toBe('active');
  });
  it('limits the start date to 30 days back .. 60 days ahead', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const t = todayStr();
    expect((await sell(agent, m.id, 'Daily', { start_date: addDays(t, -31) })).status).toBe(400);
    expect((await sell(agent, m.id, 'Daily', { start_date: addDays(t, 61) })).status).toBe(400);
    expect((await sell(agent, m.id, 'Daily', { start_date: addDays(t, -30) })).status).toBe(201);
    expect((await sell(agent, m.id, 'Daily', { start_date: addDays(t, 60) })).status).toBe(201);
  });
  it('frozen members: red state, recorded as not allowed, plan can still be sold', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    await agent.patch(`/api/members/${m.id}`).send({ status: 'frozen' });
    const prof = (await agent.get(`/api/members/${m.id}`)).body.member;
    expect(prof).toMatchObject({ status: 'frozen', color: 'red', allowed: false });
    const ci = await agent.post('/api/checkins').send({ member_id: m.id });
    expect(ci.status).toBe(201);
    expect(ci.body.check_in.allowed).toBe(false);
    expect((await agent.get('/api/members?filter=frozen')).body.members).toHaveLength(1);
    expect((await agent.get('/api/members?filter=active')).body.members).toHaveLength(0);
  });
  it('archived members: check-in explains instead of 404, selling a plan reactivates (audited)', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await sell(agent, m.id, 'Daily', { start_date: addDays(todayStr(), -20), payment: { amount_mwk: 2000, method: 'cash' } });
    await agent.patch(`/api/members/${m.id}`).send({ status: 'archived' });
    const ci = await agent.post('/api/checkins').send({ member_id: m.id });
    expect(ci.status).toBe(409);
    expect(ci.body).toMatchObject({ archived: true, member: { status: 'archived', color: 'gray' } });
    expect((await agent.get('/api/members')).body.members).toHaveLength(0);
    expect((await agent.get('/api/members?include_archived=1')).body.members).toHaveLength(1);
    expect((await agent.get('/api/members?filter=archived')).body.members).toHaveLength(1);
    expect((await agent.get(`/api/members/${m.id}`)).status).toBe(200); // never deleted
    const sale = await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    expect(sale.body.reactivated).toBe(true);
    expect(sale.body.member.status).toBe('active');
    expect((await pool.query(`SELECT 1 FROM audit_log WHERE action='member.reactivate'`)).rowCount).toBe(1);
    expect((await agent.post('/api/checkins').send({ member_id: m.id })).status).toBe(201);
    const again = await sell(agent, m.id, 'Daily');
    expect(again.body.reactivated).toBe(false);
  });
});

describe('check-in rules', () => {
  async function memberWith(agent: any, plan: string, startOffset: number) {
    const m = await newMember(agent, `M ${startOffset}`);
    await sell(agent, m.id, plan, { start_date: addDays(todayStr(), startOffset), payment: { amount_mwk: 100000, method: 'cash' } });
    return m.id as string;
  }
  it('active member -> green, allowed', async () => {
    const { agent } = await login();
    const id = await memberWith(agent, 'Monthly', -2);
    const r = await agent.post('/api/checkins').send({ member_id: id });
    expect(r.status).toBe(201);
    expect(r.body.member.color).toBe('green');
    expect(r.body.member.state).toBe('active');
    expect(r.body.check_in.allowed).toBe(true);
  });
  it('expiring (<=5 days) -> orange, allowed', async () => {
    const { agent } = await login();
    const id = await memberWith(agent, 'Monthly', -26); // ends today+3
    const r = await agent.post('/api/checkins').send({ member_id: id });
    expect(r.body.member.state).toBe('expiring');
    expect(r.body.member.color).toBe('orange');
    expect(r.body.member.days_left).toBe(3);
    expect(r.body.check_in.allowed).toBe(true);
  });
  it('expired -> red, still recorded but allowed=false', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await pool.query(
      `INSERT INTO subscriptions(member_id, plan_id, start_date, end_date, price_mwk, amount_due_mwk) VALUES ($1,$2,$3,$4,40000,40000)`,
      [m.id, plans['Monthly'], addDays(todayStr(), -40), addDays(todayStr(), -11)]);
    const r = await agent.post('/api/checkins').send({ member_id: m.id });
    expect(r.status).toBe(201);
    expect(r.body.member.state).toBe('expired');
    expect(r.body.member.days_left).toBe(-11);
    expect(r.body.member.color).toBe('red');
    expect(r.body.check_in.allowed).toBe(false);
  });
  it('owing active member is red but allowed', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await sell(agent, m.id, 'Monthly');
    const r = await agent.post('/api/checkins').send({ member_id: m.id });
    expect(r.body.member.color).toBe('red');
    expect(r.body.member.owing).toBe(true);
    expect(r.body.check_in.allowed).toBe(true);
  });
  it('second check-in same day warns (409) unless overridden', async () => {
    const { agent } = await login();
    const id = await memberWith(agent, 'Monthly', 0);
    expect((await agent.post('/api/checkins').send({ member_id: id })).status).toBe(201);
    const dup = await agent.post('/api/checkins').send({ member_id: id });
    expect(dup.status).toBe(409);
    expect(dup.body.duplicate).toBe(true);
    const ok = await agent.post('/api/checkins').send({ member_id: id, override: true });
    expect(ok.status).toBe(201);
    expect(ok.body.duplicate_override).toBe(true);
    expect((await agent.get('/api/dashboard')).body.checkins_today).toBe(2);
  });
});

describe('dashboard and lists without row limits', () => {
  it('reflects income, new members, expiring and owing counts', async () => {
    const { agent } = await login();
    const a = await newMember(agent, 'Aaa Bbb');
    await sell(agent, a.id, 'Monthly', { start_date: addDays(todayStr(), -26), payment: { amount_mwk: 30000, method: 'cash' } });
    const d = (await agent.get('/api/dashboard')).body;
    expect(d.income_today_mwk).toBe(30000);
    expect(d.income_month_mwk).toBe(30000);
    expect(d.new_members_month).toBe(1);
    expect(d.expiring_count).toBe(1);
    expect(d.owing_count).toBe(1);
    expect(d.owing_total_mwk).toBe(10000);
  });
  it('totals stay correct with more than 500 payments and lists paginate', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    await pool.query(
      `INSERT INTO payments(member_id, amount_mwk, method, receipt_no, paid_at)
       SELECT $1, 1000, CASE WHEN g % 2 = 0 THEN 'cash' ELSE 'bank' END, 'BULK-' || g, $2::timestamptz - make_interval(mins => g)
       FROM generate_series(1, 650) g`, [m.id, new Date(nowMs())]);
    await pool.query(`UPDATE payments SET voided_at = paid_at, void_reason = 'test' WHERE receipt_no IN ('BULK-1','BULK-2')`);
    const r = await agent.get('/api/payments');
    expect(r.body.totals).toMatchObject({ count: 648, total_mwk: 648000, voided_count: 2 });
    expect(r.body.totals.by_method.cash + r.body.totals.by_method.bank).toBe(648000);
    expect(r.body.payments).toHaveLength(50);
    expect(r.body.has_more).toBe(true);
    const seen = new Set(r.body.payments.map((p: any) => p.id));
    let offset = 50, more = true;
    while (more) {
      const next = await agent.get(`/api/payments?offset=${offset}`);
      for (const p of next.body.payments) seen.add(p.id);
      more = next.body.has_more;
      offset += 50;
    }
    expect(seen.size).toBe(650);
    expect((await agent.get('/api/payments?method=cash')).body.totals.count).toBeLessThan(648);
    expect((await agent.get('/api/dashboard')).body.income_month_mwk).toBe(648000);
  });
  it('member filters run in SQL across all members (not just the first page)', async () => {
    const { agent } = await login();
    await pool.query(
      `INSERT INTO members(member_code, full_name, phone, joined_on) SELECT 'X-' || g, 'Bulk Member ' || lpad(g::text, 4, '0'), '0881', $1 FROM generate_series(1, 650) g`,
      [todayStr()]);
    // the very last members alphabetically are the ones with a plan / balance
    const last = (await pool.query(`SELECT id FROM members ORDER BY full_name DESC LIMIT 3`)).rows.map((r) => r.id);
    const t = todayStr();
    const ins = (id: string, s: number, e: number) => pool.query(
      `INSERT INTO subscriptions(member_id, plan_id, start_date, end_date, price_mwk, amount_due_mwk) VALUES ($1,$2,$3,$4,40000,40000)`,
      [id, plans['Monthly'], addDays(t, s), addDays(t, e)]);
    await ins(last[0], -20, 9); // active, owing everything
    await ins(last[1], -27, 2); // expiring, owing
    await ins(last[2], -40, -11); // expired, owing
    const count = async (f: string) => (await agent.get(`/api/members?filter=${f}&limit=100`)).body.members.length;
    expect(await count('active')).toBe(2);
    expect(await count('expiring')).toBe(1);
    expect(await count('owing')).toBe(3);
    const ex = (await agent.get('/api/members?filter=expired&limit=100&offset=600')).body.members; // the expired plan + 647 members with no plan
    expect(ex).toHaveLength(48);
    const d = (await agent.get('/api/dashboard')).body;
    expect(d.expiring_count).toBe(1);
    expect(d.owing_count).toBe(3);
    expect(d.owing_total_mwk).toBe(120000);
    const p1 = (await agent.get('/api/members?limit=100')).body;
    expect(p1.members).toHaveLength(100);
    expect(p1.has_more).toBe(true);
    const p7 = (await agent.get('/api/members?limit=100&offset=600')).body;
    expect(p7.members).toHaveLength(50);
    expect(p7.has_more).toBe(false);
    expect((await agent.get('/api/members?q=Bulk Member 0650')).body.members).toHaveLength(1);
  });
});

describe('check-out and attendance history', () => {
  async function activeMember(agent: any) {
    const m = await newMember(agent);
    await sell(agent, m.id, 'Monthly', { payment: { amount_mwk: 40000, method: 'cash' } });
    return m.id as string;
  }
  it('checkout sets the time, shows in today list, clears in-gym state and is audited', async () => {
    const { agent } = await login();
    const id = await activeMember(agent);
    const ci = (await agent.post('/api/checkins').send({ member_id: id })).body.check_in;
    expect(ci.checked_out_at).toBeNull();
    advance(30 * 60000);
    expect((await agent.get(`/api/members/${id}`)).body.member.open_check_in_id).toBe(ci.id);
    const out = await agent.post(`/api/checkins/${ci.id}/checkout`).send({});
    expect(out.status).toBe(200);
    expect(out.body.check_in.checked_out_at).toBeTruthy();
    expect(out.body.member.open_check_in_id).toBeNull();
    const today = (await agent.get('/api/checkins/today')).body.check_ins;
    expect(today[0].checked_out_at).toBeTruthy();
    expect((await pool.query("SELECT 1 FROM audit_log WHERE action='checkin.checkout' AND entity_id=$1", [ci.id])).rowCount).toBe(1);
  });
  it('rejects a second checkout, unknown ids and old visits', async () => {
    const { agent } = await login();
    const id = await activeMember(agent);
    const ci = (await agent.post('/api/checkins').send({ member_id: id })).body.check_in;
    advance(5 * 60000);
    expect((await agent.post(`/api/checkins/${ci.id}/checkout`).send({})).status).toBe(200);
    expect((await agent.post(`/api/checkins/${ci.id}/checkout`).send({})).status).toBe(409);
    expect((await agent.post('/api/checkins/00000000-0000-4000-8000-000000000000/checkout').send({})).status).toBe(404);
    const old = (await pool.query('INSERT INTO check_ins(member_id, checked_in_at) VALUES ($1, $2) RETURNING id', [id, ago(2 * 24 * 60)])).rows[0].id;
    expect((await agent.post(`/api/checkins/${old}/checkout`).send({})).status).toBe(400);
    expect((await request(app).post(`/api/checkins/${ci.id}/checkout`).send({})).status).toBe(401);
  });
  it('a member who checked out may check in again (same-day warning still shown)', async () => {
    const { agent } = await login();
    const id = await activeMember(agent);
    const ci = (await agent.post('/api/checkins').send({ member_id: id })).body.check_in;
    advance(5 * 60000);
    await agent.post(`/api/checkins/${ci.id}/checkout`).send({});
    expect((await agent.post('/api/checkins').send({ member_id: id })).status).toBe(409);
    expect((await agent.post('/api/checkins').send({ member_id: id, override: true })).status).toBe(201);
  });
  it('history is newest first with in/out, totals and pagination', async () => {
    const { agent } = await login();
    const id = await activeMember(agent);
    for (let d = 1; d <= 5; d++) {
      await pool.query(
        `INSERT INTO check_ins(member_id, checked_in_at, checked_out_at) VALUES ($1, $2, $3)`,
        [id, ago(d * 1440), d === 3 ? null : new Date(ago(d * 1440).getTime() + 85 * 60000)]);
    }
    const r = await agent.get(`/api/members/${id}/checkins?limit=3`);
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(5);
    expect(r.body.this_month).toBe(5); // 26 Nov and the 5 days before it are all in November
    expect(r.body.check_ins).toHaveLength(3);
    const times = r.body.check_ins.map((c: any) => new Date(c.checked_in_at).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(r.body.check_ins[0].checked_out_at).toBeTruthy();
    expect(r.body.check_ins[2].checked_out_at).toBeNull();
    expect(r.body.check_ins[0].day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const r2 = await agent.get(`/api/members/${id}/checkins?limit=3&before=${encodeURIComponent(r.body.next_before)}`);
    expect(r2.body.check_ins).toHaveLength(2);
    expect(r2.body.next_before).toBeNull();
    expect((await agent.get('/api/members/00000000-0000-4000-8000-000000000000/checkins')).status).toBe(404);
  });
  it('gender accepts only male or female', async () => {
    const { agent } = await login();
    expect((await agent.post('/api/members').send({ full_name: 'Gender Other', phone: '0881112223', gender: 'other' })).status).toBe(400);
    const ok = await agent.post('/api/members').send({ full_name: 'Gender Fem', phone: '0881112223', gender: 'female' });
    expect(ok.status).toBe(201);
    expect((await agent.patch(`/api/members/${ok.body.member.id}`).send({ gender: 'other' })).status).toBe(400);
    await expect(pool.query(`UPDATE members SET gender='other' WHERE id=$1`, [ok.body.member.id])).rejects.toThrow();
  });
  it('date of birth, notes and emergency contact are gone from member create/update', async () => {
    const { agent } = await login();
    const r = await agent.post('/api/members').send({ full_name: 'No Dob', phone: '0881112223', date_of_birth: '1990-01-01', notes: 'x', emergency_contact: 'y' });
    expect(r.status).toBe(201);
    for (const k of ['date_of_birth', 'notes', 'emergency_contact']) expect(r.body.member).not.toHaveProperty(k);
    const col = await pool.query("SELECT 1 FROM information_schema.columns WHERE table_name='members' AND column_name IN ('date_of_birth','notes','emergency_contact')");
    expect(col.rowCount).toBe(0);
  });
});

describe('database constraints', () => {
  it('rejects inconsistent subscription rows', async () => {
    const { agent } = await login();
    const m = await newMember(agent);
    const ins = (s: string, e: string, price: number, disc: number, due: number) => pool.query(
      `INSERT INTO subscriptions(member_id, plan_id, start_date, end_date, price_mwk, discount_mwk, amount_due_mwk) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [m.id, plans['Daily'], s, e, price, disc, due]);
    await expect(ins('2026-11-10', '2026-11-09', 100, 0, 100)).rejects.toThrow(); // end before start
    await expect(ins('2026-11-10', '2026-11-10', 100, 0, 90)).rejects.toThrow(); // due != price - discount
    await expect(ins('2026-11-10', '2026-11-10', -1, 0, -1)).rejects.toThrow();
    await expect(ins('2026-11-10', '2026-11-10', 100, 0, 100)).resolves.toBeTruthy();
  });
});

describe('missing check-outs', () => {
  it('lists only past days without check-out, and set-checkout validates', async () => {
    const { agent } = await login();
    const m = (await agent.post('/api/members').send({ full_name: 'Forgetful One', phone: '0881112223' })).body.member;
    const ins = async (inAt: Date, outAt: Date | null) =>
      (await pool.query(`INSERT INTO check_ins(member_id, checked_in_at, checked_out_at) VALUES ($1,$2,$3) RETURNING id`, [m.id, inAt, outAt])).rows[0].id;
    // yesterday 09:00 gym time = 07:00Z
    const missing = await ins(new Date('2026-11-25T07:00:00Z'), null);
    await ins(new Date('2026-11-24T07:00:00Z'), new Date('2026-11-24T08:00:00Z'));
    await ins(new Date('2026-10-17T07:00:00Z'), null); // 40 days ago
    const today = await ins(new Date('2026-11-26T07:59:00Z'), null);
    const r = await agent.get('/api/checkins/missing-checkout');
    expect(r.status).toBe(200);
    expect(r.body.check_ins.map((c: any) => c.id)).toEqual([missing]);
    expect(r.body.check_ins[0]).toMatchObject({ full_name: 'Forgetful One', member_code: 'GM-0001', day: '2026-11-25' });
    expect(r.body.check_ins.find((c: any) => c.id === today)).toBeUndefined();
    expect((await agent.get('/api/checkins/missing-checkout?days=30')).body.count).toBe(1);
    expect((await agent.get('/api/dashboard')).body.missing_checkout_count).toBe(1);
    expect((await agent.post(`/api/checkins/${missing}/set-checkout`).send({ time: '08:00' })).status).toBe(400);
    expect((await agent.post(`/api/checkins/${missing}/set-checkout`).send({ time: '9:5' })).status).toBe(400);
    const ok = await agent.post(`/api/checkins/${missing}/set-checkout`).send({ time: '10:30' });
    expect(ok.status).toBe(200);
    expect(new Date(ok.body.check_in.checked_out_at).getTime() - new Date(r.body.check_ins[0].checked_in_at).getTime()).toBe(90 * 60000);
    expect((await agent.post(`/api/checkins/${missing}/set-checkout`).send({ time: '11:00' })).status).toBe(409);
    expect((await pool.query("SELECT 1 FROM audit_log WHERE action='checkin.set_checkout'")).rowCount).toBe(1);
    expect((await agent.get('/api/checkins/missing-checkout')).body.count).toBe(0);
  });
  it('does not depend on the time of day: late-night clock still counts yesterday as missing', async () => {
    const { agent } = await login();
    const m = (await agent.post('/api/members').send({ full_name: 'Night Owl', phone: '0881112223' })).body.member;
    await pool.query(`INSERT INTO check_ins(member_id, checked_in_at) VALUES ($1,$2)`, [m.id, new Date('2026-11-25T20:00:00Z')]); // 22:00 local
    setNow(new Date('2026-11-26T00:30:00Z')); // 02:30 local on the 26th: 22:00 on the 25th is "yesterday", not today
    const r = await agent.get('/api/checkins/missing-checkout');
    expect(r.body.count).toBe(1);
    expect(r.body.check_ins[0].day).toBe('2026-11-25');
  });
});
