import { Bell, FolderKanban, ListTodo, MessageSquare, Users, X } from 'lucide-react';
import { useNotifications } from '@/context/NotificationsContext';

const icons = {
  team: Users,
  project: FolderKanban,
  task: ListTodo,
  comment: MessageSquare,
  admin: Bell,
  system: Bell,
};

export default function NotificationToastStack() {
  const { toasts, dismissToast } = useNotifications();

  return (
    <aside className="pointer-events-none fixed right-4 top-20 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3" aria-live="polite" aria-label="Live notifications">
      {toasts.map((notification) => {
        const Icon = icons[notification.type] || Bell;
        return (
          <div
            key={notification.id}
            className="pointer-events-auto flex gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xl animate-in slide-in-from-right-4"
            role="status"
          >
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{notification.title}</p>
              <p className="mt-1 break-words text-sm text-muted-foreground">{notification.message}</p>
              <time className="mt-2 block text-xs text-muted-foreground">
                {new Date(notification.createdAt).toLocaleTimeString()}
              </time>
            </div>
            <button
              type="button"
              className="h-7 w-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(notification.id)}
            >
              <X className="mx-auto h-4 w-4" />
            </button>
          </div>
        );
      })}
    </aside>
  );
}
