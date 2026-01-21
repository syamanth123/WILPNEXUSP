import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { 
  CheckCircle2, 
  UserPlus, 
  ShieldCheck, 
  X, 
  ChevronDown,
  Users
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// Mock TAs data
const availableTAs = [
  { id: 'ta1', name: 'Amit Kumar', avatar: 'AK' },
  { id: 'ta2', name: 'Priya Sharma', avatar: 'PS' },
  { id: 'ta3', name: 'Rahul Singh', avatar: 'RS' },
];

interface BulkActionsBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onBulkResolve: () => void;
  onBulkAssign: (taId: string, taName: string) => void;
  onBulkVerify: () => void;
}

const BulkActionsBar = ({
  selectedCount,
  onClearSelection,
  onBulkResolve,
  onBulkAssign,
  onBulkVerify,
}: BulkActionsBarProps) => {
  const { toast } = useToast();
  const [isAssigning, setIsAssigning] = useState(false);

  const handleResolve = () => {
    onBulkResolve();
    toast({
      title: "Doubts Resolved",
      description: `${selectedCount} doubt(s) marked as resolved.`,
    });
  };

  const handleAssign = (taId: string, taName: string) => {
    setIsAssigning(false);
    onBulkAssign(taId, taName);
    toast({
      title: "Doubts Assigned",
      description: `${selectedCount} doubt(s) assigned to ${taName}.`,
    });
  };

  const handleVerify = () => {
    onBulkVerify();
    toast({
      title: "Answers Verified",
      description: `Answers for ${selectedCount} doubt(s) have been verified.`,
    });
  };

  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4">
      <div className="bg-card border border-border rounded-lg shadow-lg px-4 py-3 flex items-center gap-4">
        <div className="flex items-center gap-2 text-sm text-foreground">
          <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-xs font-medium">
            {selectedCount}
          </span>
          <span>selected</span>
        </div>

        <div className="h-6 w-px bg-border" />

        {/* Mark as Resolved */}
        <Button
          variant="default"
          size="sm"
          onClick={handleResolve}
          className="bg-success hover:bg-success/90 text-success-foreground"
        >
          <CheckCircle2 className="w-4 h-4 mr-2" />
          Mark Resolved
        </Button>

        {/* Assign to TA */}
        <DropdownMenu open={isAssigning} onOpenChange={setIsAssigning}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <UserPlus className="w-4 h-4 mr-2" />
              Assign to TA
              <ChevronDown className="w-3 h-3 ml-2" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="w-48 bg-popover border-border">
            <DropdownMenuLabel className="flex items-center gap-2 text-foreground">
              <Users className="w-4 h-4" />
              Select TA
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {availableTAs.map((ta) => (
              <DropdownMenuItem
                key={ta.id}
                onClick={() => handleAssign(ta.id, ta.name)}
                className="cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-medium">
                    {ta.avatar}
                  </div>
                  <span>{ta.name}</span>
                </div>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Batch Verify */}
        <Button
          variant="outline"
          size="sm"
          onClick={handleVerify}
          className="border-success text-success hover:bg-success/10"
        >
          <ShieldCheck className="w-4 h-4 mr-2" />
          Batch Verify
        </Button>

        <div className="h-6 w-px bg-border" />

        {/* Clear Selection */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

export default BulkActionsBar;
