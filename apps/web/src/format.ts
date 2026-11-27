import { getLang, tr, TKey } from './i18n';
import { NY_DAYS, NY_MONTHS_SHORT } from './i18n/ny';

export const mwk = (n: number) => `MWK ${Math.round(n).toLocaleString('en-US')}`;
export const METHODS = ['cash', 'airtel_money', 'tnm_mpamba', 'bank', 'card'];
export const methodLabel = (m: string) => tr(`method.${m}` as TKey);
const ny = () => getLang() === 'ny';
const parts = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return { y, m, d }; };

export function fmtDate(s?: string | null) {
  if (!s) return '—';
  if (ny()) { const { y, m, d } = parts(s); return `${d} ${NY_MONTHS_SHORT[m - 1]} ${y}`; }
  const d = new Date(`${s.slice(0, 10)}T00:00:00`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtTime(s: string) {
  return new Date(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function fmtDateTime(s: string) {
  const d = new Date(s);
  if (ny()) return `${d.getDate()} ${NY_MONTHS_SHORT[d.getMonth()]}, ${fmtTime(s)}`;
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM-DD' -> 'Wed 26 Nov 2026' (or 'Lachitatu 26 Nov 2026') */
export function fmtDay(s: string) {
  const { y, m, d } = parts(s);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return ny() ? `${NY_DAYS[wd]} ${d} ${NY_MONTHS_SHORT[m - 1]} ${y}` : `${WD[wd]} ${d} ${MON[m - 1]} ${y}`;
}
/** minutes between two ISO timestamps -> '1 h 25 min' */
export function fmtDuration(from: string, to: string) {
  const min = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  const h = Math.floor(min / 60), r = min % 60;
  const H = tr('time.h'), M = tr('time.min');
  return h ? (r ? `${h} ${H} ${r} ${M}` : `${h} ${H}`) : `${min} ${M}`;
}
/** 'YYYY-MM-DD' -> 'Mon 1 Dec' */
export function fmtDayShort(s: string) {
  const { m, d, y } = parts(s);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return ny() ? `${NY_DAYS[wd]} ${d} ${NY_MONTHS_SHORT[m - 1]}` : `${WD[wd]} ${d} ${MON[m - 1]}`;
}
export function statusText(m: { state: string; days_left: number | null; owing: boolean; start_date?: string }) {
  if (m.state === 'none') return tr('status.noPlan');
  if (m.state === 'upcoming') return tr('status.startsOn', { date: m.start_date ? fmtDayShort(m.start_date) : '' });
  if (m.state === 'expired') return tr('status.expiredAgo', { n: Math.abs(m.days_left ?? 0) });
  if (m.state === 'expiring' && m.days_left === 0) return tr('status.endsToday');
  return tr('status.daysLeft', { n: m.days_left ?? 0 });
}

/** Big status word for a member card. Archived and frozen come before the plan state. */
export function stateLabel(m: { status?: string; state: string }, noneKey: 'checkin.noPlanYet' | 'profile.noPlanState') {
  if (m.status === 'archived') return tr('checkin.stateArchived');
  if (m.status === 'frozen') return tr('checkin.stateFrozen');
  switch (m.state) {
    case 'none': return tr(noneKey);
    case 'upcoming': return tr('checkin.stateUpcoming');
    case 'expired': return tr('checkin.stateExpired');
    case 'expiring': return tr('checkin.stateExpiring');
    default: return tr('checkin.stateActive');
  }
}
