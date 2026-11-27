import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api, ApiError, setUnauthorizedHandler } from './api';

export type Owner = { id: string; full_name: string; phone: string; email: string | null; role: 'owner' | 'manager' };
type Ctx = {
  owner: Owner | null; loading: boolean; offline: boolean; gymName: string; expiringDays: number; isOwner: boolean;
  login: (identifier: string, password: string) => Promise<void>; logout: () => Promise<void>;
  setOwner: (o: Owner | null) => void; retry: () => void;
};
const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [gymName, setGymName] = useState('The Blueprint Gym');
  const [expiringDays, setExpiringDays] = useState(5);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setUnauthorizedHandler(() => setOwner(null));
    let live = true;
    setLoading(true);
    api('/auth/me')
      .then((r) => { if (!live) return; setOwner(r.owner); setGymName(r.gym_name); setExpiringDays(r.expiring_days); setOffline(false); })
      .catch((e) => {
        if (!live) return;
        // only a real 401 means "logged out"; a dead network or a 500 must not look like a logout
        if (e instanceof ApiError && e.status === 401) { setOwner(null); setOffline(false); } else setOffline(true);
      })
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [tick]);

  const login = async (identifier: string, password: string) => {
    const r = await api('/auth/login', { body: { identifier, password } });
    setOwner(r.owner);
  };
  const logout = async () => { try { await api('/auth/logout', { method: 'POST' }); } finally { setOwner(null); } };
  const retry = useCallback(() => setTick((t) => t + 1), []);
  return (
    <AuthCtx.Provider value={{ owner, loading, offline, gymName, expiringDays, isOwner: owner?.role === 'owner', login, logout, setOwner, retry }}>
      {children}
    </AuthCtx.Provider>
  );
}
