import { useMemo, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, BellOff, CheckCheck, ChevronRight } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/auth/AuthContext";
import { cn } from "@/lib/utils";

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
}

function getTimeAgo(timestamp: string) {
  const diffMs = Date.now() - new Date(timestamp).getTime();
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hrs < 24) return `${hrs}h ago`;
  return `${days}d ago`;
}

function getTypeIcon(type?: string) {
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
}

export default function NotificationsDrawer({ open, onClose, onNavigate }: NotificationsDrawerProps) {
  const { user } = useAuth();
  const userRole = String(user?.role || "student");
  const userId = String((user as any)?.email || (user as any)?.id || "").trim().toLowerCase();
  const [view, setView] = useState<"all" | "unread">("all");

  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } =
    useNotifications(userRole, userId || undefined);

  const visibleNotifications = useMemo(
    () => (view === "unread" ? notifications.filter((n) => !n.is_read) : notifications),
    [notifications, view],
  );

  const sorted = useMemo(
    () =>
      [...visibleNotifications].sort((a, b) => {
        const d = Number(!a.is_read) - Number(!b.is_read);
        if (d !== 0) return d;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }),
    [visibleNotifications],
  );

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col gap-0">
        {/* Header */}
        <SheetHeader className="flex-shrink-0 px-4 pt-4 pb-3 border-b border-border/60 space-y-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 border border-blue-200 text-blue-600">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <SheetTitle className="text-base leading-none">Notifications</SheetTitle>
                {unreadCount > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {unreadCount} unread
                  </p>
                )}
              </div>
            </div>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={markAllAsRead} className="h-8 gap-1.5 text-xs">
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </Button>
            )}
          </div>

          {/* All / Unread tabs */}
          <div className="flex items-center gap-1 mt-3 bg-muted/40 rounded-lg p-0.5">
            {(["all", "unread"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 h-7 rounded-md text-[12px] font-medium transition-all",
                  view === v
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v === "all" ? "All" : "Unread"}
                <Badge
                  variant="secondary"
                  className="h-4 min-w-[18px] px-1 text-[10px] rounded-full"
                >
                  {v === "all" ? notifications.length : unreadCount}
                </Badge>
              </button>
            ))}
          </div>
        </SheetHeader>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="space-y-0 divide-y divide-border/40">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 px-4 py-3.5">
                  <Skeleton className="h-8 w-8 rounded-lg flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-2/5" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-2.5 w-1/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <BellOff className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="font-medium text-sm">
                {view === "unread" ? "No unread notifications" : "No notifications yet"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {view === "unread"
                  ? "You're all caught up."
                  : "Activity on your doubts will appear here."}
              </p>
              <div className="flex gap-2 mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => { onClose(); onNavigate("home"); }}
                >
                  My Doubts
                </Button>
                <Button
                  size="sm"
                  onClick={() => { onClose(); onNavigate("ai-chat"); }}
                >
                  AI Tutor
                </Button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {sorted.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors",
                    !n.is_read ? "bg-blue-50/40 hover:bg-blue-50" : "hover:bg-muted/30",
                  )}
                  onClick={() => {
                    if (!n.is_read) markAsRead(n.id);
                    if (n.related_doubt_id) {
                      localStorage.setItem("wilp:selectedDoubtId", n.related_doubt_id);
                      window.dispatchEvent(
                        new CustomEvent("wilp:openDoubt", { detail: { id: n.related_doubt_id } }),
                      );
                      onClose();
                    }
                  }}
                >
                  <span className="mt-0.5 text-lg flex-shrink-0">{getTypeIcon(n.type)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn("text-sm leading-snug", !n.is_read ? "font-semibold text-foreground" : "text-foreground")}>
                        {n.title}
                      </p>
                      {!n.is_read && (
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-blue-500 flex-shrink-0" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground leading-snug">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-muted-foreground/70">
                      {getTimeAgo(n.created_at)}
                    </p>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 text-muted-foreground/50 flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
