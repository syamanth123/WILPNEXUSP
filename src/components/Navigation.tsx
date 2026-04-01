import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Home, MessageSquare, User, Menu, X, MessageCircle, ShieldCheck, Bot, ClipboardCheck, MessageSquareDashed, BookOpen, GraduationCap, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import NotificationBell from "@/components/NotificationBell";
import { useAuth } from "@/auth/AuthContext";

import wilpLogo from "@/assets/wilp-logo.png";

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  category: string;
}

interface NavigationProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
}

function normalizeRole(role: any) {
  const r = String(role || "").toLowerCase();
  if (["faculty", "ta", "mentor", "admin", "moderator"].includes(r)) return "faculty";
  return "student";
}

const Navigation = ({ activeTab, onTabChange }: NavigationProps) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user } = useAuth();

  const role = normalizeRole(user?.role);
  const rawRole = String(user?.role || "").toLowerCase().trim();
  const isAdmin = rawRole === "admin";

  const navItems: NavItem[] = useMemo(() => {
    if (role === "faculty") {
      return [
        { id: "faculty-dashboard", label: "Dashboard", icon: Home, category: "main" },
        ...(isAdmin ? [{ id: "admin", label: "Admin", icon: ShieldCheck, category: "main" }] : []),
        { id: "faculty-assessments", label: "Assessments", icon: GraduationCap, category: "main" },
        { id: "ai-chat", label: "AI Chat", icon: Bot, category: "main" },
        { id: "discussions", label: "Discussions", icon: MessageSquareDashed, category: "main" },
        { id: "faculty-knowledge-base", label: "Knowledge Base", icon: BookOpen, category: "main" },
        { id: "feedback", label: "Feedback", icon: MessageCircle, category: "support" },
        { id: "profile", label: "Profile", icon: User, category: "account" },
      ];
    }

    return [
      { id: "ai-chat", label: "AI Tutor", icon: Bot, category: "main" },
      { id: "assessment", label: "Assessment", icon: ClipboardCheck, category: "main" },
      { id: "home", label: "Doubts", icon: MessageSquare, category: "main" },
      { id: "discussions", label: "Discussions", icon: MessageSquareDashed, category: "main" },
      { id: "peer-groups", label: "Study Groups", icon: Users, category: "main" },
      { id: "feedback", label: "Feedback", icon: MessageCircle, category: "support" },
      { id: "profile", label: "Profile", icon: User, category: "account" },
    ];
  }, [role, isAdmin]);

  const categories = useMemo(() => ({
    main: navItems.filter((i) => i.category === "main"),
    support: navItems.filter((i) => i.category === "support"),
    account: navItems.filter((i) => i.category === "account"),
  }), [navItems]);

  return (
    <nav className="bg-white/90 backdrop-blur-xl border-b border-blue-100/60 px-3 sm:px-4 py-2.5 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        {/* Logo */}
        <div
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => onTabChange(role === "faculty" ? "faculty-dashboard" : "ai-chat")}
        >
          <img
            src={wilpLogo}
            alt="WILP Nexus"
            className="h-10 w-10 object-contain rounded-lg"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
          />
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold gradient-text">WILP</span>
            <span className="text-xl font-medium text-muted-foreground">NEXUS</span>
          </div>
        </div>

        {/* Desktop Nav */}
        <div className="hidden lg:flex items-center gap-1">
          {categories.main.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Button
                key={item.id}
                variant="ghost"
                size="sm"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  "gap-2 rounded-lg transition-all px-4 h-9",
                  isActive
                    ? "bg-blue-500 text-white shadow-sm shadow-blue-200"
                    : "text-muted-foreground hover:text-foreground hover:bg-blue-50/60",
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="text-sm">{item.label}</span>
              </Button>
            );
          })}

          <div className="w-px h-6 bg-border mx-2" />

          <NotificationBell userRole={String(user?.role || "student")} onNavigate={onTabChange} />

          {[...categories.support, ...categories.account].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Button
                key={item.id}
                variant="ghost"
                size="sm"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  "gap-2 rounded-lg transition-all px-3 h-9",
                  isActive
                    ? "bg-blue-500 text-white shadow-sm shadow-blue-200"
                    : "text-muted-foreground hover:text-foreground hover:bg-blue-50/60",
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="text-sm">{item.label}</span>
              </Button>
            );
          })}
        </div>

        {/* Tablet Nav */}
        <div className="hidden md:flex lg:hidden items-center gap-1 max-w-[58vw] overflow-x-auto no-scrollbar pr-1">
          {categories.main.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Button
                key={item.id}
                variant="ghost"
                size="sm"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  "gap-1.5 rounded-lg transition-all h-9",
                  isActive
                    ? "bg-blue-500 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="w-4 h-4" />
                  <span className="text-xs">{item.label.split(" ")[0]}</span>
              </Button>
            );
          })}

          <NotificationBell userRole={String(user?.role || "student")} onNavigate={onTabChange} />

          {categories.account.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Button
                key={item.id}
                variant="ghost"
                size="sm"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  "gap-1.5 rounded-lg transition-all h-9",
                  isActive
                    ? "bg-blue-500 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="text-xs">{item.label}</span>
              </Button>
            );
          })}
        </div>

        {/* Mobile Toggle */}
        <div className="md:hidden">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="rounded-lg"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Panel */}
      {isMobileMenuOpen && (
        <div className="md:hidden bg-white/95 backdrop-blur-xl border-t border-blue-100/60 animate-fade-in">
          <div className="p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-1">Main</div>
            <div className="grid grid-cols-2 gap-2">
              {categories.main.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <Button
                    key={item.id}
                    variant={isActive ? "default" : "ghost"}
                    size="sm"
                    onClick={() => { onTabChange(item.id); setIsMobileMenuOpen(false); }}
                    className={cn(
                      "justify-start gap-2 h-10 rounded-lg",
                      isActive && "bg-blue-500 text-white",
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-sm">{item.label}</span>
                  </Button>
                );
              })}
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-1 pt-1">Support</div>
            <div className="grid grid-cols-2 gap-2">
              {[...categories.support, ...categories.account].map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <Button
                    key={item.id}
                    variant={isActive ? "default" : "ghost"}
                    size="sm"
                    onClick={() => { onTabChange(item.id); setIsMobileMenuOpen(false); }}
                    className={cn(
                      "justify-start gap-2 h-10 rounded-lg",
                      isActive && "bg-blue-500 text-white",
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-sm">{item.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navigation;
