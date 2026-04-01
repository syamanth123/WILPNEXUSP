import React, { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/auth/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import NotificationsDrawer from "./NotificationsDrawer";
import BookmarksDrawer from "./BookmarksDrawer";
import Feedback from "@/pages/Feedback";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  Sparkles,
  MessageSquare,
  ClipboardList,
  Trophy,
  Bookmark,
  Users,
  Users2,
  User,
  LogOut,
  Plus,
  BookOpen,
  Menu,
  X,
  PanelLeftClose,
  PanelLeft,
  GraduationCap,
} from "lucide-react";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface StudentShellProps {
  activeTab: string;
  onTabChange: (page: string, options?: Record<string, unknown>) => void;
  onLogout: () => void;
  onOpenDoubt?: (doubtId: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}


// ─── Nav definition ─────────────────────────────────────────────────────────────

const BASE_NAV_GROUPS: { id: string; label: string; items: Omit<NavItem, "badge">[] }[] = [
  {
    id: "learn",
    label: "Learn",
    items: [
      { id: "ai-chat", label: "AI Tutor", icon: Sparkles },
      { id: "student-knowledge-base", label: "Knowledge Base", icon: BookOpen },
      { id: "home", label: "My Doubts", icon: MessageSquare },
    ],
  },
  {
    id: "grow",
    label: "Grow",
    items: [
      { id: "assessment", label: "Assessments", icon: ClipboardList },
      { id: "leaderboard", label: "Leaderboard", icon: Trophy },
      { id: "bookmarks", label: "Bookmarks", icon: Bookmark },
    ],
  },
  {
    id: "connect",
    label: "Connect",
    items: [
      { id: "discussions", label: "Discussions", icon: Users },
      { id: "peer-groups", label: "Study Groups", icon: Users2 },
    ],
  },
  {
    id: "you",
    label: "You",
    items: [
      { id: "profile", label: "Profile", icon: User },
    ],
  },
];


// ─── Sub-components ─────────────────────────────────────────────────────────────

interface SidebarItemProps {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
  onClick: () => void;
}

function SidebarItem({ item, isActive, collapsed, onClick }: SidebarItemProps) {
  const Icon = item.icon;

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={cn(
              "relative flex w-full h-9 items-center justify-center rounded-xl transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-accent))]",
            )}
            onClick={onClick}
          >
            <Icon className="w-[17px] h-[17px] flex-shrink-0" />
            {!!item.badge && item.badge > 0 && (
              <span className="absolute top-1 right-1 h-4 min-w-[14px] rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground flex items-center justify-center px-0.5 leading-none">
                {item.badge > 9 ? "9+" : item.badge}
              </span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={6}>
          {item.label}
          {!!item.badge && item.badge > 0 && ` (${item.badge})`}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <button
      type="button"
      className={cn(
        "relative flex w-full h-9 items-center gap-2.5 rounded-xl px-3 text-[13px] transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        isActive
          ? "bg-primary text-primary-foreground font-semibold shadow-sm"
          : "text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-accent))] font-medium",
      )}
      onClick={onClick}
    >
      <Icon
        className={cn(
          "w-[16px] h-[16px] flex-shrink-0",
          isActive ? "text-primary-foreground" : "text-[hsl(var(--sidebar-foreground))]/70",
        )}
      />
      <span className="truncate flex-1 text-left">{item.label}</span>
      {!!item.badge && item.badge > 0 && (
        <Badge className="ml-auto h-5 min-w-[20px] px-1.5 rounded-full text-[10px] bg-destructive/90 text-destructive-foreground border-0 font-bold flex-shrink-0">
          {item.badge > 9 ? "9+" : item.badge}
        </Badge>
      )}
    </button>
  );
}

// ─── Main Shell ─────────────────────────────────────────────────────────────────

export default function StudentShell({
  activeTab,
  onTabChange,
  onLogout,
  onOpenDoubt,
  children,
}: StudentShellProps) {
  const { user } = useAuth();
  const userRole = String((user as Record<string, unknown>)?.role ?? "student");
  const userId = String((user as Record<string, unknown>)?.email ?? "").toLowerCase();

  const { unreadCount } = useNotifications(userRole, userId || undefined);

  const [notifOpen, setNotifOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("wilp_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  // Auto-collapse sidebar on AI chat page for immersive experience
  const [userExplicitCollapse, setUserExplicitCollapse] = useState<boolean | null>(null);

  useEffect(() => {
    if (activeTab === "ai-chat") {
      if (!collapsed) {
        setUserExplicitCollapse(false);
        setCollapsed(true);
      }
    } else if (userExplicitCollapse === false) {
      setCollapsed(false);
      setUserExplicitCollapse(null);
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("wilp_sidebar_collapsed", String(collapsed));
    } catch { /* ignore */ }
  }, [collapsed]);

  // Close mobile sidebar when route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [activeTab]);

  // Build nav groups with live badge data
  const navGroups: NavGroup[] = BASE_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      badge: item.id === "notifications" ? unreadCount : undefined,
    })),
  }));

  const userName = String((user as Record<string, unknown>)?.name ?? "Student");
  const userAvatar = String(
    (user as Record<string, unknown>)?.avatar ??
    userName.slice(0, 1).toUpperCase(),
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Skip to content — a11y */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-lg focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {/* ── Mobile overlay ─────────────────────────────────────────── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ── Sidebar ──────────────────────────────────────────────────── */}
      <aside
        className={cn(
          "student-sidebar flex flex-col bg-[hsl(var(--sidebar-background))] border-r border-[hsl(var(--sidebar-border))] z-50 flex-shrink-0",
          "transition-[width,transform,background] duration-300 ease-in-out",
          activeTab === "ai-chat" && "sidebar-ai-dark",
          // Desktop width
          collapsed ? "md:w-16" : "md:w-[240px]",
          // Mobile: fixed overlay
          "fixed inset-y-0 left-0 md:relative",
          mobileOpen ? "translate-x-0 w-[240px]" : "-translate-x-full md:translate-x-0",
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            "flex items-center flex-shrink-0 h-[56px] border-b border-[hsl(var(--sidebar-border))]",
            collapsed ? "justify-center px-0" : "gap-3 px-4",
          )}
        >
          {collapsed ? (
            <div className="w-8 h-8 rounded-xl bg-black dark:bg-white flex items-center justify-center shadow-md">
              <GraduationCap className="w-4.5 h-4.5 text-white dark:text-black" />
            </div>
          ) : (
            <>
              <div className="w-8 h-8 rounded-xl bg-black dark:bg-white flex items-center justify-center shadow-md flex-shrink-0">
                <GraduationCap className="w-4 h-4 text-white dark:text-black" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-extrabold text-[14px] text-foreground tracking-tight leading-none truncate">
                  WILP NEXUS
                </span>
                <span className="text-[10px] text-muted-foreground leading-none mt-0.5 truncate font-medium">
                  BITS Pilani
                </span>
              </div>
              {/* Mobile close */}
              <button
                type="button"
                className="ml-auto md:hidden flex h-6 w-6 items-center justify-center rounded-md hover:bg-muted/60 text-muted-foreground"
                onClick={() => setMobileOpen(false)}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* New Chat button */}
        <div className={cn("flex-shrink-0 px-3 py-3", collapsed && "px-2")}>
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="flex w-10 h-9 items-center justify-center rounded-xl border border-dashed border-border/80 text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-all duration-150"
                  onClick={() => onTabChange("ai-chat", { refreshAI: true })}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={6}>New AI Chat</TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              className="flex w-full h-9 items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 text-[12px] font-medium text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-all duration-150"
              onClick={() => onTabChange("ai-chat", { refreshAI: true })}
            >
              <Plus className="w-3.5 h-3.5" />
              New Chat
            </button>
          )}
        </div>

        {/* Navigation groups */}
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2 space-y-1 pb-2 scrollbar-thin">
          {navGroups.map((group, gIdx) => (
            <div key={group.id} className={cn(gIdx > 0 && "pt-1")}>
              {!collapsed ? (
                <p className="px-2.5 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/50 select-none">
                  {group.label}
                </p>
              ) : (
                gIdx > 0 && (
                  <div className="my-1.5 mx-2 border-t border-[hsl(var(--sidebar-border))]" />
                )
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive =
                    activeTab === item.id ||
                    (item.id === "home" && (activeTab === "responses" || activeTab === "ask"));
                  return (
                    <SidebarItem
                      key={item.id}
                      item={item}
                      isActive={isActive}
                      collapsed={collapsed}
                      onClick={() => {
                        if (item.id === "notifications") { setNotifOpen(true); return; }
                        if (item.id === "bookmarks") { setBookmarksOpen(true); return; }
                        if (item.id === "feedback") { setFeedbackOpen(true); return; }
                        if (item.id === "leaderboard") {
                          onTabChange("assessment", { assessmentTab: "leaderboard" } as any);
                          return;
                        }
                        onTabChange(item.id);
                      }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom: user info + collapse + logout */}
        <div className="flex-shrink-0 border-t border-[hsl(var(--sidebar-border))] p-2 space-y-0.5">
          {/* Theme toggle */}
          <div className={cn("flex justify-center", collapsed ? "px-0" : "px-1 pb-1")}>
            <ThemeToggle compact={collapsed} />
          </div>

          {/* Collapse toggle (desktop only) */}
          <div className="hidden md:block">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full h-8 items-center justify-center rounded-xl text-muted-foreground hover:bg-[hsl(var(--sidebar-accent))] transition-colors"
                    onClick={() => { setCollapsed(false); setUserExplicitCollapse(null); }}
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>Expand sidebar</TooltipContent>
              </Tooltip>
            ) : (
              <button
                type="button"
                className="flex w-full h-8 items-center gap-2.5 rounded-xl px-3 text-[12px] text-muted-foreground hover:bg-[hsl(var(--sidebar-accent))] transition-colors"
                onClick={() => { setCollapsed(true); setUserExplicitCollapse(true); }}
              >
                <PanelLeftClose className="w-4 h-4 flex-shrink-0" />
                <span>Collapse</span>
              </button>
            )}
          </div>

          {/* User + Logout */}
          {collapsed ? (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full h-9 items-center justify-center rounded-xl transition-colors"
                    onClick={() => onTabChange("profile")}
                  >
                    <Avatar className="h-7 w-7">
                      <AvatarFallback className="bg-primary/10 text-primary text-[11px] font-semibold">
                        {userAvatar.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>{userName}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full h-8 items-center justify-center rounded-xl text-muted-foreground hover:bg-red-50 hover:text-red-600 transition-colors"
                    onClick={onLogout}
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>Sign out</TooltipContent>
              </Tooltip>
            </>
          ) : (
            <div className="flex items-center gap-2 px-1 py-1 rounded-xl hover:bg-[hsl(var(--sidebar-accent))] transition-colors group">
              <button
                type="button"
                className="flex items-center gap-2 flex-1 min-w-0"
                onClick={() => onTabChange("profile")}
              >
                <Avatar className="h-7 w-7 flex-shrink-0">
                  <AvatarFallback className="bg-primary/10 text-primary text-[11px] font-semibold">
                    {userAvatar.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-[12px] font-semibold text-foreground truncate leading-tight">
                    {userName}
                  </p>
                  <p className="text-[10px] text-muted-foreground capitalize truncate leading-tight">
                    {userRole}
                  </p>
                </div>
              </button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 transition-colors flex-shrink-0 opacity-0 group-hover:opacity-100"
                    onClick={onLogout}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>Sign out</TooltipContent>
              </Tooltip>
            </div>
          )}
        </div>
      </aside>

      {/* ── Main content area ─────────────────────────────────────────── */}
      <div
        className={cn(
          "flex flex-1 flex-col overflow-hidden min-w-0",
          // Compensate for fixed sidebar on mobile
          "md:pl-0",
        )}
      >
        {/* Mobile hamburger header */}
        <div className="md:hidden flex-shrink-0 h-[48px] border-b border-border/60 bg-background/95 backdrop-blur-sm flex items-center px-2 z-30">
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted/60 transition-colors"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="w-4 h-4 text-muted-foreground" />
          </button>
          <span className="ml-3 font-bold text-sm text-foreground">WILP NEXUS</span>
        </div>

        {/* Scrollable page content */}
        <main id="main-content" className="flex-1 overflow-y-auto relative shell-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* ── Drawers ──────────────────────────────────────────────────── */}
      <NotificationsDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onNavigate={onTabChange}
      />
      <BookmarksDrawer
        open={bookmarksOpen}
        onClose={() => setBookmarksOpen(false)}
        onNavigate={onTabChange}
        onOpenDoubt={onOpenDoubt}
      />
      {feedbackOpen && (
        <Feedback
          onNavigate={onTabChange}
          asSheet
          onClose={() => setFeedbackOpen(false)}
        />
      )}
    </div>
  );
}
