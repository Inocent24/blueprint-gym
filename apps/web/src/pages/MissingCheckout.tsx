import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { fmtDay, fmtTime } from '../format';
import { errMsg, useT } from '../i18n';
import { ErrorBox, Header, LoadState, useLoad } from '../ui';

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));

function SetTime({ c, onDone }: { c: any; onDone: () => void }) {
  const { t: tt } = useT();
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState('');
  const [hh, mm] = time ? time.split(':') : ['', ''];
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setErr('');
    try { await api(`/checkins/${c.id}/set-checkout`, { body: { time } }); onDone(); }
    catch (e: any) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  if (!open) return <button className="btn warn checkout" onClick={() => setOpen(true)}>{tt('missing.setTime')}</button>;
  return (
    <div className="set-time">
      <fieldset className="time-field">
        <legend>{tt('missing.leftAt', { time: fmtTime(c.checked_in_at) })}</legend>
        <div className="time-24">
          <select aria-label={tt('missing.hour')} value={hh} onChange={(e) => setTime(`${e.target.value}:${mm || '00'}`)}>
            <option value="">{tt('missing.hh')}</option>
            {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
          <b aria-hidden>:</b>
          <select aria-label={tt('missing.minute')} value={mm} onChange={(e) => setTime(`${hh || '00'}:${e.target.value}`)}>
            <option value="">{tt('missing.mm')}</option>
            {MINUTES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </fieldset>
      <ErrorBox msg={err} />
      <div className="set-time-actions">
        <button className="btn primary checkout" disabled={busy || !hh || !mm} onClick={save}>{busy ? tt('common.saving') : tt('common.save')}</button>
        <button className="btn ghost checkout" onClick={() => setOpen(false)}>{tt('common.cancel')}</button>
      </div>
    </div>
  );
}

export default function MissingCheckout() {
  const { t: tt } = useT();
  const [days, setDays] = useState(7);
  const q = useLoad(() => api(`/checkins/missing-checkout?days=${days}`), [days]);
  const { data, reload } = q;
  const groups: { day: string; items: any[] }[] = [];
  for (const c of data?.check_ins ?? []) {
    const last = groups[groups.length - 1];
    if (last && last.day === c.day) last.items.push(c); else groups.push({ day: c.day, items: [c] });
  }
  return (
    <>
      <Header title={tt('missing.title')} back="/" />
      <div className="chips" role="group" aria-label={tt('payments.period')}>
        {[7, 30].map((n) => (
          <button key={n} className={`fchip ${days === n ? 'on' : ''}`} aria-pressed={days === n} onClick={() => setDays(n)}>{tt('missing.lastDays', { n })}</button>
        ))}
      </div>
      <LoadState q={q} empty={groups.length === 0} emptyText={tt('missing.allDone')}>
      {groups.map((g) => (
        <div key={g.day} className="list day-group">
          <h3 className="day-head">{fmtDay(g.day)}</h3>
          {g.items.map((c) => (
            <div key={c.id} className="missing-row">
              <Link to={`/members/${c.member_id}`} className="row">
                <span className="row-main"><strong>{c.full_name}</strong><small>{tt('missing.inLine', { code: c.member_code, time: fmtTime(c.checked_in_at) })}</small></span>
              </Link>
              <div className="missing-action"><SetTime c={c} onDone={reload} /></div>
            </div>
          ))}
        </div>
      ))}
      </LoadState>
    </>
  );
}
