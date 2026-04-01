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
  Users,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// Mock TAs data (can later come from DB)
const availableTAs = [
  { id: "ta1", name: "Amit Kumar", avatar: "AK" },
  { id: "ta2", name: "Priya Sharma", avatar: "PS" },
  { id: "ta3", name: "Rahul Singh", avatar: "RS" },
];

interface BulkActionsBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onBulkResolve: () => Promise<void> | void;
  onBulkAssign: (taId: string, taName: string) => Promise<void> | void;
  onBulkVerify: () => Promise<void> | void;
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
  const [isProcessing, setIsProcessing] = useState(false);

  if (selectedCount === 0) return null;

  const safeAction = async (action: () => Promise<void> | void, successMsg: string) => {
    try {
      setIsProcessing(true);
      await action();
      toast({
        title: "Success",
        description: successMsg,
      });
    } catch (e: any) {
      toast({
        title: "Error",
        description: e?.message || "Operation failed.",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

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
          disabled={isProcessing}
          onClick={() =>
            safeAction(
              onBulkResolve,
              `${selectedCount} doubt(s) marked as resolved.`,
            )
          }
          className="bg-success hover:bg-success/90 text-success-foreground"
        >
          {isProcessing ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mr-2" />
          )}
          Mark Resolved
        </Button>

        {/* Assign to TA */}
        <DropdownMenu open={isAssigning} onOpenChange={setIsAssigning}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={isProcessing}>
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
                onClick={() =>
                  safeAction(
                    () => onBulkAssign(ta.id, ta.name),
                    `${selectedCount} doubt(s) assigned to ${ta.name}.`,
                  )
                }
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
          disabled={isProcessing}
          onClick={() =>
            safeAction(
              onBulkVerify,
              `Answers for ${selectedCount} doubt(s) verified.`,
            )
          }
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
          disabled={isProcessing}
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
