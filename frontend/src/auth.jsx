import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, session } from './api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    session.onExpired(() => setUser(null));
    refreshSession().then((r) => { if (r) setUser(r.user); }).finally(() => setReady(true));
  }, []);

  const accept = useCallback((r) => { session.set(r.access_token); setUser(r.user); return r.user; }, []);

  const value = useMemo(() => ({
    user,
    ready,
    login: async (identifier, password, remember) => accept(await api('/auth/login', { method: 'POST', body: { identifier, password, remember } })),
    register: async (body) => accept(await api('/auth/register', { method: 'POST', body })),
    finishSso: async () => { const r = await refreshSession(); if (r) setUser(r.user); return r?.user || null; },
    accept,
    reload: async () => setUser(await api('/auth/me')),
    logout: async () => {
      try { await api('/auth/logout', { method: 'POST' }); } catch { /* abaikan */ }
      session.clear();
      setUser(null);
    },
    can: (perm) => Boolean(user && (user.role === 'owner' || user.permissions?.includes(perm))),
  }), [user, ready, accept]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export function homeFor(user) {
  if (!user) return '/masuk';
  if (user.role === 'owner') return '/kelola';
  if (user.role === 'admin') return '/kelola/produksi';
  return '/akun';
}
