import { FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { fmtDate, METHODS, methodLabel, mwk } from '../format';
import { errMsg, tr, useT } from '../i18n';
import { phoneInputProps } from '../phone';
import { ErrorBox, Header, LoadState, useClientId, useLoad } from '../ui';

export function MemberFields({ v, set }: { v: any; set: (v: any) => void }) {
  const { t: tt } = useT();
  const f = (k: string) => ({ value: v[k] ?? '', onChange: (e: any) => set({ ...v, [k]: e.target.value }) });
  return (
    <>
      <label>{tt('common.fullName')}<input {...f('full_name')} required minLength={2} autoComplete="off" /></label>
      <label>{tt('common.phone')} <span className="req" aria-hidden="true">*</span><input {...f('phone')} {...phoneInputProps(tt('err.malawiPhone'))} /><small className="muted">{tt('err.malawiPhone')}</small></label>
      <label>{tt('common.gender')}
        <select {...f('gender')}><option value="">—</option><option value="male">{tt('common.male')}</option><option value="female">{tt('common.female')}</option></select>
      </label>
    </>
  );
}

export function EditMember() {
  const { t: tt } = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const q = useLoad(() => api(`/members/${id}`), [id]);
  const [v, setV] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const cur = v ?? q.data?.member;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const { full_name, phone, gender, status } = cur;
      await api(`/members/${id}`, { method: 'PATCH', body: { full_name, phone, gender: gender || undefined, status } });
      nav(`/members/${id}`, { replace: true });
    } catch (x: any) { setErr(errMsg(x)); setBusy(false); }
  }
  return (
    <>
      <Header title={tt('forms.editMember')} back />
      <LoadState q={q}>
      {cur && (
        <form className="card form" onSubmit={submit}>
          <MemberFields v={cur} set={setV} />
          <label>{tt('common.status')}
            <select value={cur.status} onChange={(e) => setV({ ...cur, status: e.target.value })}>
              <option value="active">{tt('status.active')}</option><option value="frozen">{tt('status.frozen')}</option><option value="archived">{tt('forms.archivedHide')}</option>
            </select>
          </label>
          <ErrorBox msg={err} />
          <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('common.save')}</button>
        </form>
      )}
      </LoadState>
    </>
  );
}

export function PaymentFields({ v, set, amountLabel }: { v: any; set: (v: any) => void; amountLabel?: string }) {
  const { t: tt } = useT();
  return (
    <>
      <label>{amountLabel ?? tt('forms.amountPaid')}
        <input type="number" inputMode="numeric" min={0} max={100000000} value={v.amount} onChange={(e) => set({ ...v, amount: e.target.value })} />
      </label>
      <label>{tt('common.method')}
        <select value={v.method} onChange={(e) => set({ ...v, method: e.target.value })}>
          {METHODS.map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}
        </select>
      </label>
      {v.method !== 'cash' && (
        <label>{tt('forms.reference')}<input value={v.reference} onChange={(e) => set({ ...v, reference: e.target.value })} /></label>
      )}
    </>
  );
}

export function SellForm({ memberId, suggestedStart, onDone }: { memberId: string; suggestedStart?: string; onDone: (r: any) => void }) {
  const { t: tt } = useT();
  const plans = useLoad(() => api('/plans'), []);
  const [planId, setPlanId] = useState('');
  const [start, setStart] = useState(suggestedStart ?? '');
  const [discount, setDiscount] = useState('0');
  const [pay, setPay] = useState<any>({ amount: '', method: 'cash', reference: '' });
  const [amountTouched, setAmountTouched] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [cid] = useClientId(); // one id per form, so a retry can never sell twice
  const plan = plans.data?.plans.find((p: any) => p.id === planId);
  const due = plan ? Math.max(0, plan.price_mwk - (Number(discount) || 0)) : 0;
  const amount = amountTouched ? pay.amount : String(due);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!plan) return setErr(tr('forms.pickPlan'));
    setBusy(true); setErr('');
    try {
      const amt = Number(amount) || 0;
      const r = await api(`/members/${memberId}/subscriptions`, {
        body: {
          client_id: cid, plan_id: planId, start_date: start || undefined, discount_mwk: Number(discount) || 0,
          payment: amt > 0 ? { amount_mwk: amt, method: pay.method, reference: pay.reference || undefined } : undefined,
        },
      });
      onDone(r);
    } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <form className="card form" onSubmit={submit}>
      <fieldset className="plans">
        <legend>{tt('common.plan')}</legend>
        {plans.data?.plans.map((p: any) => (
          <label key={p.id} className={`plan-opt ${planId === p.id ? 'on' : ''}`}>
            <input type="radio" name="plan" checked={planId === p.id} onChange={() => { setPlanId(p.id); setAmountTouched(false); }} />
            <span><strong>{p.name}</strong><small>{tt('common.days', { n: p.duration_days })}</small></span>
            <b>{mwk(p.price_mwk)}</b>
          </label>
        ))}
      </fieldset>
      <label>{tt('forms.startDate')}<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label>{tt('forms.discount')}<input type="number" inputMode="numeric" min={0} max={100000000} value={discount} onChange={(e) => { setDiscount(e.target.value); setAmountTouched(false); }} /></label>
      {plan && <div className="due">{tt('forms.toPay')} <strong>{mwk(due)}</strong></div>}
      <PaymentFields v={{ ...pay, amount }} set={(n) => { setPay(n); if (n.amount !== amount) setAmountTouched(true); }} />
      {Number(amount) < due && plan && <p className="muted">{tt('forms.balanceOwing', { amount: mwk(due - (Number(amount) || 0)) })}</p>}
      <ErrorBox msg={err} />
      <button className="btn primary big" disabled={busy || !plan}>{busy ? tt('common.saving') : tt('forms.saveGetReceipt')}</button>
    </form>
  );
}

export function Renew() {
  const { t: tt } = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const q = useLoad(() => api(`/members/${id}`), [id]);
  const data = q.data;
  return (
    <>
      <Header title={tt('forms.renewTitle')} back />
      <LoadState q={q}>
      {data && (
        <>
          <p className="muted pad">{data.member.full_name}{data.member.end_date ? ` · ${tt('forms.currentEnds', { date: fmtDate(data.member.end_date) })}` : ''}</p>
          <SellForm memberId={id!} suggestedStart={data.suggested_start_date}
            onDone={(r) => nav(r.payment ? `/receipt/${r.payment.id}` : `/members/${id}`, { replace: true, state: { reactivated: r.reactivated } })} />
        </>
      )}
      </LoadState>
    </>
  );
}

export function RecordPayment() {
  const { t: tt } = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const q = useLoad(() => api(`/members/${id}`), [id]);
  const data = q.data;
  const [pay, setPay] = useState<any>({ amount: '', method: 'cash', reference: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [cid] = useClientId();
  const bal = data?.member.balance_mwk ?? 0;
  const amount = pay.amount === '' && bal > 0 ? String(bal) : pay.amount;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await api(`/members/${id}/payments`, { body: { client_id: cid, amount_mwk: Number(amount), method: pay.method, reference: pay.reference || undefined } });
      nav(`/receipt/${r.payment.id}`, { replace: true });
    } catch (x: any) { setErr(errMsg(x)); setBusy(false); }
  }
  return (
    <>
      <Header title={tt('forms.recordTitle')} back />
      <LoadState q={q}>
      {data && (
        <form className="card form" onSubmit={submit}>
          <p><strong>{data.member.full_name}</strong><br /><span className="muted">{bal > 0 ? tt('profile.owes', { amount: mwk(bal) }) : tt('forms.noBalance')}</span></p>
          <PaymentFields v={{ ...pay, amount }} set={setPay} amountLabel={tt('forms.amount')} />
          <ErrorBox msg={err} />
          <button className="btn primary big" disabled={busy}>{busy ? tt('common.saving') : tt('forms.savePayment')}</button>
        </form>
      )}
      </LoadState>
    </>
  );
}
