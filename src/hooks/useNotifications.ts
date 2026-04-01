import { useEffect, useState, useCallback } from "react";
import { api, toSafeArray } from "@/lib/api";

export interface Notification {
  id: string;
  user_id: string | null;
  user_role: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  related_doubt_id: string | null;
  created_at: string;
}

interface UseNotificationsOptions {
  autoFetch?: boolean;
}

function isConnectivityError(message: string): boolean {
  const text = String(message || "").toLowerCase();
  return /econnrefused|failed to fetch|network|timed out|timeout|service unavailable/.test(text);
}

function isTransientServerError(error: any): boolean {
  const statusCode = Number(error?.statusCode || error?.raw?.statusCode || 0);
  return Number.isFinite(statusCode) && statusCode >= 500;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const useNotifications = (
  userRole: string,
  userId?: string | null,
  options: UseNotificationsOptions = {},
) => {
  const autoFetch = options.autoFetch ?? true;
  const normalizedRole = String(userRole || "").trim().toLowerCase();
  const normalizedUserId = String(userId || "").trim().toLowerCase();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(autoFetch);
  const [error, setError] = useState<string | null>(null);
  const [pollingDelayMs, setPollingDelayMs] = useState(15000);

  const fetchNotifications = useCallback(async (silent = false) => {
    if (!normalizedRole) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    try {
      if (!silent) {
        setLoading(true);
      }
      setError(null);

      const query = new URLSearchParams();
      query.set("role", normalizedRole);
      query.set("limit", "20");
      if (normalizedUserId) {
        query.set("user_id", normalizedUserId);
      }

      let data: unknown;
      try {
        data = await api<unknown>(
          `/notifications?${query.toString()}`,
          { method: "GET" },
        );
      } catch (firstError: any) {
        if (!isTransientServerError(firstError)) {
          throw firstError;
        }

        // Retry once for transient 5xx responses before surfacing failure.
        await sleep(350);
        data = await api<unknown>(
          `/notifications?${query.toString()}`,
          { method: "GET" },
        );
      }

      const arr = toSafeArray<Notification>(data);
      setNotifications(arr);
      setUnreadCount(arr.filter((n) => !n.is_read).length);
      setPollingDelayMs(15000);
    } catch (e: any) {
      const message = e?.message || "Failed to fetch notifications";
      setError(message);
      setNotifications([]);
      setUnreadCount(0);
      if (isConnectivityError(message)) {
        setPollingDelayMs(60000);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [normalizedRole, normalizedUserId]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      try {
        const query = new URLSearchParams();
        query.set("role", normalizedRole || "student");
        if (normalizedUserId) query.set("user_id", normalizedUserId);

        await api(`/notifications/${notificationId}/read?${query.toString()}`, { method: "PATCH" });

        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n)),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (e) {
        console.error("Error marking notification as read:", e);
      }
    },
    [normalizedRole, normalizedUserId],
  );

  const markAllAsRead = useCallback(async () => {
    try {
      await api(`/notifications/read-all`, {
        method: "PATCH",
        body: JSON.stringify({
          user_role: normalizedRole || "student",
          user_id: normalizedUserId || undefined,
        }),
      });

      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error("Error marking all notifications as read:", e);
    }
  }, [normalizedRole, normalizedUserId]);

  const addNotification = useCallback(
    async (notification: Omit<Notification, "id" | "created_at" | "is_read">) => {
      try {
        return await api(`/notifications`, {
          method: "POST",
          body: JSON.stringify(notification),
        });
      } catch (e) {
        console.error("Error adding notification:", e);
        throw e;
      }
    },
    [],
  );

  useEffect(() => {
    if (!autoFetch) {
      setLoading(false);
      setError(null);
      return;
    }

    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const run = async (silent = false) => {
      if (!alive) return;
      await fetchNotifications(silent);

      if (!alive) return;
      timer = setTimeout(() => {
        void run(true);
      }, pollingDelayMs);
    };

    void run(false);
    return () => {
      alive = false;
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [autoFetch, fetchNotifications, pollingDelayMs]);

  return {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead,
    addNotification,
    refetch: fetchNotifications,
  };
};
