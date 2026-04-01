import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";

interface FilterBarProps {
  selectedSubject: string;
  selectedCategory: string;
  selectedStatus: string;
  onSubjectChange: (subject: string) => void;
  onCategoryChange: (category: string) => void;
  onStatusChange: (status: string) => void;
  onClearFilters: () => void;
}

const FilterBar = ({
  selectedSubject,
  selectedCategory,
  selectedStatus,
  onSubjectChange,
  onCategoryChange,
  onStatusChange,
  onClearFilters,
}: FilterBarProps) => {
  const subjects = ["Subjects", "Mathematics", "Communications"];
  const categories = ["Categories", "Concept", "Assignment", "Exam", "Project", "Lab", "Other"];
  const statuses = ["Status", "unanswered", "answered", "resolved", "faq"];

  const statusLabel = (status: string) => {
    if (status === "Status") return "All Status";
    if (status === "faq") return "FAQ";
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  const hasActiveFilters =
    selectedSubject !== "Subjects" ||
    selectedCategory !== "Categories" ||
    selectedStatus !== "Status";

  return (
    <div className="bg-white/80 backdrop-blur-sm border border-blue-100/40 rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Select value={selectedSubject} onValueChange={onSubjectChange}>
          <SelectTrigger className="w-full sm:w-[170px] h-9 rounded-lg text-sm bg-background/70">
            <SelectValue placeholder="Select subject" />
          </SelectTrigger>
          <SelectContent>
            {subjects.map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedCategory} onValueChange={onCategoryChange}>
          <SelectTrigger className="w-full sm:w-[150px] h-9 rounded-lg text-sm bg-background/70">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedStatus} onValueChange={onStatusChange}>
          <SelectTrigger className="w-full sm:w-[145px] h-9 rounded-lg text-sm bg-background/70">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {statuses.map((st) => (
              <SelectItem key={st} value={st}>
                {statusLabel(st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="gap-1.5 text-muted-foreground hover:text-foreground h-9 rounded-lg"
          >
            <X className="w-3.5 h-3.5" />
            Clear
          </Button>
        )}
      </div>

      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-border/50">
          <span className="text-xs text-muted-foreground">Active:</span>
          {selectedSubject !== "Subjects" && (
            <Badge variant="secondary" className="text-xs rounded-md gap-1">
              {selectedSubject}
              <X className="w-3 h-3 cursor-pointer" onClick={() => onSubjectChange("Subjects")} />
            </Badge>
          )}
          {selectedCategory !== "Categories" && (
            <Badge variant="secondary" className="text-xs rounded-md gap-1">
              {selectedCategory}
              <X className="w-3 h-3 cursor-pointer" onClick={() => onCategoryChange("Categories")} />
            </Badge>
          )}
          {selectedStatus !== "Status" && (
            <Badge variant="secondary" className="text-xs rounded-md gap-1">
              {statusLabel(selectedStatus)}
              <X className="w-3 h-3 cursor-pointer" onClick={() => onStatusChange("Status")} />
            </Badge>
          )}
        </div>
      )}
    </div>
  );
};

export default FilterBar;
