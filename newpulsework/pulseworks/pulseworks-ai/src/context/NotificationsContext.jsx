import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from '@/services/api';
import { notificationService } from '@/services/notificationService';
import { useAuth } from '@/context/AuthContext';

const NotificationsContext = createContext(null);
const SOCKET_ORIGIN = API_URL.startsWith('/')
  ? window.location.origin
  : new URL(API_URL).origin;

export function NotificationsProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const toastTimers = useRef(new Map());
  const seenNotificationIds = useRef(new Set());

  const dismissToast = useCallback((id) => {
    const timer = toastTimers.current.get(id);
    if (timer) window.clearTimeout(timer);
    toastTimers.current.delete(id);
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    const items = await notificationService.list();
    items.forEach((item) => seenNotificationIds.current.add(item.id));
    setNotifications(items);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id && !user?._id) {
      setNotifications([]);
      setToasts([]);
      seenNotificationIds.current.clear();
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    let active = true;
    setNotifications([]);
    setToasts([]);
    seenNotificationIds.current.clear();
    const client = io(SOCKET_ORIGIN, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
    setSocket(client);

    const onConnect = () => {
      setConnected(true);
      refresh().catch((error) => console.error('Could not refresh notifications:', error));
    };
    const onDisconnect = () => setConnected(false);
    const onNotification = (notification) => {
      if (seenNotificationIds.current.has(notification.id)) return;
      seenNotificationIds.current.add(notification.id);
      setNotifications((current) => [
        notification,
        ...current.filter((item) => item.id !== notification.id),
      ].slice(0, 100));
      setToasts((current) => [
        ...current.filter((item) => item.id !== notification.id),
        notification,
      ].slice(-4));
      const oldTimer = toastTimers.current.get(notification.id);
      if (oldTimer) window.clearTimeout(oldTimer);
      const timer = window.setTimeout(() => dismissToast(notification.id), 6000);
      toastTimers.current.set(notification.id, timer);
    };

    client.on('connect', onConnect);
    client.on('disconnect', onDisconnect);
    client.on('notification:new', onNotification);
    client.on('connect_error', (error) => {
      if (active) console.error('Live notification connection failed:', error.message);
    });

    refresh().catch((error) => console.error('Could not load notifications:', error));

    return () => {
      active = false;
      client.off('connect', onConnect);
      client.off('disconnect', onDisconnect);
      client.off('notification:new', onNotification);
      client.disconnect();
      toastTimers.current.forEach((timer) => window.clearTimeout(timer));
      toastTimers.current.clear();
      seenNotificationIds.current.clear();
      setSocket((current) => current === client ? null : current);
      setConnected(false);
    };
  }, [dismissToast, isAuthenticated, user?.id, user?._id, refresh]);

  const markRead = useCallback(async (id) => {
    const updated = await notificationService.markRead(id);
    setNotifications((current) => current.map((item) => item.id === id ? updated : item));
    return updated;
  }, []);
  const clearAll = useCallback(async () => {
    await notificationService.clear();
    setNotifications([]);
    setToasts([]);
    seenNotificationIds.current.clear();
    toastTimers.current.forEach((timer) => window.clearTimeout(timer));
    toastTimers.current.clear();
  }, []);

  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const value = useMemo(() => ({
    notifications,
    toasts,
    unreadCount,
    socket,
    connected,
    refresh,
    markRead,
    clearAll,
    dismissToast,
  }), [notifications, toasts, unreadCount, socket, connected, refresh, markRead, clearAll, dismissToast]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
