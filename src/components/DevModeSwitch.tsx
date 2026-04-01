import { User, GraduationCap, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/auth/AuthContext";

interface DevModeSwitchProps {
  currentRole: "student" | "faculty" | "admin" | "ta";
  onRoleChange: (role: "student" | "faculty") => void;
}

const DevModeSwitch = ({ currentRole, onRoleChange }: DevModeSwitchProps) => {
  const { toast } = useToast();
  const { user, loginDemo, logout } = useAuth();

  const doLogin = async (role: "student" | "faculty") => {
    try {
      // 1) change UI role (your existing behavior)
      onRoleChange(role);

      // 2) real login -> gets token + saves to localStorage
      await loginDemo(role);

      toast({
        title: "Logged in",
        description: `Logged in as ${role}`,
      });
    } catch (e: any) {
      console.error(e);
      toast({
        title: "Login failed",
        description:
          e?.message ||
          "No demo user found in DB for this role. Insert a student/faculty row in users table.",
        variant: "destructive",
      });
    }
  };

  const doLogout = () => {
    logout();
    toast({ title: "Logged out" });
  };

  return (
    <div className="fixed bottom-4 left-4 z-50 bg-card border border-border rounded-lg shadow-lg p-2 flex items-center gap-2">
      <span className="text-xs text-muted-foreground px-2">
        Dev Mode: {user ? user.email : "Not logged in"}
      </span>

      <Button
        size="sm"
        variant={currentRole === "student" ? "default" : "outline"}
        onClick={() => doLogin("student")}
        className={cn("gap-2", currentRole === "student" && "bg-blue-600 hover:bg-blue-700")}
      >
        <User className="w-4 h-4" />
        Student
      </Button>

      <Button
        size="sm"
        variant={currentRole === "faculty" || currentRole === "ta" ? "default" : "outline"}
        onClick={() => doLogin("faculty")}
        className={cn(
          "gap-2",
          (currentRole === "faculty" || currentRole === "ta") && "bg-emerald-700 hover:bg-emerald-800",
        )}
      >
        <GraduationCap className="w-4 h-4" />
        Faculty
      </Button>

      {user ? (
        <Button size="sm" variant="ghost" onClick={doLogout} className="gap-2">
          <LogOut className="w-4 h-4" />
          Logout
        </Button>
      ) : null}
    </div>
  );
};

export default DevModeSwitch;
