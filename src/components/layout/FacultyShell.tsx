import React, { useState, useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/auth/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  Home,
  ShieldCheck,
  GraduationCap,
  Bot,
  MessageSquareDashed,
  BookOpen,
  MessageCircle,
  User,
  Bell,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeft,
  BarChart3,
} from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────
export interface FacultyShellProps {
  activeTab: string;
  onTabChange: (page: string, options?: Record<string, unknown>) => void;
  onLogout: () => void;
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

// ─── Sidebar item ───────────────────────────────────────────────────────
function SidebarItem({
  item,
  isActive,
  collapsed,
  onClick,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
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
                : "text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-accent))]"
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
          : "text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-accent))] font-medium"
      )}
      onClick={onClick}
    >
      <Icon
        className={cn(
          "w-[16px] h-[16px] flex-shrink-0",
          isActive ? "text-primary-foreground" : "text-[hsl(var(--sidebar-foreground))]/70"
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

// ─── Main Shell ─────────────────────────────────────────────────────────
export default function FacultyShell({
  activeTab,
  onTabChange,
  onLogout,
  children,
}: FacultyShellProps) {
  const { user } = useAuth();
  const userRole = String((user as Record<string, unknown>)?.role ?? "faculty");
  const userId = String((user as Record<string, unknown>)?.email ?? "").toLowerCase();
  const { unreadCount } = useNotifications(userRole, userId || undefined);

  const isAdmin = userRole === "admin";

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("wilp_faculty_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("wilp_faculty_sidebar_collapsed", String(collapsed));
    } catch {}
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [activeTab]);

  const navGroups: NavGroup[] = useMemo(() => {
    const groups: NavGroup[] = [
      {
        id: "main",
        label: "Main",
        items: [
          { id: "faculty-dashboard", label: "Dashboard", icon: Home },
          ...(isAdmin
            ? [{ id: "admin", label: "Admin Panel", icon: ShieldCheck }]
            : []),
          { id: "faculty-assessments", label: "Assessments", icon: GraduationCap },
          { id: "faculty-knowledge-base", label: "Knowledge Base", icon: BookOpen },
        ],
      },
      {
        id: "tools",
        label: "Tools",
        items: [
          { id: "ai-chat", label: "AI Chat", icon: Bot },
          { id: "discussions", label: "Discussions", icon: MessageSquareDashed },
        ],
      },
      {
        id: "you",
        label: "You",
        items: [
          { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
          { id: "feedback", label: "Feedback", icon: MessageCircle },
          { id: "profile", label: "Profile", icon: User },
        ],
      },
    ];
    return groups;
  }, [isAdmin, unreadCount]);

  const userName = String((user as Record<string, unknown>)?.name ?? "Faculty");
  const userAvatar = userName.slice(0, 1).toUpperCase();

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Skip to content — a11y */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-lg focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "flex flex-col bg-[hsl(var(--sidebar-background))] border-r border-[hsl(var(--sidebar-border))] z-50 flex-shrink-0",
          "transition-[width,transform] duration-300 ease-in-out",
          collapsed ? "md:w-16" : "md:w-[240px]",
          "fixed inset-y-0 left-0 md:relative",
          mobileOpen ? "translate-x-0 w-[240px]" : "-translate-x-full md:translate-x-0"
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            "flex items-center flex-shrink-0 h-[52px] border-b border-[hsl(var(--sidebar-border))]",
            collapsed ? "justify-center px-0" : "gap-2.5 px-4"
          )}
        >
          {collapsed ? (
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center shadow-sm">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
          ) : (
            <>
              <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center shadow-sm flex-shrink-0">
                <BarChart3 className="w-4 h-4 text-white" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-[13px] text-foreground tracking-tight leading-none truncate">
                  WILP NEXUS
                </span>
                <span className="text-[10px] text-muted-foreground leading-none mt-0.5 truncate">
                  Faculty Portal
                </span>
              </div>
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

        {/* Navigation groups */}
        <nav aria-label="Faculty navigation" className="flex-1 overflow-y-auto px-2 space-y-1 pb-2 pt-2 scrollbar-thin">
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
                {group.items.map((item) => (
                  <SidebarItem
                    key={item.id}
                    item={item}
                    isActive={activeTab === item.id}
                    collapsed={collapsed}
                    onClick={() => onTabChange(item.id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom: user + collapse + logout */}
        <div className="flex-shrink-0 border-t border-[hsl(var(--sidebar-border))] p-2 space-y-0.5">
          {/* Theme toggle */}
          <div className={cn("flex justify-center", collapsed ? "px-0" : "px-1 pb-1")}>
            <ThemeToggle compact={collapsed} />
          </div>

          <div className="hidden md:block">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full h-8 items-center justify-center rounded-xl text-muted-foreground hover:bg-[hsl(var(--sidebar-accent))] transition-colors"
                    onClick={() => setCollapsed(false)}
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>
                  Expand sidebar
                </TooltipContent>
              </Tooltip>
            ) : (
              <button
                type="button"
                className="flex w-full h-8 items-center gap-2.5 rounded-xl px-3 text-[12px] text-muted-foreground hover:bg-[hsl(var(--sidebar-accent))] transition-colors"
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose className="w-4 h-4 flex-shrink-0" />
                <span>Collapse</span>
              </button>
            )}
          </div>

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
                      <AvatarFallback className="bg-indigo-100 text-indigo-700 text-[11px] font-semibold">
                        {userAvatar}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>
                  {userName}
                </TooltipContent>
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
                <TooltipContent side="right" sideOffset={6}>
                  Sign out
                </TooltipContent>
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
                  <AvatarFallback className="bg-indigo-100 text-indigo-700 text-[11px] font-semibold">
                    {userAvatar}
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
                <TooltipContent side="right" sideOffset={6}>
                  Sign out
                </TooltipContent>
              </Tooltip>
            </div>
          )}
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        {/* Mobile hamburger bar */}
        <div className="flex-shrink-0 h-[48px] border-b border-border/60 bg-background/95 backdrop-blur-sm flex items-center z-30 md:hidden">
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted/60 transition-colors mx-2"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="w-4 h-4 text-muted-foreground" />
          </button>
          <span className="text-sm font-medium text-foreground">Faculty Portal</span>
        </div>

        <main id="main-content" className="flex-1 overflow-y-auto relative shell-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
