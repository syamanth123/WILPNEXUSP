import { FileText, BookOpen } from 'lucide-react';
import type { ChatSource } from '@/types/ai-chat';

interface SourceChipsProps {
  sources: ChatSource[];
}

const relevanceColor: Record<string, string> = {
  high: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  low: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
};

const SourceChips = ({ sources }: SourceChipsProps) => {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-2 pt-2 border-t border-border/40">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5 flex items-center gap-1">
        <BookOpen className="w-3 h-3" />
        Sources
      </p>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((src, i) => (
          <span
            key={i}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border border-border/30 ${
              relevanceColor[src.relevance || 'low']
            }`}
          >
            <FileText className="w-3 h-3 shrink-0 opacity-70" />
            <span className="truncate max-w-[140px]">{src.fileName}</span>
            {src.chapter && (
              <span className="opacity-60 text-[10px]">· {src.chapter}</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
};

export default SourceChips;
