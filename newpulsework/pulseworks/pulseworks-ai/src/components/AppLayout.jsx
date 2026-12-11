import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ListTodo, PlusCircle, Users, LogOut, Sparkles, UserCog, FileText } from 'lucide-react';
import SystemBanner from './SystemBanner';
import Logo from './Logo';
import Avatar from './Avatar';
import { Button } from './ui/button';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import NotificationBell from '@/components/NotificationBell';
import NotificationToastStack from '@/components/NotificationToastStack';

const baseLinks = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ListTodo, end: true },
  { to: '/tasks/new', label: 'New Task', icon: PlusCircle },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/documents', label: 'Documents', icon: FileText },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Unknown error';
      window.alert(`You were signed out on this device, but server sign-out could not be confirmed: ${message}`);
    } finally {
      navigate('/login', { replace: true });
    }
  };
  const links = user?.role === 'admin'
    ? [...baseLinks, { to: '/ai/planner', label: 'AI Planner', icon: Sparkles }, { to: '/admin/employees', label: 'Employees', icon: Users }, { to: '/admin/users', label: 'User Accounts', icon: UserCog }]
    : [...baseLinks, { to: '/ai/planner', label: 'AI Planner', icon: Sparkles }];

  return (
    <div className="flex min-h-screen flex-col">
      <SystemBanner />
      <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3">
          <Logo to="/dashboard" />
          <nav className="hidden items-center gap-1 md:flex">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => cn('flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent', isActive ? 'bg-accent text-primary' : 'text-muted-foreground')}>
                <Icon className="h-4 w-4" />{label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <NavLink to="/profile" className="flex items-center gap-3 rounded-md px-1 hover:bg-accent" title="My profile">
              <Avatar user={user} className="h-9 w-9" />
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-medium">{user?.fullName}</p>
              <p className="text-xs capitalize text-muted-foreground">{user?.role}</p>
            </div>
            </NavLink>
            <Button variant="outline" size="sm" onClick={handleLogout}><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Logout</span></Button>
          </div>
        </div>
        {/* mobile / tablet nav */}
        <nav className="flex gap-1 overflow-x-auto border-t px-2 py-1 md:hidden">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn('flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium', isActive ? 'bg-accent text-primary' : 'text-muted-foreground')}>
              <Icon className="h-4 w-4" />{label}
            </NavLink>
          ))}
        </nav>
      </header>
      <NotificationToastStack />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:py-8"><Outlet /></main>
    </div>
  );
}
