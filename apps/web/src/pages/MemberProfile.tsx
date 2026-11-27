import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api';
import { fmtDate, fmtDateTime, fmtDay, fmtDayShort, fmtDuration, fmtTime, methodLabel, mwk, stateLabel, statusText } from '../format';
import { errMsg, TKey, useT } from '../i18n';
import { CheckoutButton, ErrorBox, Header, LoadState, useLoad } from '../ui';

export default function MemberProfile() {
  const { t: tt } = useT();
  const { id } = useParams();
  const q = useLoad(() => api(`/members/${id}`), [id]);
  const { data, reload } = q;
  const reactivated = !!(useLocation().state as any)?.reactivated;
  const [tab, setTab] = useState<'payments' | 'attendance' | 'info'>('payments');
  if (!data) return <><Header title={tt('profile.title')} back="/members" /><LoadState q={q} /></>;
  const m = data.member;
  return (
    <>
      <Header title={m.full_name} back="/members" action={<Link className="btn ghost small" to={`/members/${id}/edit`}>{tt('common.edit')}</Link>} />
      <div className={`result ${m.color} left`}>
        <p className="code">{m.member_code} · {m.phone}</p>
        <p className="state">{stateLabel(m, 'profile.noPlanState')}</p>
        <p>{m.plan_name ? tt('profile.endsStatus', { plan: m.plan_name, date: fmtDate(m.end_date), status: statusText(m) }) : tt('profile.noPlanSold')}</p>
        {m.next_start_date && m.state !== 'upcoming' && <p>{tt('profile.nextPlan', { plan: m.next_plan_name, date: fmtDayShort(m.next_start_date) })}</p>}
        <p><strong>{m.balance_mwk > 0 ? tt('profile.owes', { amount: mwk(m.balance_mwk) }) : tt('profile.fullyPaid')}</strong></p>
        {m.status !== 'active' && <p>{tt('profile.account', { status: tt(`status.${m.status}` as TKey) })}</p>}
      </div>
      {reactivated && <div className="alert ok welcome-back" role="status">{tt('welcome.reactivated')}</div>}
      {m.open_check_in_id && (
        <div className="in-gym-bar" data-testid="in-gym">
          <span><strong>{tt('status.inGym')}</strong> {tt('profile.inGymSince', { time: fmtTime(m.open_check_in_at) })}</span>
          <CheckoutButton big onDone={reload} id={m.open_check_in_id} />
        </div>
      )}
      <div className="actions">
        <Link className="btn primary big" to={`/members/${id}/renew`}>{m.status === 'archived' ? tt('checkin.renewReactivate') : m.state === 'none' ? tt('profile.sellPlan') : tt('profile.renew')}</Link>
        <Link className="btn ghost big" to={`/members/${id}/pay`}>{tt('profile.recordPayment')}</Link>
        <a className="btn ghost big" href={`tel:${m.phone}`}>{tt('profile.call')}</a>
      </div>
      <div className="chips" role="group" aria-label={tt('profile.details')}>
        {(['payments', 'attendance', 'info'] as const).map((t) => (
          <button key={t} className={`fchip ${tab === t ? 'on' : ''}`} aria-pressed={tab === t} onClick={() => setTab(t)}>{tt(t === 'payments' ? 'profile.tabPayments' : t === 'attendance' ? 'profile.tabAttendance' : 'profile.tabInfo')}</button>
        ))}
      </div>
      {tab === 'payments' && (
        <div className="list">
          {data.payments.length === 0 && <p className="muted pad">{tt('profile.noPayments')}</p>}
          {data.payments.map((p: any) => (
            <Link key={p.id} to={`/receipt/${p.id}`} className="row">
              <span className="row-main">
                <strong className={p.voided_at ? 'void' : ''}>{mwk(p.amount_mwk)}</strong>
                <small>{p.receipt_no} · {methodLabel(p.method)} · {fmtDateTime(p.paid_at)}{p.voided_at ? ` · ${tt('status.voided')}` : ''}</small>
              </span>
            </Link>
          ))}
          <h3 className="section">{tt('profile.plansSold')}</h3>
          {data.subscriptions.map((s: any) => (
            <div key={s.id} className="row"><span className="row-main"><strong>{s.plan_name}</strong><small>{fmtDate(s.start_date)} → {fmtDate(s.end_date)}</small></span><span>{mwk(s.amount_due_mwk)}</span></div>
          ))}
        </div>
      )}
      {tab === 'attendance' && <Attendance memberId={id!} version={m.open_check_in_id ?? 'none'} />}
      {tab === 'info' && (
        <dl className="card info">
          <dt>{tt('profile.joined')}</dt><dd>{fmtDate(m.joined_on)}</dd>
          <dt>{tt('common.gender')}</dt><dd>{m.gender === 'male' ? tt('common.male') : m.gender === 'female' ? tt('common.female') : '—'}</dd>
        </dl>
      )}
    </>
  );
}

function Attendance({ memberId, version }: { memberId: string; version: string }) {
  const { t: tt } = useT();
  const [rows, setRows] = useState<any[]>([]);
  const [meta, setMeta] = useState<{ total: number; this_month: number; today: string; next: string | null } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load(before?: string) {
    setBusy(true); setErr('');
    try {
      const r = await api(`/members/${memberId}/checkins?limit=30${before ? `&before=${encodeURIComponent(before)}` : ''}`);
      setRows((prev) => (before ? [...prev, ...r.check_ins] : r.check_ins));
      setMeta({ total: r.total, this_month: r.this_month, today: r.today, next: r.next_before });
    } catch (e: any) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [memberId, version]);

  const days: { day: string; items: any[] }[] = [];
  for (const c of rows) {
    const last = days[days.length - 1];
    if (last && last.day === c.day) last.items.push(c); else days.push({ day: c.day, items: [c] });
  }
  return (
    <>
      <ErrorBox msg={err} />
      {meta && (
        <div className="grid2" data-testid="visit-stats">
          <div className="stat"><span>{tt('profile.totalVisits')}</span><strong>{meta.total}</strong></div>
          <div className="stat"><span>{tt('common.thisMonth')}</span><strong>{meta.this_month}</strong></div>
        </div>
      )}
      {meta && rows.length === 0 && <p className="muted pad">{tt('profile.noVisits')}</p>}
      {days.map((g) => (
        <div key={g.day} className="list day-group">
          <h3 className="day-head">{fmtDay(g.day)}{meta && g.day === meta.today ? tt('profile.todaySuffix') : ''}</h3>
          {g.items.map((c) => (
            <div key={c.id} className="row visit">
              <span className="row-main">
                <strong>{tt('profile.visitLine', { inTime: fmtTime(c.checked_in_at), outPart: c.checked_out_at ? tt('profile.outAt', { time: fmtTime(c.checked_out_at) }) : g.day === meta?.today ? tt('status.inGym') : tt('status.noCheckout') })}</strong>
                {!c.allowed && <small>{tt('profile.planWasExpired')}</small>}
              </span>
              {c.checked_out_at && <span className="duration">{fmtDuration(c.checked_in_at, c.checked_out_at)}</span>}
            </div>
          ))}
        </div>
      ))}
      {meta?.next && <button className="btn ghost big" disabled={busy} onClick={() => load(meta.next!)}>{busy ? tt('common.loading') : tt('profile.loadMore')}</button>}
    </>
  );
}
