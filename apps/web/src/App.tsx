import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { useT } from './i18n';
import Login from './pages/Login';
import Home from './pages/Home';
import CheckIn from './pages/CheckIn';
import Members from './pages/Members';
import AddMember from './pages/AddMember';
import MemberProfile from './pages/MemberProfile';
import { EditMember, Renew, RecordPayment } from './pages/MemberForms';
import MissingCheckout from './pages/MissingCheckout';
import Receipt from './pages/Receipt';
import Payments from './pages/Payments';
import { IconCheck, IconHome, IconMembers, IconMore, IconPayments } from './icons';
import More, { MyAccount, Plans, Management, Settings } from './pages/More';

const tabs = [
  { to: '/', label: 'tab.home' as const, icon: <IconHome />, end: true },
  { to: '/checkin', label: 'tab.checkin' as const, icon: <IconCheck /> },
  { to: '/members', label: 'tab.members' as const, icon: <IconMembers /> },
  { to: '/payments', label: 'tab.payments' as const, icon: <IconPayments /> },
  { to: '/more', label: 'tab.more' as const, icon: <IconMore /> },
];

export default function App() {
  const { owner, loading, waking, offline, retry, isOwner } = useAuth();
  const loc = useLocation();
  const { t } = useT();
  if (loading && waking) {
    return (
      <div className="splash">
        <div>
          <strong>{t('app.waking')}</strong>
          <div>{t('app.wakingHint')}</div>
        </div>
      </div>
    );
  }
  if (loading) return <div className="splash">{t('app.loading')}</div>;
  if (offline) {
    return (
      <div className="splash">
        <div className="load-state" role="alert">
          <strong>{t('app.offline')}</strong>
          <span>{t('app.offlineHint')}</span>
          <button type="button" className="btn primary" onClick={retry}>{t('common.retry')}</button>
        </div>
      </div>
    );
  }
  if (!owner) return <Login />;
  if (loc.pathname === '/login') return <Navigate to="/" replace />;
  return (
    <div className="shell">
      <main className="page">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/checkin" element={<CheckIn />} />
          <Route path="/members" element={<Members />} />
          <Route path="/members/new" element={<AddMember />} />
          <Route path="/members/:id" element={<MemberProfile />} />
          <Route path="/members/:id/edit" element={<EditMember />} />
          <Route path="/members/:id/renew" element={<Renew />} />
          <Route path="/members/:id/pay" element={<RecordPayment />} />
          <Route path="/missing-checkout" element={<MissingCheckout />} />
          <Route path="/receipt/:id" element={<Receipt />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/more" element={<More />} />
          <Route path="/more/plans" element={<Plans />} />
          <Route path="/more/account" element={<MyAccount />} />
          <Route path="/more/management" element={isOwner ? <Management /> : <Navigate to="/more" replace />} />
          <Route path="/more/owners" element={<Navigate to="/more/management" replace />} />
          <Route path="/more/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabbar" aria-label={t('app.mainNav')}>
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => (isActive ? 'tab active' : 'tab')}>
            <span className="tab-icon" aria-hidden>{tab.icon}</span>
            <span>{t(tab.label)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
