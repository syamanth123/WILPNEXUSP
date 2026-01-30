import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { X } from 'lucide-react';

interface FilterBarProps {
  selectedSubject: string;
  selectedCategory: string;
  selectedStatus: string;
  selectedSemester?: string;
  onSubjectChange: (subject: string) => void;
  onCategoryChange: (category: string) => void;
  onStatusChange: (status: string) => void;
  onSemesterChange?: (semester: string) => void;
  onClearFilters: () => void;
}

const FilterBar = ({
  selectedSubject,
  selectedCategory,
  selectedStatus,
  selectedSemester = 'All Semesters',
  onSubjectChange,
  onCategoryChange,
  onStatusChange,
  onSemesterChange,
  onClearFilters,
}: FilterBarProps) => {
  const subjects = ['All Subjects', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'English'];
  const categories = ['All Categories', 'Concept', 'Assignment', 'Exam'];
  const statuses = ['All Status', 'unanswered', 'answered', 'resolved'];
  const semesters = ['All Semesters', 'Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'];

  const hasActiveFilters = selectedSubject !== 'All Subjects' || 
                          selectedCategory !== 'All Categories' || 
                          selectedStatus !== 'All Status' ||
                          selectedSemester !== 'All Semesters';

  return (
    <div className="bg-card border-b border-border p-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center gap-4">
          <Select value={selectedSubject} onValueChange={onSubjectChange}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select subject" />
            </SelectTrigger>
            <SelectContent>
              {subjects.map((subject) => (
                <SelectItem key={subject} value={subject}>
                  {subject}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedCategory} onValueChange={onCategoryChange}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category} value={category}>
                  {category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedStatus} onValueChange={onStatusChange}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {statuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {status === 'All Status' ? 'All Status' : status.charAt(0).toUpperCase() + status.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {onSemesterChange && (
            <Select value={selectedSemester} onValueChange={onSemesterChange}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Semester" />
              </SelectTrigger>
              <SelectContent>
                {semesters.map((semester) => (
                  <SelectItem key={semester} value={semester}>
                    {semester}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {hasActiveFilters && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={onClearFilters}
              className="flex items-center space-x-1"
            >
              <X className="w-3 h-3" />
              <span>Clear Filters</span>
            </Button>
          )}
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-sm text-muted-foreground">Active filters:</span>
            {selectedSubject !== 'All Subjects' && (
              <Badge variant="secondary" className="text-xs">
                Subject: {selectedSubject}
              </Badge>
            )}
            {selectedCategory !== 'All Categories' && (
              <Badge variant="secondary" className="text-xs">
                Category: {selectedCategory}
              </Badge>
            )}
            {selectedStatus !== 'All Status' && (
              <Badge variant="secondary" className="text-xs">
                Status: {selectedStatus.charAt(0).toUpperCase() + selectedStatus.slice(1)}
              </Badge>
            )}
            {selectedSemester !== 'All Semesters' && (
              <Badge variant="secondary" className="text-xs">
                Semester: {selectedSemester}
              </Badge>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default FilterBar;