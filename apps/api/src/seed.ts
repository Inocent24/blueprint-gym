import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { pool } from './db';
import { migrate } from './migrate';
import { addDays, todayStr } from './util';

async function main() {
  const prod = process.env.NODE_ENV === 'production';
  await migrate(pool);
  const existing = (await pool.query('SELECT COUNT(*)::int AS n FROM owners')).rows[0].n;
  if (existing > 0) {
    console.log(process.argv.includes('--if-empty')
      ? 'Database already has owners; seed skipped (--if-empty).'
      : 'Database already has owners; seed skipped (reset the DB to re-seed).');
    return;
  }
  if (prod) {
    for (const k of ['SEED_OWNER_PASSWORD', 'SEED_MANAGER_PASSWORD']) {
      if ((process.env[k] ?? '').length < 12) throw new Error(`Refusing to seed in production: ${k} must be set (at least 12 characters)`);
    }
  }
  const phone = '0999000111';
  const password = process.env.SEED_OWNER_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const owner = (await pool.query(
    `INSERT INTO owners(full_name, phone, email, password_hash, role) VALUES ('Gym Owner', $1, 'owner@blueprintgym.local', $2, 'owner') RETURNING id`,
    [phone, await bcrypt.hash(password, 10)])).rows[0];
  const mPhone = '0999000222';
  const mPassword = process.env.SEED_MANAGER_PASSWORD || crypto.randomBytes(9).toString('base64url');
  await pool.query(
    `INSERT INTO owners(full_name, phone, email, password_hash, role) VALUES ('Gym Manager', $1, 'manager@blueprintgym.local', $2, 'manager')`,
    [mPhone, await bcrypt.hash(mPassword, 10)]);

  const plans: Record<string, any> = {};
  for (const [name, days, price] of [['Daily', 1, 2000], ['2 Weeks', 14, 15000], ['Monthly', 30, 40000]] as const) {
    plans[name] = (await pool.query('INSERT INTO plans(name, duration_days, price_mwk) VALUES ($1,$2,$3) RETURNING *', [name, days, price])).rows[0];
  }

  const today = todayStr();
  // [name, phone, plan, startOffsetDays (from today), paid]
  const demo: [string, string, string, number, number][] = [
    ['Chikondi Banda', '0881234501', 'Monthly', -5, 40000],   // active, 25 days left
    ['Tadala Phiri', '0991234502', 'Monthly', -20, 40000],    // active, 10 days left
    ['Mphatso Kamanga', '0881234503', 'Monthly', -26, 40000], // expiring (3 days)
    ['Limbani Mwale', '0991234504', '2 Weeks', -11, 15000],   // expiring (2 days)
    ['Yamikani Chirwa', '0881234505', 'Monthly', -45, 40000], // expired
    ['Thoko Nyirenda', '0991234506', '2 Weeks', -30, 15000],  // expired
    ['Kondwani Gondwe', '0881234507', 'Monthly', -3, 20000],  // active, owing 20,000
    ['Chisomo Msiska', '0991234508', 'Monthly', -10, 0],      // active, owing all
    ['Dalitso Kumwenda', '0881234509', '2 Weeks', -2, 15000], // active
    ['Grace Tembo', '0991234510', 'Daily', 0, 2000],          // active today
    ['Madalitso Zulu', '0881234511', 'Monthly', -5, 40000],   // frozen (status set below)
    ['Patuma Salima', '0991234512', 'Monthly', -60, 40000],   // archived (status set below)
    ['Fatsani Lungu', '0881234513', 'Monthly', 5, 40000],     // plan starts in 5 days (upcoming)
  ];
  const methods = ['cash', 'airtel_money', 'tnm_mpamba', 'cash', 'bank'];
  let i = 0;
  for (const [name, mphone, planName, off, paid] of demo) {
    const plan = plans[planName];
    const start = addDays(today, off);
    const end = addDays(start, plan.duration_days - 1);
    const code = `GM-${String(i + 1).padStart(4, '0')}`;
    const m = (await pool.query(
      `INSERT INTO members(member_code, full_name, phone, joined_on, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [code, name, mphone, start > today ? today : start, owner.id])).rows[0];
    const s = (await pool.query(
      `INSERT INTO subscriptions(member_id, plan_id, start_date, end_date, price_mwk, discount_mwk, amount_due_mwk, created_by)
       VALUES ($1,$2,$3,$4,$5,0,$5,$6) RETURNING id`, [m.id, plan.id, start, end, plan.price_mwk, owner.id])).rows[0];
    if (paid > 0) {
      const when = `${start > today ? today : start}T10:00:00+02:00`;
      await pool.query(
        `INSERT INTO payments(member_id, subscription_id, amount_mwk, method, receipt_no, recorded_by, paid_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [m.id, s.id, paid, methods[i % methods.length], `R-${start.slice(0, 4)}-${String(i + 1).padStart(6, '0')}`, owner.id, when]);
    }
    // check-ins: active members visited recently; Grace today
    if (end >= today && start <= today) {
      const visits = off === 0 ? [] : [-1, -2].filter((d) => d >= off);
      for (const d of visits) {
        const inAt = `${addDays(today, d)}T0${6 + (i % 3)}:30:00+02:00`;
        const mins = 45 + ((i * 37 + Math.abs(d) * 13) % 76); // 45-120 min
        const forgot = i % 4 === 3 && d === -2; // a couple of visits with no check-out
        await pool.query(
          `INSERT INTO check_ins(member_id, subscription_id, checked_in_at, checked_out_at, allowed, recorded_by)
           VALUES ($1,$2,$3::timestamptz,CASE WHEN $5 THEN NULL ELSE $3::timestamptz + make_interval(mins => $6) END,true,$4)`,
          [m.id, s.id, inAt, owner.id, forgot, mins]);
      }
    }
    i++;
  }
  // today: Grace already left; Chikondi and Tadala are in the gym now
  await pool.query(`UPDATE members SET status='frozen' WHERE full_name='Madalitso Zulu'`);
  await pool.query(`UPDATE members SET status='archived' WHERE full_name='Patuma Salima'`);
  const byName = async (n: string) => (await pool.query('SELECT id FROM members WHERE full_name=$1', [n])).rows[0].id;
  await pool.query(
    `INSERT INTO check_ins(member_id, checked_in_at, checked_out_at, allowed, recorded_by)
     VALUES ($1, now() - interval '200 minutes', now() - interval '125 minutes', true, $2)`, [await byName('Grace Tembo'), owner.id]);
  await pool.query(`INSERT INTO check_ins(member_id, checked_in_at, allowed, recorded_by) VALUES ($1, now() - interval '50 minutes', true, $2)`, [await byName('Chikondi Banda'), owner.id]);
  await pool.query(`INSERT INTO check_ins(member_id, checked_in_at, allowed, recorded_by) VALUES ($1, now() - interval '20 minutes', true, $2)`, [await byName('Tadala Phiri'), owner.id]);
  await pool.query(`SELECT setval('member_code_seq', $1)`, [demo.length]);
  await pool.query(`SELECT setval('receipt_seq', $1)`, [demo.length]);

  if (prod) {
    console.log('Seeded demo data. Logins: owner phone 0999000111, manager phone 0999000222 (passwords from SEED_* env vars).');
    return;
  }
  const file = path.resolve(__dirname, '../SEED_CREDENTIALS.local.md');
  fs.writeFileSync(file, `# Seed logins (local dev only)\n\n## Owner\n- Phone: ${phone}\n- Email: owner@blueprintgym.local\n- Password: ${password}\n\n## Manager\n- Phone: ${mPhone}\n- Email: manager@blueprintgym.local\n- Password: ${mPassword}\n`);
  console.log('\nSeeded. Login:');
  console.log(`  owner   phone: ${phone}  password: ${password}`);
  console.log(`  manager phone: ${mPhone}  password: ${mPassword}`);
  console.log(`  (saved to ${file})\n`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
