import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import { getErrorMessage } from '@/services/api';

export default function NotificationBell() {
  const { user } = useAuth();
  const { notifications, unreadCount, markRead, clearAll, connected } = useNotifications();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const openNotification = async (notification) => {
    setError('');
    try {
      if (!notification.read) await markRead(notification.id);
      setOpen(false);
      if (notification.entityType === 'team' || notification.entityType === 'project') navigate('/team');
      if (notification.entityType === 'task' && notification.entityId) navigate(`/tasks/${notification.entityId}`);
      if (notification.entityType === 'user' && user?.role === 'admin') navigate('/admin/users');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  };

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="icon"
        title={`${unreadCount} unread notifications`}
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-[10px] leading-5 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>
      {open && (
        <section className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-lg border bg-card p-3 shadow-xl" aria-label="Notifications">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">Notifications</h2>
            <span className="text-xs text-muted-foreground">{connected ? 'Live' : 'Reconnecting…'}</span>
          </div>
          {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
          {notifications.length > 0 && (
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
                onClick={async () => {
                  setError('');
                  try {
                    await clearAll();
                  } catch (requestError) {
                    setError(getErrorMessage(requestError));
                  }
                }}
              >
                Clear all
              </button>
            </div>
          )}
          {notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="max-h-96 space-y-2 overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    className={`w-full rounded-md border p-3 text-left hover:bg-accent ${notification.read ? 'opacity-70' : ''}`}
                    onClick={() => openNotification(notification)}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-medium">{notification.title}</span>
                      {notification.read && <Check className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground">{notification.message}</span>
                    <time className="mt-2 block text-xs text-muted-foreground">
                      {new Date(notification.createdAt).toLocaleString()}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
