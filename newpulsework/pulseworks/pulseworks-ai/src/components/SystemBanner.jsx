import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, WifiOff } from 'lucide-react';
import api, { useDemoMode } from '@/services/api';
import { cn } from '@/lib/utils';

// Task 1 - dynamic System Banner: app name, environment, status, live date/time + conditional messages
const CONFIG = {
  operational: { icon: CheckCircle2, style: 'bg-emerald-50 text-emerald-800 border-emerald-200', message: 'All systems operational - backend and database are healthy.' },
  degraded: { icon: AlertTriangle, style: 'bg-amber-50 text-amber-800 border-amber-200', message: 'Degraded - API is online but MongoDB is not connected.' },
  offline: { icon: WifiOff, style: 'bg-red-50 text-red-800 border-red-200', message: 'Backend offline - running in demo mode with local mock data.' },
  checking: { icon: Activity, style: 'bg-slate-50 text-slate-700 border-slate-200', message: 'Checking system status...' },
};

export default function SystemBanner({ appName = 'PulseWorks-AI', environment = import.meta.env.VITE_APP_ENV || import.meta.env.MODE }) {
  const [now, setNow] = useState(new Date());
  const [status, setStatus] = useState('checking');
  const demo = useDemoMode();

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try { const { data } = await api.get('/health', { timeout: 4000 }); alive && setStatus(data.db === 'connected' ? 'operational' : 'degraded'); }
      catch { alive && setStatus('offline'); }
    };
    check();
    const t = setInterval(check, 30000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const current = demo ? 'offline' : status;
  const { icon: Icon, style, message } = CONFIG[current];

  return (
    <div role="status" className={cn('border-b px-4 py-2 text-xs sm:text-sm', style)}>
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex items-center gap-2 font-medium">
          <Icon className="h-4 w-4 shrink-0" />
          <span>{appName}</span>
          <span className="rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase">{environment}</span>
          <span className="hidden capitalize sm:inline">· {current}</span>
        </div>
        <p className="hidden md:block">{message}</p>
        <time className="tabular-nums">{now.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })}</time>
      </div>
    </div>
  );
}
