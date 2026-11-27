import { Pool, PoolClient } from 'pg';
import { config } from './config';
import { dayRangeSql, todayStr } from './util';

type Q = Pool | PoolClient;

/**
 * Member rows with their subscription state and balance, all computed in SQL.
 * $1 = today (gym date), $2 = "expiring" threshold in days. `inner` adds further params after those.
 *
 * Subscription picking:
 *   cur  = the CURRENT subscription (start <= today <= end)
 *   up   = the earliest UPCOMING one (start > today)
 *   past = the most recently ended one
 * state: active/expiring (cur) > upcoming (only a future plan) > expired (only past plans) > none.
 * A current plan that is followed straight away by an upcoming one is not "expiring": it was already renewed.
 */
const baseSql = (inner: string) => `
SELECT m.*, oc.id AS open_check_in_id, oc.checked_in_at AS open_check_in_at,
  COALESCE(cur.id, up.id, past.id) AS sub_id,
  COALESCE(cur.plan_name, up.plan_name, past.plan_name) AS plan_name,
  COALESCE(cur.start_date, up.start_date, past.start_date) AS start_date,
  COALESCE(cur.end_date, up.end_date, past.end_date) AS end_date,
  cur.id AS current_sub_id,
  up.start_date AS next_start_date, up.plan_name AS next_plan_name,
  CASE
    WHEN cur.id IS NOT NULL THEN
      CASE WHEN (cur.end_date - $1::date) <= $2::int AND NOT (up.id IS NOT NULL AND up.start_date <= cur.end_date + 1) THEN 'expiring' ELSE 'active' END
    WHEN up.id IS NOT NULL THEN 'upcoming'
    WHEN past.id IS NOT NULL THEN 'expired'
    ELSE 'none'
  END AS state,
  CASE
    WHEN cur.id IS NOT NULL THEN (cur.end_date - $1::date)
    WHEN up.id IS NOT NULL THEN NULL
    WHEN past.id IS NOT NULL THEN (past.end_date - $1::date)
  END AS days_left,
  (COALESCE(due.total, 0) - COALESCE(paid.total, 0))::bigint AS balance_mwk
FROM members m
LEFT JOIN LATERAL (
  SELECT id, checked_in_at FROM check_ins
  WHERE member_id = m.id AND checked_out_at IS NULL AND ${dayRangeSql('checked_in_at', '$1', '$1')}
  ORDER BY checked_in_at DESC LIMIT 1) oc ON true
LEFT JOIN LATERAL (
  SELECT s.id, s.start_date, s.end_date, p.name AS plan_name FROM subscriptions s JOIN plans p ON p.id = s.plan_id
  WHERE s.member_id = m.id AND s.status <> 'cancelled' AND s.start_date <= $1::date AND s.end_date >= $1::date
  ORDER BY s.end_date DESC LIMIT 1) cur ON true
LEFT JOIN LATERAL (
  SELECT s.id, s.start_date, s.end_date, p.name AS plan_name FROM subscriptions s JOIN plans p ON p.id = s.plan_id
  WHERE s.member_id = m.id AND s.status <> 'cancelled' AND s.start_date > $1::date
  ORDER BY s.start_date LIMIT 1) up ON true
LEFT JOIN LATERAL (
  SELECT s.id, s.start_date, s.end_date, p.name AS plan_name FROM subscriptions s JOIN plans p ON p.id = s.plan_id
  WHERE s.member_id = m.id AND s.status <> 'cancelled' AND s.end_date < $1::date
  ORDER BY s.end_date DESC LIMIT 1) past ON true
LEFT JOIN LATERAL (SELECT SUM(amount_due_mwk) AS total FROM subscriptions WHERE member_id = m.id AND status <> 'cancelled') due ON true
LEFT JOIN LATERAL (SELECT SUM(amount_mwk) AS total FROM payments WHERE member_id = m.id AND voided_at IS NULL) paid ON true
WHERE ${inner}`;

export function decorate(row: any) {
  const owing = row.balance_mwk > 0;
  const frozen = row.status === 'frozen';
  const archived = row.status === 'archived';
  // gray = archived; red = frozen / expired / no plan / owing; orange = expiring or not started yet; green = active
  const color = archived ? 'gray'
    : frozen || row.state === 'expired' || row.state === 'none' || owing ? 'red'
    : row.state === 'expiring' || row.state === 'upcoming' ? 'orange' : 'green';
  const allowed = row.status === 'active' && (row.state === 'active' || row.state === 'expiring');
  return { ...row, owing, color, allowed };
}

const head = () => [todayStr(), config.expiringDays];

export async function getMember(db: Q, id: string) {
  const r = await db.query(`SELECT * FROM (${baseSql('m.id = $3')}) x`, [...head(), id]);
  return r.rows[0] ? decorate(r.rows[0]) : null;
}

export type MemberFilter = 'active' | 'expiring' | 'expired' | 'owing' | 'frozen' | 'archived';
export const MEMBER_FILTERS: MemberFilter[] = ['active', 'expiring', 'expired', 'owing', 'frozen', 'archived'];

export async function searchMembers(
  db: Q,
  o: { q?: string; filter?: MemberFilter; includeArchived?: boolean; limit?: number; offset?: number },
) {
  const limit = o.limit ?? 50;
  const params: unknown[] = head();
  const inner: string[] = ['true'];
  if (o.q && o.q.trim()) {
    params.push(`%${o.q.trim()}%`);
    inner.push(`(m.full_name ILIKE $${params.length} OR m.phone ILIKE $${params.length} OR m.member_code ILIKE $${params.length})`);
  }
  if (o.filter === 'frozen') inner.push(`m.status = 'frozen'`);
  else if (o.filter === 'archived') inner.push(`m.status = 'archived'`);
  else if (!o.includeArchived) inner.push(`m.status <> 'archived'`);
  const outer: string[] = ['true'];
  if (o.filter === 'active') outer.push(`status = 'active' AND state IN ('active','expiring')`);
  else if (o.filter === 'expiring') outer.push(`state = 'expiring'`);
  else if (o.filter === 'expired') outer.push(`state IN ('expired','none')`);
  else if (o.filter === 'owing') outer.push(`balance_mwk > 0`);
  params.push(limit + 1, o.offset ?? 0);
  const r = await db.query(
    `SELECT * FROM (${baseSql(inner.join(' AND '))}) x WHERE ${outer.join(' AND ')}
     ORDER BY full_name, id LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  const has_more = r.rows.length > limit;
  return { members: r.rows.slice(0, limit).map(decorate), has_more };
}

/** Dashboard member counts, straight from SQL (no row limit). */
export async function memberCounts(db: Q) {
  const r = await db.query(
    `SELECT COUNT(*) FILTER (WHERE state = 'expiring')::bigint AS expiring_count,
            COUNT(*) FILTER (WHERE balance_mwk > 0)::bigint AS owing_count,
            COALESCE(SUM(balance_mwk) FILTER (WHERE balance_mwk > 0), 0)::bigint AS owing_total_mwk
     FROM (${baseSql(`m.status <> 'archived'`)}) x`, head());
  return r.rows[0] as { expiring_count: number; owing_count: number; owing_total_mwk: number };
}
