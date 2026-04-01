import { 
  LayoutDashboard, 
  MessageCircleQuestion, 
  History, 
  Flag,
  GraduationCap
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/auth/AuthContext";
import { toPublicFileUrl } from "@/lib/fileUrl";

interface FacultySidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
}

const sidebarItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pending', label: 'Open Doubts', icon: MessageCircleQuestion },
  { id: 'history', label: 'My Responses', icon: History },
  { id: 'flagged', label: 'Flagged Content', icon: Flag },
];

const FacultySidebar = ({ activeSection, onSectionChange }: FacultySidebarProps) => {
  const { profile } = useProfile();
  const { user } = useAuth();

  // Resolve avatar URL from profile table OR users table (auth user)
  const resolveAvatarUrl = () => {
    const candidates = [
      profile?.avatar_url,
      (user as any)?.avatar,
    ];
    for (const raw of candidates) {
      const url = toPublicFileUrl(raw);
      if (url) return url;
    }
    return '';
  };

  const avatarUrl = resolveAvatarUrl();
  const displayName = profile?.name || (user as any)?.name || 'Faculty';
  const fallbackInitial = profile?.avatar || displayName[0] || 'F';

  return (
    <aside className="w-64 min-h-screen bg-sidebar-background border-r border-sidebar-border flex-col hidden xl:flex sticky top-0">
      {/* Header */}
      <div className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-bold text-lg text-sidebar-foreground">Faculty Portal</h1>
            <p className="text-xs text-muted-foreground">Admin Mode</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-3 px-1">Faculty Workflow</p>
        <ul className="space-y-2">
          {sidebarItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-all",
                  activeSection === item.id
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
              >
                <item.icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-sidebar-border">
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30">
          <Avatar className="w-9 h-9 ring-2 ring-blue-200 dark:ring-blue-800">
            {avatarUrl ? (
              <AvatarImage src={avatarUrl} alt={displayName} />
            ) : null}
            <AvatarFallback className="bg-blue-600 text-white text-sm font-semibold">
              {fallbackInitial}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-blue-900 dark:text-blue-100 truncate">{displayName}</p>
            <p className="text-xs text-blue-600/70 dark:text-blue-400/70">Faculty</p>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default FacultySidebar;
