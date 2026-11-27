import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app';
import { pool } from '../src/db';
import { setClock, nowMs } from '../src/clock';

export const app = createApp();
export { pool };

// 10:00 gym time (UTC+2) on a fixed day: nothing depends on the real time of day.
export const FIXED_NOW = new Date('2026-11-26T08:00:00Z');
export const setNow = (d: Date = FIXED_NOW) => setClock(d);
export const ago = (min: number) => new Date(nowMs() - min * 60000);
export const advance = (ms: number) => setClock(nowMs() + ms);

export const OWNER = { phone: '0999111222', email: 't@x.com', password: 'secret-pass-1' };
export const MANAGER = { phone: '0999222333', email: 'm@x.com', password: 'manager-pass-1' };

export async function reset() {
  setNow();
  await pool.query('TRUNCATE audit_log, check_ins, payments, subscriptions, members, plans, owners RESTART IDENTITY CASCADE');
  await pool.query('ALTER SEQUENCE member_code_seq RESTART WITH 1');
  await pool.query('ALTER SEQUENCE receipt_seq RESTART WITH 1');
}

export async function seedBasics() {
  await pool.query(`INSERT INTO owners(full_name, phone, email, password_hash, role) VALUES ('Test Owner',$1,$2,$3,'owner')`,
    [OWNER.phone, OWNER.email, await bcrypt.hash(OWNER.password, 4)]);
  await pool.query(`INSERT INTO owners(full_name, phone, email, password_hash, role) VALUES ('Test Manager',$1,$2,$3,'manager')`,
    [MANAGER.phone, MANAGER.email, await bcrypt.hash(MANAGER.password, 4)]);
  const p = await pool.query(`INSERT INTO plans(name, duration_days, price_mwk) VALUES ('Daily',1,2000),('2 Weeks',14,15000),('Monthly',30,40000) RETURNING id, name`);
  const plans: Record<string, string> = {};
  for (const r of p.rows) plans[r.name] = r.id;
  return plans;
}

export async function login(identifier = OWNER.phone, password = OWNER.password) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/login').send({ identifier, password });
  return { agent, res: r };
}
export const loginManager = () => login(MANAGER.phone, MANAGER.password);
