import { phoneInputProps } from '../phone';
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { mwk } from '../format';
import { LangToggle, errMsg, useT } from '../i18n';
import { ErrorBox, Header, LoadState, useLoad } from '../ui';

export default function More() {
  const { logout, owner, isOwner } = useAuth();
  const { t: tt } = useT();
  return (
    <>
      <Header title={tt('more.title')} />
      <p className="muted pad">
        {tt('more.signedInAs', { name: owner?.full_name ?? '' })}
        <span className="role-tag">{owner ? tt(`role.${owner.role}`) : ''}</span>
      </p>
      <div className="list">
        <Link to="/more/account" className="row"><span className="row-main"><strong>{tt('more.myAccount')}</strong></span>›</Link>
        <Link to="/more/plans" className="row"><span className="row-main"><strong>{tt('more.plans')}</strong></span>›</Link>
        {isOwner && <Link to="/more/management" className="row"><span className="row-main"><strong>{tt('more.management')}</strong></span>›</Link>}
        <Link to="/more/settings" className="row"><span className="row-main"><strong>{tt('more.settings')}</strong></span>›</Link>
      </div>
      <button className="btn danger-outline big" onClick={logout}>{tt('more.logout')}</button>
    </>
  );
}

export function MyAccount() {
  const { owner, setOwner, logout } = useAuth();
  const { t: tt } = useT();
  const [v, setV] = useState({ full_name: owner?.full_name ?? '', phone: owner?.phone ?? '', email: owner?.email ?? '' });
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [pwOk, setPwOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [outBusy, setOutBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr(''); setOk('');
    try {
      const r = await api('/account', { method: 'PATCH', body: v });
      setOwner(r.owner);
      setV({ full_name: r.owner.full_name, phone: r.owner.phone, email: r.owner.email ?? '' });
      setOk(tt('account.saved'));
    } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (pwBusy) return;
    setPwErr(''); setPwOk('');
    if (pw.new_password !== pw.confirm_password) return setPwErr(tt('account.mismatch'));
    setPwBusy(true);
    try {
      await api('/account/password', { body: pw });
      setPw({ current_password: '', new_password: '', confirm_password: '' });
      setPwOk(tt('account.passwordChanged'));
    } catch (x: any) { setPwErr(errMsg(x)); } finally { setPwBusy(false); }
  }
  async function logoutAll() {
    if (outBusy) return;
    setOutBusy(true);
    try { await api('/account/logout-all', { method: 'POST' }); } finally { await logout(); }
  }
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: any) => setV({ ...v, [k]: e.target.value }) });
  const g = (k: keyof typeof pw) => ({ value: pw[k], onChange: (e: any) => setPw({ ...pw, [k]: e.target.value }) });
  return (
    <>
      <Header title={tt('account.title')} back="/more" />
      <p className="muted pad">{tt('account.role')}: <strong>{owner ? tt(`role.${owner.role}`) : ''}</strong></p>
      <form className="card form" onSubmit={save}>
        <h2 className="section">{tt('account.details')}</h2>
        <label>{tt('common.fullName')}<input {...f('full_name')} required minLength={2} autoComplete="name" /></label>
        <label>{tt('common.phone')} <span className="req" aria-hidden="true">*</span><input {...f('phone')} {...phoneInputProps(tt('err.malawiPhone'))} autoComplete="tel" /><small className="muted">{tt('err.malawiPhone')}</small></label>
        <label>{tt('mgmt.email')}<input {...f('email')} type="email" autoComplete="email" autoCapitalize="none" /></label>
        <ErrorBox msg={err} />
        {ok && <div className="alert ok" role="status">{ok}</div>}
        <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('account.save')}</button>
      </form>
      <form className="card form" onSubmit={changePassword}>
        <h2 className="section">{tt('account.changePassword')}</h2>
        <label>{tt('account.currentPassword')}<input {...g('current_password')} type="password" required autoComplete="current-password" /></label>
        <label>{tt('account.newPassword')}<input {...g('new_password')} type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>{tt('account.confirmPassword')}<input {...g('confirm_password')} type="password" required minLength={8} autoComplete="new-password" /></label>
        <ErrorBox msg={pwErr} />
        {pwOk && <div className="alert ok" role="status">{pwOk}</div>}
        <button className="btn primary big" disabled={pwBusy}>{pwBusy ? tt('common.saving') : tt('account.changePassword')}</button>
      </form>
      <p className="muted pad">{tt('account.logoutAllHelp')}</p>
      <button type="button" className="btn danger-outline big" disabled={outBusy} onClick={logoutAll}>{tt('account.logoutAll')}</button>
    </>
  );
}

export function Settings() {
  const { gymName, expiringDays, owner } = useAuth();
  const { t: tt } = useT();
  return (
    <>
      <Header title={tt('settings.title')} back="/more" />
      <dl className="card info">
        <dt>{tt('settings.gymName')}</dt><dd>{gymName}</dd>
        <dt>{tt('settings.expiringMeans')}</dt><dd>{tt('settings.daysOrFewer', { n: expiringDays })}</dd>
        <dt>{tt('settings.currency')}</dt><dd>{tt('settings.currencyValue')}</dd>
        <dt>{tt('settings.signedIn')}</dt><dd>{owner?.full_name}</dd>
        <dt>{tt('settings.language')}</dt><dd><LangToggle className="in-settings" /></dd>
      </dl>
      <p className="muted pad">{tt('settings.later')}</p>
    </>
  );
}

export function Plans() {
  const { t: tt } = useT();
  const { isOwner } = useAuth();
  const q = useLoad(() => api('/plans?all=1'), []);
  const [edit, setEdit] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const body = { name: edit.name, duration_days: Number(edit.duration_days), price_mwk: Number(edit.price_mwk) };
      if (edit.id) await api(`/plans/${edit.id}`, { method: 'PATCH', body });
      else await api('/plans', { body });
      setEdit(null); q.reload();
    } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  async function toggle(p: any) {
    if (busy) return;
    setBusy(true); setErr('');
    try { await api(`/plans/${p.id}`, { method: 'PATCH', body: { is_active: !p.is_active } }); q.reload(); }
    catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <>
      <Header title={tt('plans.title')} back="/more" action={isOwner ? <button className="btn primary small" onClick={() => setEdit({ name: '', duration_days: 30, price_mwk: 0 })}>{tt('plans.new')}</button> : undefined} />
      <p className="muted pad">{isOwner ? tt('plans.note') : tt('plans.readOnly')}</p>
      {!edit && <ErrorBox msg={err} />}
      {isOwner && edit && (
        <form className="card form" onSubmit={save}>
          <label>{tt('common.name')}<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></label>
          <label>{tt('plans.duration')}<input type="number" inputMode="numeric" min={1} value={edit.duration_days} onChange={(e) => setEdit({ ...edit, duration_days: e.target.value })} required /></label>
          <label>{tt('plans.price')}<input type="number" inputMode="numeric" min={0} max={100000000} value={edit.price_mwk} onChange={(e) => setEdit({ ...edit, price_mwk: e.target.value })} required /></label>
          <ErrorBox msg={err} />
          <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('plans.save')}</button>
          <button type="button" className="btn ghost big" onClick={() => setEdit(null)}>{tt('common.cancel')}</button>
        </form>
      )}
      <LoadState q={q}>
        <div className="list">
          {q.data?.plans.map((p: any) => (
            <div key={p.id} className="row">
              <span className="row-main"><strong>{p.name}{p.is_active ? '' : tt('common.offSuffix')}</strong><small>{tt('common.days', { n: p.duration_days })} · {mwk(p.price_mwk)}</small></span>
              {isOwner && <button className="btn ghost small" disabled={busy} onClick={() => setEdit(p)}>{tt('common.edit')}</button>}
              {isOwner && <button className="btn ghost small" disabled={busy} onClick={() => toggle(p)}>{p.is_active ? tt('common.disable') : tt('common.enable')}</button>}
            </div>
          ))}
        </div>
      </LoadState>
    </>
  );
}

export function Management() {
  const { t: tt } = useT();
  const { owner } = useAuth();
  const q = useLoad(() => api('/owners'), []);
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState('');
  const [v, setV] = useState({ full_name: '', phone: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const hasManager = !!q.data?.owners.some((o: any) => o.role === 'manager');
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      await api('/owners', { body: { ...v, email: v.email || undefined } });
      setAdding(false); setV({ full_name: '', phone: '', email: '', password: '' }); q.reload();
    } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  async function toggle(o: any) {
    if (busy) return;
    setBusy(true); setErr(''); setOk('');
    try { await api(`/owners/${o.id}`, { method: 'PATCH', body: { is_active: !o.is_active } }); q.reload(); }
    catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  async function reset(e: FormEvent, o: any) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr(''); setOk('');
    try {
      await api(`/owners/${o.id}/password`, { body: { new_password: newPw } });
      setResetFor(null); setNewPw(''); setOk(tt('mgmt.passwordReset'));
    } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: any) => setV({ ...v, [k]: e.target.value }) });
  return (
    <>
      <Header title={tt('mgmt.title')} back="/more"
        action={q.data && !hasManager ? <button className="btn primary small" onClick={() => setAdding(true)}>{tt('members.add')}</button> : undefined} />
      <p className="muted pad">{tt('mgmt.intro')}</p>
      {!adding && <ErrorBox msg={err} />}
      {ok && <div className="alert ok welcome-back" role="status">{ok}</div>}
      {adding && (
        <form className="card form" onSubmit={save}>
          <label>{tt('common.fullName')}<input {...f('full_name')} required minLength={2} /></label>
          <label>{tt('common.phone')} <span className="req" aria-hidden="true">*</span><input {...f('phone')} {...phoneInputProps(tt('err.malawiPhone'))} /><small className="muted">{tt('err.malawiPhone')}</small></label>
          <label>{tt('mgmt.email')}<input {...f('email')} type="email" autoCapitalize="none" /></label>
          <label>{tt('mgmt.password')}<input {...f('password')} type="password" minLength={8} required autoComplete="new-password" /></label>
          <ErrorBox msg={err} />
          <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('mgmt.addAccount')}</button>
          <button type="button" className="btn ghost big" onClick={() => setAdding(false)}>{tt('common.cancel')}</button>
        </form>
      )}
      <LoadState q={q}>
        <h2 className="section">{tt('mgmt.accounts')}</h2>
        <div className="list">
          {q.data?.owners.map((o: any) => (
            <div key={o.id}>
              <div className="row stack">
                <span className="row-main">
                  <strong>{o.full_name}{o.id === owner?.id ? ` ${tt('common.you')}` : ''}<span className="role-tag">{tt(o.role === "owner" ? "role.owner" : "role.manager")}</span></strong>
                  <small>{o.phone}{o.is_active ? '' : tt('common.disabledSuffix')}</small>
                  {o.role === 'owner' && <small>{tt('mgmt.ownerNote')}</small>}
                </span>
                {o.role === 'manager' && (
                  <div className="row-actions">
                    <button className="btn ghost small" disabled={busy} onClick={() => { setResetFor(resetFor === o.id ? null : o.id); setNewPw(''); setErr(''); }}>{tt('mgmt.resetPassword')}</button>
                    <button className="btn ghost small" disabled={busy} onClick={() => toggle(o)}>{o.is_active ? tt('common.disable') : tt('common.enable')}</button>
                  </div>
                )}
              </div>
              {resetFor === o.id && (
                <form className="card form" onSubmit={(e) => reset(e, o)}>
                  <label>{tt('mgmt.newPassword')}<input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} minLength={8} required autoComplete="new-password" autoFocus /></label>
                  <ErrorBox msg={err} />
                  <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('mgmt.setPassword')}</button>
                </form>
              )}
            </div>
          ))}
        </div>
        {!hasManager && !adding && <p className="muted pad">{tt('mgmt.noManager')}</p>}
      </LoadState>
    </>
  );
}
