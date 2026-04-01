import { Bell, CheckCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useNotifications } from "@/hooks/useNotifications";
import { cn } from "@/lib/utils";
import { useAuth } from "@/auth/AuthContext";

interface NotificationBellProps {
  userRole: string;
  onNavigate?: (page: string) => void;
}

const NotificationBell = ({ userRole, onNavigate }: NotificationBellProps) => {
  const { user } = useAuth();
  const userId = String((user as any)?.email || (user as any)?.id || "").trim().toLowerCase();
  const [open, setOpen] = useState(false);
  const {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
  } = useNotifications(userRole, userId || undefined);

  const getTimeAgo = (timestamp: string) => {
    const now = Date.now();
    const then = new Date(timestamp).getTime();
    const diffMs = now - then;

    const mins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);

    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24) return `${hrs}h ago`;
    return `${days}d ago`;
  };

  // Safe icon mapping (backend types may vary)
  const getTypeIcon = (type?: string) => {
    switch ((type || "").toLowerCase()) {
      case "response":
      case "doubt_answered":
        return "💬";
      case "info_request":
        return "📋";
      case "resolved":
        return "✅";
      default:
        return "🔔";
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-white text-xs flex items-center justify-center font-medium">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        className="w-80 p-0 bg-card border-border"
        align="end"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-foreground">Notifications</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllAsRead}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="h-4 w-4 mr-1" />
              Mark all read
            </Button>
          )}
        </div>

        {/* Body */}
        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-center text-muted-foreground">
              Loading...
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              No notifications
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={cn(
                  "px-4 py-3 border-b border-border last:border-b-0 cursor-pointer transition-colors",
                  !n.is_read
                    ? "bg-primary/5 hover:bg-primary/10"
                    : "hover:bg-muted/50"
                )}
                onClick={() => {
                  if (!n.is_read) markAsRead(n.id);

                  // ✅ Deep-link: open the related doubt if available
                  if (n.related_doubt_id) {
                    try {
                      localStorage.setItem("wilp:selectedDoubtId", n.related_doubt_id);
                      window.dispatchEvent(
                        new CustomEvent("wilp:openDoubt", {
                          detail: { id: n.related_doubt_id },
                        }),
                      );
                    } catch (e) {
                      console.error("openDoubt dispatch failed", e);
                    }
                    setOpen(false);
                  }
                }}
              >
                <div className="flex items-start gap-3">
                  <span className="text-lg">
                    {getTypeIcon(n.type)}
                  </span>

                  <div className="flex-1 min-w-0">
                    <p
                      className={cn(
                        "text-sm truncate",
                        !n.is_read
                          ? "font-medium text-foreground"
                          : "text-muted-foreground"
                      )}
                    >
                      {n.title}
                    </p>

                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {n.message}
                    </p>

                    <p className="text-xs text-muted-foreground mt-1">
                      {getTimeAgo(n.created_at)}
                    </p>
                  </div>

                  {!n.is_read && (
                    <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0 mt-1.5" />
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="px-4 py-2 border-t border-border">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50"
              onClick={() => {
                setOpen(false);
                if (onNavigate) onNavigate("notifications");
              }}
            >
              View all notifications
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default NotificationBell;
