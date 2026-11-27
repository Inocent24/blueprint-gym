import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtDateTime, METHODS, methodLabel, mwk } from '../format';
import { useT } from '../i18n';
import { Header, LoadMore, LoadState, usePaged } from '../ui';

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function Payments() {
  const { t: tt } = useT();
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [method, setMethod] = useState('');
  const list = usePaged(`/payments?from=${from}&to=${to}${method ? `&method=${method}` : ''}`, 'payments');
  const data = list.data;
  const monthStart = iso(new Date(now.getFullYear(), now.getMonth(), 1));
  const daysAgo = (n: number) => { const f = new Date(); f.setDate(f.getDate() - n); return iso(f); };
  const today = iso(now);
  const active = to !== today ? '' : from === today ? 'today' : from === daysAgo(6) ? 'week' : from === monthStart ? 'month' : '';
  const preset = (days: number) => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - days); setFrom(iso(f)); setTo(iso(t)); };
  return (
    <>
      <Header title={tt('payments.title')} />
      <div className="chips" role="group" aria-label={tt('payments.period')}>
        <button className={`fchip ${active === 'today' ? 'on' : ''}`} aria-pressed={active === 'today'} onClick={() => preset(0)}>{tt('common.today')}</button>
        <button className={`fchip ${active === 'week' ? 'on' : ''}`} aria-pressed={active === 'week'} onClick={() => preset(6)}>{tt('payments.days7')}</button>
        <button className={`fchip ${active === 'month' ? 'on' : ''}`} aria-pressed={active === 'month'} onClick={() => { const n = new Date(); setFrom(iso(new Date(n.getFullYear(), n.getMonth(), 1))); setTo(iso(n)); }}>{tt('common.thisMonth')}</button>
      </div>
      <div className="grid2 filters">
        <label>{tt('payments.from')}<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>{tt('payments.to')}<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <label className="filters">{tt('common.method')}
        <select value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="">{tt('payments.allMethods')}</option>
          {METHODS.map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}
        </select>
      </label>
      <LoadState q={list} empty={list.items.length === 0 && !!data} emptyText={tt('payments.none')}>
        {data && (
          <div className="totals" data-testid="payment-totals">
            <strong>{mwk(data.totals.total_mwk)}</strong>
            <span>{tt('payments.count', { n: data.totals.count })}{data.totals.voided_count ? ` · ${tt('payments.voidedCount', { n: data.totals.voided_count })}` : ''}</span>
            <small>{Object.entries(data.totals.by_method).map(([k, v]) => <span key={k}>{methodLabel(k)} {mwk(v as number)}</span>)}</small>
          </div>
        )}
        <div className="list">
          {list.items.map((p: any) => (
            <Link key={p.id} to={`/receipt/${p.id}`} className="row">
              <span className="row-main">
                <strong className={p.voided_at ? 'void' : ''}>{mwk(p.amount_mwk)} · {p.member_name}</strong>
                <small>{p.receipt_no} · {methodLabel(p.method)} · {fmtDateTime(p.paid_at)}{p.voided_at ? ` · ${tt('status.voided')}` : ''}</small>
              </span>
            </Link>
          ))}
        </div>
        <LoadMore p={list} />
      </LoadState>
    </>
  );
}
