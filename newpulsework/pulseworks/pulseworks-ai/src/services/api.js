import axios from 'axios';
import { useSyncExternalStore } from 'react';

export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'https://pulsework-c6gg.onrender.com/api');

const api = axios.create({
  baseURL: API_URL,
  timeout: 8000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

const readSession = () => {
  try {
    const session = JSON.parse(localStorage.getItem('pw_session') || 'null');
    if (typeof session?.token === 'string' && session.token) return session;
    localStorage.removeItem('pw_session');
    return null;
  } catch {
    localStorage.removeItem('pw_session');
    return null;
  }
};

api.interceptors.request.use((config) => {
  const session = readSession();
  if (session?.token) config.headers.Authorization = `Bearer ${session.token}`;
  return config;
});

api.interceptors.response.use((r) => r, (err) => {
  const isAuthCall = /\/auth\/(login|register)/.test(err.config?.url || '');
  if (err.response?.status === 401 && !isAuthCall && localStorage.getItem('pw_session')) {
    localStorage.removeItem('pw_session');
    window.dispatchEvent(new Event('pw:unauthorized'));
  }
  return Promise.reject(err);
});

export const getErrorMessage = (err) =>
  err?.response?.data?.errors ? Object.values(err.response.data.errors).join(', ')
  : err?.response?.data?.message || (err?.request ? 'Cannot reach the server' : err?.message) || 'Something went wrong';

// ---- Demo mode: when the backend/DB is unreachable the app falls back to a local mock store ----
let demo = false;
const listeners = new Set();
export const setDemoMode = (v) => { if (demo !== v) { demo = v; listeners.forEach((l) => l()); } };
export const useDemoMode = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), () => demo);

export async function withFallback(realCall, mockCall) {
  try {
    const result = await realCall();
    setDemoMode(false);
    return result;
  } catch (err) {
    const status = err?.response?.status;
    if (!err.response || status === 503) { // network error or DB down -> use mock
      setDemoMode(true);
      return mockCall();
    }
    throw err; // real API errors (400/401/404/409) go to the UI
  }
}
export default api;
