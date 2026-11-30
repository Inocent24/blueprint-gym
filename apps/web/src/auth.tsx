import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api, ApiError, setUnauthorizedHandler } from './api';

export type Owner = { id: string; full_name: string; phone: string; email: string | null; role: 'owner' | 'manager' };
type Ctx = {
  owner: Owner | null; loading: boolean; waking: boolean; offline: boolean; gymName: string; expiringDays: number; isOwner: boolean;
  login: (identifier: string, password: string) => Promise<void>; logout: () => Promise<void>;
  setOwner: (o: Owner | null) => void; retry: () => void;
};
const WAKE_WINDOW_MS = 180_000;
const WAKE_RETRY_MS = 3_000;
const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [gymName, setGymName] = useState('The Blueprint Gym');
  const [expiringDays, setExpiringDays] = useState(5);
  const [waking, setWaking] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setUnauthorizedHandler(() => setOwner(null));
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    setLoading(true);
    setWaking(false);
    // a sleeping Render server answers 502/503/504 (or nothing) for up to a minute or more, so keep trying for a while
    const attempt = () => {
      api('/auth/me')
        .then((r) => { if (!live) return; setOwner(r.owner); setGymName(r.gym_name); setExpiringDays(r.expiring_days); setOffline(false); setLoading(false); })
        .catch((e) => {
          if (!live) return;
          // only a real 401 means "logged out"; a dead network or a 500 must not look like a logout
          if (e instanceof ApiError && e.status === 401) { setOwner(null); setOffline(false); setLoading(false); return; }
          const transient = !(e instanceof ApiError) || [502, 503, 504].includes(e.status);
          if (transient && Date.now() - started < WAKE_WINDOW_MS) {
            setWaking(true);
            timer = setTimeout(attempt, WAKE_RETRY_MS);
            return;
          }
          setOffline(true);
          setLoading(false);
        });
    };
    attempt();
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [tick]);

  const login = async (identifier: string, password: string) => {
    const r = await api('/auth/login', { body: { identifier, password } });
    setOwner(r.owner);
  };
  const logout = async () => { try { await api('/auth/logout', { method: 'POST' }); } finally { setOwner(null); } };
  const retry = useCallback(() => setTick((t) => t + 1), []);
  return (
    <AuthCtx.Provider value={{ owner, loading, waking, offline, gymName, expiringDays, isOwner: owner?.role === 'owner', login, logout, setOwner, retry }}>
      {children}
    </AuthCtx.Provider>
  );
}
