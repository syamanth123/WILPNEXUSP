import { User, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DevModeSwitchProps {
  currentRole: 'student' | 'faculty' | 'admin' | 'ta';
  onRoleChange: (role: 'student' | 'faculty') => void;
}

const DevModeSwitch = ({ currentRole, onRoleChange }: DevModeSwitchProps) => {
  return (
    <div className="fixed bottom-4 left-4 z-50 bg-card border border-border rounded-lg shadow-lg p-2 flex items-center gap-2">
      <span className="text-xs text-muted-foreground px-2">Dev Mode:</span>
      <Button
        size="sm"
        variant={currentRole === 'student' ? 'default' : 'outline'}
        onClick={() => onRoleChange('student')}
        className={cn(
          "gap-2",
          currentRole === 'student' && "bg-blue-600 hover:bg-blue-700"
        )}
      >
        <User className="w-4 h-4" />
        Student
      </Button>
      <Button
        size="sm"
        variant={currentRole === 'faculty' || currentRole === 'ta' ? 'default' : 'outline'}
        onClick={() => onRoleChange('faculty')}
        className={cn(
          "gap-2",
          (currentRole === 'faculty' || currentRole === 'ta') && "bg-emerald-700 hover:bg-emerald-800"
        )}
      >
        <GraduationCap className="w-4 h-4" />
        Faculty
      </Button>
    </div>
  );
};

export default DevModeSwitch;
