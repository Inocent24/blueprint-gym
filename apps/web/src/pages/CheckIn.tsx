import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { fmtDate, fmtTime, mwk, stateLabel, statusText } from '../format';
import { errMsg, useT } from '../i18n';
import { CheckoutButton, ErrorBox, Header, LoadState, MemberRow, useClientId, useLoad } from '../ui';

export default function CheckIn() {
  const { t: tt } = useT();
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [sel, setSel] = useState<any>(null);
  const [done, setDone] = useState<any>(null);
  const [dupAt, setDupAt] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [cid, renewCid] = useClientId(); // same id for retries of one check-in, new one for the next visit
  useEffect(() => { const t = setTimeout(() => setDq(q), 200); return () => clearTimeout(t); }, [q]);
  const res = useLoad(() => (dq.trim() ? api(`/members?q=${encodeURIComponent(dq)}&include_archived=1&limit=30`) : Promise.resolve({ members: [] })), [dq]);

  function reset() { renewCid(); setSel(null); setDone(null); setDupAt(null); setErr(''); setQ(''); setDq(''); }

  async function checkIn(override = false) {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await api('/checkins', { body: { client_id: cid, member_id: sel.id, override } });
      setDone(r); setDupAt(null);
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 409 && e.body?.duplicate) setDupAt(e.body.last_check_in_at);
      else if (e instanceof ApiError && e.status === 409 && e.body?.archived) setSel(e.body.member);
      else setErr(errMsg(e));
    } finally { setBusy(false); }
  }

  if (done) {
    const m = done.member;
    return (
      <>
        <Header title={tt('checkin.title')} />
        <div className={`result ${m.color}`} data-testid="checkin-done" role="status">
          <div className="big-icon">{done.check_in.allowed ? '✓' : '!'}</div>
          <h2>{tt('checkin.checkedIn', { name: m.full_name })}</h2>
          <p className="when">{tt('checkin.checkedInAt', { time: fmtTime(done.check_in.checked_in_at) })}</p>
          <p>{done.check_in.allowed ? statusText(m) : tt('checkin.notAllowed')}</p>
        </div>
        <CheckoutButton big id={done.check_in.id} onDone={reset} />
        <button className="btn primary big" onClick={reset}>{tt('checkin.next')}</button>
      </>
    );
  }

  if (sel) {
    const m = sel;
    const archived = m.status === 'archived';
    const frozen = m.status === 'frozen';
    return (
      <>
        <Header title={tt('checkin.title')} back={undefined} action={<button className="btn ghost small" onClick={reset}>{tt('common.cancel')}</button>} />
        <div className={`result ${m.color}`} data-testid="status-card">
          <h2>{m.full_name}</h2>
          <p className="code">{m.member_code} · {m.phone}</p>
          <p className="state">{stateLabel(m, 'checkin.noPlanYet')}</p>
          {archived ? <p>{tt('checkin.archivedNote')}</p>
            : frozen ? <p>{tt('checkin.frozenNote')}</p>
            : m.state === 'upcoming' ? <p>{m.plan_name} · {statusText(m)}<br />{tt('checkin.upcomingNote')}</p>
            : <p>{m.plan_name ? tt('checkin.planEnds', { plan: m.plan_name, date: fmtDate(m.end_date), status: statusText(m) }) : tt('checkin.sellToStart')}</p>}
          {m.owing && <p><strong>{tt('checkin.owes', { amount: mwk(m.balance_mwk) })}</strong></p>}
        </div>
        <ErrorBox msg={err} />
        {m.open_check_in_id && (
          <>
            <div className="alert warn" role="status" data-testid="in-gym">{tt('checkin.inSince', { time: fmtTime(m.open_check_in_at) })}</div>
            <CheckoutButton big id={m.open_check_in_id} onDone={reset} />
          </>
        )}
        {dupAt && (
          <div className="alert warn" role="alert">
            {tt('checkin.alreadyToday', { time: fmtTime(dupAt) })}
            <button className="btn warn big" disabled={busy} onClick={() => checkIn(true)}>{tt('checkin.again')}</button>
          </div>
        )}
        {!archived && !dupAt && !m.open_check_in_id && (
          <button className="btn primary big" disabled={busy} onClick={() => checkIn(false)}>
            {m.allowed ? tt('checkin.button') : frozen ? tt('checkin.letInFrozen') : m.state === 'upcoming' ? tt('checkin.letInUpcoming') : tt('checkin.letIn')}
          </button>
        )}
        {archived && <Link className="btn danger big" to={`/members/${m.id}/renew`}>{tt('checkin.renewReactivate')}</Link>}
        {!archived && !m.allowed && <Link className="btn danger big" to={`/members/${m.id}/renew`}>{tt('checkin.renewNow')}</Link>}
        <Link className="btn ghost big" to={`/members/${m.id}`}>{tt('checkin.openProfile')}</Link>
      </>
    );
  }

  return (
    <>
      <Header title={tt('checkin.title')} />
      <input className="search big" type="search" autoFocus aria-label={tt('checkin.search')} enterKeyHint="search" autoComplete="off" placeholder={tt('checkin.placeholder')} value={q} onChange={(e) => setQ(e.target.value)} />
      {dq.trim() ? (
        <LoadState q={res} inline empty={res.data?.members.length === 0} emptyText={tt('checkin.noMatch')}>
          <div className="list">
            {res.data?.members.map((m: any) => <MemberRow key={m.id} m={m} onPick={() => { renewCid(); setSel(m); }} />)}
          </div>
        </LoadState>
      ) : <p className="muted pad">{tt('checkin.hint')}</p>}
      {dq.trim() && !res.loading && res.data?.members.length === 0 && <p className="muted pad"><Link to="/members/new">{tt('checkin.addMember')}</Link></p>}
    </>
  );
}
