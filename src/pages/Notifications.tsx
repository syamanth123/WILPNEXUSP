import { PageWrapper } from '@/components/shared/PageWrapper';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { Bell, CheckCheck, BellOff, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/auth/AuthContext";
import { cn } from "@/lib/utils";
import { useMemo, useState } from "react";

interface NotificationsProps {
  onNavigate: (page: string) => void;
}

const Notifications = ({ onNavigate }: NotificationsProps) => {
  const { user } = useAuth();
  const userRole = String(user?.role || "student");
  const userId = String((user as any)?.email || (user as any)?.id || "").trim().toLowerCase();
  const [view, setView] = useState<"all" | "unread">("all");

  const {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
  } = useNotifications(userRole, userId || undefined);

  const visibleNotifications = useMemo(
    () =>
      view === "unread"
        ? notifications.filter((n) => !n.is_read)
        : notifications,
    [notifications, view],
  );

  const readCount = Math.max(0, notifications.length - unreadCount);

  const sortedNotifications = useMemo(() => {
    return [...visibleNotifications].sort((a, b) => {
      const unreadDelta = Number(!a.is_read) - Number(!b.is_read);
      if (unreadDelta !== 0) return unreadDelta;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [visibleNotifications]);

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
    <PageWrapper>
    <div className="min-h-screen">
      <div className="page-shell max-w-4xl space-y-5">
        <Card className="surface-card border-slate-200/80">
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <motion.div
                initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-2"
              >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-200 animate-float-3d">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle className="text-lg text-gradient-blue">Notifications</CardTitle>
                    <p className="text-xs text-muted-foreground">Stay on top of responses, updates, and actions that need attention.</p>
                  </div>
              </motion.div>
              </div>

              {unreadCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={markAllAsRead}
                  className="h-9 gap-1.5"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </Button>
              )}
            </div>

            <div className="perspective-container grid grid-cols-3 gap-2">
              <div className="card-3d stat-glow rounded-xl border border-blue-100 bg-blue-50 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-blue-700">Total</p>
                <p className="text-lg font-semibold text-blue-900">{notifications.length}</p>
              </div>
              <div className="card-3d stat-glow rounded-xl border border-amber-100 bg-amber-50 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-amber-700">Unread</p>
                <p className="text-lg font-semibold text-amber-900">{unreadCount}</p>
              </div>
              <div className="card-3d stat-glow rounded-xl border border-emerald-100 bg-emerald-50 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-emerald-700">Read</p>
                <p className="text-lg font-semibold text-emerald-900">{readCount}</p>
              </div>
            </div>

            <Tabs value={view} onValueChange={(value) => setView(value as "all" | "unread")}> 
              <TabsList className="grid h-auto w-full grid-cols-2 rounded-xl border border-border bg-background p-1">
                <TabsTrigger value="all" className="text-xs sm:text-sm">
                  All <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-[10px]">{notifications.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="unread" className="text-xs sm:text-sm">
                  Unread <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-[10px]">{unreadCount}</Badge>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
        </Card>

        <Card className="surface-card border-slate-200/80 overflow-hidden">
          <CardContent className="p-0">
            {loading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="rounded-xl border border-border/60 bg-background p-3">
                    <div className="flex items-start gap-3">
                      <Skeleton className="h-8 w-8 rounded-lg" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3.5 w-2/5" />
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-2.5 w-1/5" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : sortedNotifications.length === 0 ? (
              <div className="empty-state-shell m-4 p-10 text-center">
                <BellOff className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" />
                <p className="font-medium text-foreground">
                  {view === "unread" ? "No unread notifications" : "No notifications yet"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {view === "unread"
                    ? "Everything is up to date."
                    : "New updates from responses and activity will appear here."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => onNavigate("home")}>Go Home</Button>
                  <Button size="sm" onClick={() => onNavigate("ai-chat")}>Open AI Tutor</Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border/40">
                {sortedNotifications.map((n) => (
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
                          new CustomEvent("wilp:openDoubt", {
                            detail: { id: n.related_doubt_id },
                          }),
                        );
                      }
                    }}
                  >
                    <span className="mt-0.5 text-xl">{getTypeIcon(n.type)}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className={cn("text-sm truncate", !n.is_read ? "font-semibold text-foreground" : "text-foreground")}>{n.title}</p>
                        {!n.is_read && <span className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-500" />}
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground line-clamp-2">{n.message}</p>
                      <p className="mt-1.5 text-xs text-muted-foreground/80">{getTimeAgo(n.created_at)}</p>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 text-muted-foreground/60" />
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
    </PageWrapper>
  );
};

export default Notifications;
