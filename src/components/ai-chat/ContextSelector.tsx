import { Loader2 } from 'lucide-react';
import type { TutorContext } from '@/types/ai-chat';

interface ContextSelectorProps {
  tutorContext: TutorContext | null;
  selectedSubject: number | undefined;
  onSubjectChange: (subjectId: number | undefined) => void;
  chapter: string;
  onChapterChange: (ch: string) => void;
  subtopic: string;
  onSubtopicChange: (st: string) => void;
  loading?: boolean;
}

const ContextSelector = ({
  tutorContext,
  selectedSubject,
  onSubjectChange,
  chapter,
  onChapterChange,
  subtopic,
  onSubtopicChange,
  loading,
}: ContextSelectorProps) => {
  return (
    <div className="flex items-center gap-2 flex-wrap text-xs">
      {/* Subject dropdown */}
      <select
        value={selectedSubject ?? ''}
        onChange={(e) =>
          onSubjectChange(e.target.value ? Number(e.target.value) : undefined)
        }
        className="h-7 px-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/50 text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-blue-300/50 dark:focus:ring-blue-700/50 transition-colors"
      >
        <option value="">All Subjects</option>
        {tutorContext?.subjects.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      {/* Chapter input */}
      <input
        type="text"
        value={chapter}
        onChange={(e) => onChapterChange(e.target.value)}
        placeholder="Chapter (optional)"
        className="h-7 w-32 px-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/50 text-foreground text-xs placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-blue-300/50 dark:focus:ring-blue-700/50 transition-colors"
      />

      {/* Subtopic input */}
      <input
        type="text"
        value={subtopic}
        onChange={(e) => onSubtopicChange(e.target.value)}
        placeholder="Subtopic (optional)"
        className="h-7 w-32 px-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/50 text-foreground text-xs placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-blue-300/50 dark:focus:ring-blue-700/50 transition-colors"
      />

      {loading && (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
      )}
    </div>
  );
};

export default ContextSelector;
