import { 
  LayoutDashboard, 
  MessageCircleQuestion, 
  History, 
  Flag,
  GraduationCap
} from "lucide-react";
import { cn } from "@/lib/utils";

interface FacultySidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
}

const sidebarItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pending', label: 'Pending Doubts', icon: MessageCircleQuestion },
  { id: 'history', label: 'My Responses', icon: History },
  { id: 'flagged', label: 'Flagged Content', icon: Flag },
];

const FacultySidebar = ({ activeSection, onSectionChange }: FacultySidebarProps) => {
  return (
    <aside className="w-64 min-h-screen bg-sidebar-background border-r border-sidebar-border flex flex-col">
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
        <ul className="space-y-2">
          {sidebarItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-all",
                  activeSection === item.id
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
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
        <div className="flex items-center gap-3 px-4 py-2">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-medium">
            DP
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-sidebar-foreground">Deepanshu</p>
            <p className="text-xs text-muted-foreground">Faculty</p>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default FacultySidebar;
