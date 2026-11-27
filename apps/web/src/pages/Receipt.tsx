import { FormEvent, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { fmtDate, fmtDateTime, methodLabel, mwk } from '../format';
import { errMsg, useT } from '../i18n';
import { ErrorBox, Header, LoadState, useLoad } from '../ui';

export default function Receipt() {
  const { id } = useParams();
  const { t: tt } = useT();
  const { isOwner } = useAuth();
  const reactivated = !!(useLocation().state as any)?.reactivated;
  const q = useLoad(() => api(`/payments/${id}`), [id]);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function doVoid(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try { await api(`/payments/${id}/void`, { body: { reason } }); setVoiding(false); q.reload(); }
    catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  const r = q.data?.receipt;
  return (
    <>
      <Header title={tt('receipt.title')} back />
      <LoadState q={q}>
        {r && (
          <>
            {reactivated && <div className="alert ok welcome-back" role="status">{tt('welcome.reactivated')}</div>}
            <article className={`card receipt ${r.voided_at ? 'is-void' : ''}`} data-testid="receipt">
              <h2>{q.data.gym_name}</h2>
              {r.voided_at && <div className="void-banner">{tt('receipt.void', { reason: r.void_reason })}</div>}
              <p className="rno">{r.receipt_no}</p>
              <p className="amount">{mwk(r.amount_mwk)}</p>
              <dl className="info">
                <dt>{tt('common.member')}</dt><dd>{r.member_name} ({r.member_code})</dd>
                {r.plan_name && <><dt>{tt('common.plan')}</dt><dd>{r.plan_name} · {fmtDate(r.start_date)} → {fmtDate(r.end_date)}</dd></>}
                <dt>{tt('common.method')}</dt><dd>{methodLabel(r.method)}{r.reference ? ` · ${r.reference}` : ''}</dd>
                <dt>{tt('common.date')}</dt><dd>{fmtDateTime(r.paid_at)}</dd>
                <dt>{tt('receipt.recordedBy')}</dt><dd>{r.recorded_by_name ?? '—'}</dd>
              </dl>
            </article>
            <div className="actions">
              <button className="btn ghost big" onClick={() => window.print()}>{tt('receipt.print')}</button>
              <Link className="btn primary big" to={`/members/${r.member_id}`}>{tt('receipt.backToMember')}</Link>
            </div>
            {isOwner && !r.voided_at && !voiding && <button className="btn danger-outline big" onClick={() => setVoiding(true)}>{tt('receipt.voidThis')}</button>}
            {isOwner && voiding && (
              <form className="card form" onSubmit={doVoid}>
                <label>{tt('receipt.reason')}<input value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} autoFocus /></label>
                <ErrorBox msg={err} />
                <button className="btn danger big" disabled={busy}>{busy ? tt('common.saving') : tt('receipt.confirmVoid')}</button>
                <button type="button" className="btn ghost big" onClick={() => setVoiding(false)}>{tt('common.cancel')}</button>
              </form>
            )}
          </>
        )}
      </LoadState>
    </>
  );
}
