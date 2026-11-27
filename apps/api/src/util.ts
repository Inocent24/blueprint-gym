import { config } from './config';
import { now } from './clock';

export function todayStr(d: Date = now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: config.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
export function diffDays(a: string, b: string): number {
  const p = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((p(a) - p(b)) / 86400000);
}
export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}
/** Digits only: "+265 999-000 111" -> "265999000111". */
export const normPhone = (s: string) => s.replace(/\D/g, '');

/** SQL: rows of timestamptz column `col` that fall on gym-local dates $from..$to (inclusive). Index friendly (no function on the column). */
export function dayRangeSql(col: string, from: string, to: string): string {
  return `${col} >= (${from}::date)::timestamp AT TIME ZONE '${config.tz}' AND ${col} < ((${to}::date + 1))::timestamp AT TIME ZONE '${config.tz}'`;
}
