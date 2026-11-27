import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, uuid } from './api';
import { statusText } from './format';
import { errMsg, useT } from './i18n';
import { IconBack, IconOut } from './icons';

export function Header({ title, back, action, logo }: { title: string; back?: string | true; action?: ReactNode; logo?: boolean }) {
  const nav = useNavigate();
  const { t } = useT();
  return (
    <header className="topbar">
      {back ? (
        <button className="back" aria-label={t('app.back')} onClick={() => (back === true ? nav(-1) : nav(back))}>
          <IconBack />
        </button>
      ) : null}
      {logo ? <img className="topbar-logo" src="/favicon.svg" alt="" width={36} height={36} /> : null}
      <h1>{title}</h1>
      <div className="topbar-action">{action}</div>
    </header>
  );
}

export function Chip({ m }: { m: { color: string; state: string; days_left: number | null; owing: boolean; status?: string; start_date?: string } }) {
  const { t } = useT();
  if (m.status === 'archived') return <span className="chip gray">{t('status.archived')}</span>;
  if (m.status === 'frozen') return <span className="chip red">{t('status.frozen')}</span>;
  return (
    <span className={`chip ${m.color}`}>
      {m.owing && m.state !== 'expired' ? t('status.owes') : ''}{statusText(m)}
    </span>
  );
}

export type Loaded<T> = { data: T | null; error: string; loading: boolean; reload: () => void };

/** One place for loading / error (with Retry) / empty. Renders children once data is there. */
export function LoadState<T>({ q, empty, emptyText, children, inline }: {
  q: Loaded<T>; empty?: boolean; emptyText?: string; children?: ReactNode; inline?: boolean;
}) {
  const { t } = useT();
  if (q.error && !q.data) {
    return (
      <div className="load-state" role="alert">
        <ErrorBox msg={q.error} />
        <button type="button" className="btn ghost" onClick={q.reload}>{t('common.retry')}</button>
      </div>
    );
  }
  if (!q.data) return q.loading ? <p className={inline ? 'muted pad' : 'load-state'} role="status">{t('common.loading')}</p> : null;
  return (
    <>
      {q.error && <div className="load-state"><ErrorBox msg={q.error} /><button type="button" className="btn ghost" onClick={q.reload}>{t('common.retry')}</button></div>}
      {empty ? <p className="muted pad">{emptyText}</p> : children}
    </>
  );
}

/** A client id that stays the same for one form/submit (so a retry can't double-save) and renews on demand. */
export function useClientId() {
  const [id, setId] = useState(uuid);
  return [id, () => setId(uuid())] as const;
}

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    fn().then((d) => live && (setData(d), setError(''))).catch((e) => live && setError(errMsg(e))).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1) } as Loaded<T>;
}

/** Big Check out button: ends the visit with the given check-in id. */
export function CheckoutButton({ id, onDone, big, className = '' }: { id: string; onDone: (r: any) => void; big?: boolean; className?: string }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go() {
    setBusy(true); setErr('');
    try { onDone(await api(`/checkins/${id}/checkout`, { method: 'POST', body: {} })); }
    catch (e: any) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" className={`btn warn ${big ? 'big' : 'checkout'} ${className}`} disabled={busy} onClick={go}>
        <IconOut /> {busy ? t('checkin.checkingOut') : t('checkin.checkOut')}
      </button>
      <ErrorBox msg={err} />
    </>
  );
}

/** "MWK 2,000" with the currency drawn smaller so big amounts stay on one line (text is identical to mwk()). */
export const Money = ({ n }: { n: number }) => <><span className="unit">MWK </span>{Math.round(n).toLocaleString('en-US')}</>;

export const ErrorBox = ({ msg }: { msg: string }) => (msg ? <div className="alert error" role="alert">{msg}</div> : null);

export function MemberRow({ m, to, onPick }: { m: any; to?: string; onPick?: () => void }) {
  const Inner = (
    <>
      <span className={`dot ${m.color}`} aria-hidden />
      <span className="row-main">
        <strong>{m.full_name}</strong>
        <small>{m.member_code} · {m.phone}</small>
      </span>
      <Chip m={m} />
    </>
  );
  return onPick ? (
    <button type="button" className="row" onClick={onPick}>{Inner}</button>
  ) : (
    <Link to={to!} className="row">{Inner}</Link>
  );
}

/** Paged list ("Load more"). `path` carries every filter; the first page's whole response (totals etc.) is `data`. */
export function usePaged<T = any>(path: string, field: string, size = 50) {
  const [items, setItems] = useState<T[]>([]);
  const [first, setFirst] = useState<any>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const gen = useRef(0);
  const load = useCallback(async (offset: number) => {
    const g = gen.current;
    try {
      const r = await api(`${path}${path.includes('?') ? '&' : '?'}limit=${size}&offset=${offset}`);
      if (g !== gen.current) return;
      setItems((prev) => (offset ? [...prev, ...r[field]] : r[field]));
      if (!offset) setFirst(r);
      setHasMore(!!r.has_more); setError('');
    } catch (e) { if (g === gen.current) setError(errMsg(e)); }
  }, [path, field, size]);
  useEffect(() => {
    gen.current++;
    setLoading(true);
    const g = gen.current;
    load(0).finally(() => g === gen.current && setLoading(false));
  }, [load, tick]);
  const loadMore = async () => { setBusy(true); await load(items.length); setBusy(false); };
  return { items, data: first as any, hasMore, error, loading, busy, loadMore, reload: () => setTick((t) => t + 1) };
}

export function LoadMore({ p }: { p: { hasMore: boolean; busy: boolean; loadMore: () => void } }) {
  const { t } = useT();
  return p.hasMore ? <button type="button" className="btn ghost big" disabled={p.busy} onClick={p.loadMore}>{p.busy ? t('common.loading') : t('common.loadMore')}</button> : null;
}
