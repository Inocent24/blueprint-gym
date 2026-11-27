import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { errMsg, useT } from '../i18n';
import { ErrorBox, Header } from '../ui';
import { MemberFields, SellForm } from './MemberForms';

export default function AddMember() {
  const nav = useNavigate();
  const { t: tt } = useT();
  const [v, setV] = useState<any>({ full_name: '', phone: '' });
  const [member, setMember] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const body: any = {};
      for (const [k, val] of Object.entries(v)) if (val !== '' && val != null) body[k] = val;
      const r = await api('/members', { body });
      setMember(r.member);
    } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }

  if (member) {
    return (
      <>
        <Header title={tt('add.choosePlan')} />
        <p className="muted pad">{tt('add.step2', { name: member.full_name, code: member.member_code })}</p>
        <SellForm memberId={member.id}
          onDone={(r) => nav(r.payment ? `/receipt/${r.payment.id}` : `/members/${member.id}`, { replace: true, state: { reactivated: r.reactivated } })} />
        <button className="btn ghost big" onClick={() => nav(`/members/${member.id}`, { replace: true })}>{tt('add.skip')}</button>
      </>
    );
  }
  return (
    <>
      <Header title={tt('add.title')} back="/members" />
      <p className="muted pad">{tt('add.step1')}</p>
      <form className="card form" onSubmit={save}>
        <MemberFields v={v} set={setV} />
        <ErrorBox msg={err} />
        <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('add.saveContinue')}</button>
      </form>
    </>
  );
}
