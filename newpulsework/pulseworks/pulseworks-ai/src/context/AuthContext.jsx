import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { authService } from '@/services/authService';

const AuthContext = createContext(null);
const load = () => {
  try {
    const stored = JSON.parse(localStorage.getItem('pw_session') || 'null');
    const valid = typeof stored?.token === 'string' && stored.token &&
      stored.user && ['user', 'employee', 'manager', 'admin'].includes(stored.user.role);
    if (!valid) {
      localStorage.removeItem('pw_session');
      return null;
    }
    return stored
  } catch {
    localStorage.removeItem('pw_session');
    return null;
  }
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(load);
  const [isLoading, setIsLoading] = useState(() => Boolean(load()?.token));

  const persist = useCallback((data) => {
    if (typeof data?.token !== 'string' || !data.token || !data?.user ||
        !['user', 'employee', 'manager', 'admin'].includes(data.user.role)) {
      throw new Error('The server returned an invalid authentication session.');
    }
    localStorage.setItem('pw_session', JSON.stringify(data));
    setSession(data);
    setIsLoading(false);
    return data;
  }, []);
  const login = useCallback(async (creds) => persist(await authService.login(creds)), [persist]);
  const register = useCallback(async (data) => authService.register(data), []);
  const updateUser = useCallback((user) => setSession((prev) => {
    if (!prev) return prev;
    const next = { ...prev, user: { ...prev.user, ...user, role: prev.user.role } };
    localStorage.setItem('pw_session', JSON.stringify(next));
    return next;
  }), []);
  const clearSession = useCallback(() => {
    localStorage.removeItem('pw_session');
    setSession(null);
    setIsLoading(false);
  }, []);
  const logout = useCallback(async () => {
    let logoutError;
    try {
      await authService.logout();
    } catch (error) {
      logoutError = error;
    } finally {
      clearSession();
    }
    if (logoutError) throw logoutError;
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    const handleUnauthorized = () => clearSession();
    window.addEventListener('pw:unauthorized', handleUnauthorized);

    const saved = load();
    if (!saved?.token) {
      setIsLoading(false);
      return () => window.removeEventListener('pw:unauthorized', handleUnauthorized);
    }

    authService.me()
      .then((user) => {
        if (!active) return;
        if (!user || !['user', 'employee', 'manager', 'admin'].includes(user.role)) {
          clearSession();
          return;
        }
        const next = { ...saved, user };
        localStorage.setItem('pw_session', JSON.stringify(next));
        setSession(next);
      })
      .catch((error) => {
        if (error.response?.status === 401) clearSession();
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      window.removeEventListener('pw:unauthorized', handleUnauthorized);
    };
  }, [clearSession]);

  return <AuthContext.Provider value={{ user: session?.user, isAuthenticated: Boolean(session?.token), isLoading, login, register, logout, updateUser }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
