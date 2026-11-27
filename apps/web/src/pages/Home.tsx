import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { mwk, fmtTime } from '../format';
import { useT } from '../i18n';
import { CheckoutButton, Header, LoadState, Money, useLoad } from '../ui';

export default function Home() {
  const { gymName, owner } = useAuth();
  const { t: tt } = useT();
  const d = useLoad(() => api('/dashboard'), []);
  const t = useLoad(() => api('/checkins/today'), []);
  const s = d.data;
  return (
    <>
      <Header title={gymName} logo />
      <p className="hello">{tt('home.hello', { name: owner?.full_name.split(' ')[0] ?? '' })}</p>
      {d.error && !d.data && <LoadState q={d} />}
      <h2 className="section">{tt('home.today')}</h2>
      <div className="grid2">
        <div className="stat"><span>{tt('home.checkins')}</span><strong data-testid="checkins-today">{s ? s.checkins_today : '–'}</strong></div>
        <div className="stat"><span>{tt('home.moneyReceived')}</span><strong data-testid="income-today">{s ? <Money n={s.income_today_mwk} /> : '–'}</strong></div>
      </div>
      <h2 className="section">{tt('home.thisMonth')}</h2>
      <div className="grid2">
        <div className="stat"><span>{tt('home.income')}</span><strong data-testid="income-month">{s ? <Money n={s.income_month_mwk} /> : '–'}</strong></div>
        <div className="stat"><span>{tt('home.newMembers')}</span><strong data-testid="new-members">{s ? s.new_members_month : '–'}</strong></div>
      </div>
      <h2 className="section">{tt('home.needsAttention')}</h2>
      <div className="grid2">
        <Link to="/members?filter=expiring" className="stat amber"><span>{tt('home.expiringSoon')}</span><strong data-testid="expiring">{s ? s.expiring_count : '–'}</strong></Link>
        <Link to="/missing-checkout" className="stat"><span>{tt('home.didntCheckOut')}</span><strong data-testid="missing-checkout">{s ? s.missing_checkout_count : '–'}</strong><small>{tt('home.last7')}</small></Link>
        <Link to="/members?filter=owing" className="stat red"><span>{tt('home.owingMoney')}</span><strong data-testid="owing">{s ? s.owing_count : '–'}</strong>{s && s.owing_total_mwk > 0 && <small>{mwk(s.owing_total_mwk)}</small>}</Link>
      </div>
      <h2 className="section">{tt('home.checkedInToday')}</h2>
      <LoadState q={t} empty={t.data?.check_ins.length === 0} emptyText={tt('home.noCheckinsToday')}>
      <div className="list">
        {t.data?.check_ins.map((c: any) => (
          <div key={c.id} className="row-split">
            <Link to={`/members/${c.member_id}`} className="row">
              <span className={`dot ${c.allowed ? 'green' : 'red'}`} aria-hidden />
              <span className="row-main">
                <strong>{c.full_name}</strong>
                <small>{c.member_code}{c.allowed ? '' : tt('home.planExpiredSuffix')}</small>
                <small className="times">{tt('home.in', { time: fmtTime(c.checked_in_at) })} · {c.checked_out_at ? tt('home.out', { time: fmtTime(c.checked_out_at) }) : <b className="ingym">{tt('status.inGym')}</b>}</small>
              </span>
            </Link>
            {!c.checked_out_at && <CheckoutButton id={c.id} onDone={() => { t.reload(); d.reload(); }} />}
          </div>
        ))}
      </div>
      </LoadState>
    </>
  );
}
