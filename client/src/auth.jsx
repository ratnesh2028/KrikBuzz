import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import {
  api, clearAuth, readAuth, saveAuth,
} from './api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => readAuth());

  useEffect(() => {
    const onChange = (event) => setAuth(event.detail ?? readAuth());
    const onStorage = () => setAuth(readAuth());
    window.addEventListener('krikbuzz-auth', onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('krikbuzz-auth', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await api('/api/auth/login', {
      method: 'POST', body: { email, password }, withAuth: false,
    });
    saveAuth(data);
    setAuth(data);
    return data.user;
  }, []);

  const signup = useCallback(async ({ name, email, password }) => {
    const data = await api('/api/auth/signup', {
      method: 'POST', body: { name, email, password }, withAuth: false,
    });
    saveAuth(data);
    setAuth(data);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    setAuth(null);
  }, []);

  const value = useMemo(() => ({
    auth, user: auth?.user ?? null, token: auth?.token ?? null, login, signup, logout,
  }), [auth, login, signup, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
