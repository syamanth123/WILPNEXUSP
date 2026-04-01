import { Bot } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

const TypingIndicator = () => (
  <div className="mx-auto flex max-w-3xl animate-in fade-in slide-in-from-bottom-1 duration-300 items-start gap-3 px-1 py-2">
    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-200/70 bg-cyan-50 text-cyan-700">
      <Bot className="h-4 w-4" />
    </div>

    <div className="w-full max-w-xl rounded-2xl border border-border/70 bg-card px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-600/70 animate-[pulse-subtle_1.1s_ease-in-out_infinite]" />
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-600/70 animate-[pulse-subtle_1.1s_ease-in-out_infinite] [animation-delay:0.14s]" />
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-600/70 animate-[pulse-subtle_1.1s_ease-in-out_infinite] [animation-delay:0.28s]" />
        <span className="ml-1">AI Tutor is thinking</span>
      </div>

      <div className="space-y-1.5" aria-live="polite" aria-label="Assistant is generating a response">
        <Skeleton className="h-2.5 w-28 rounded-full bg-cyan-100/70" />
        <Skeleton className="h-2.5 w-full rounded-full" />
        <Skeleton className="h-2.5 w-4/5 rounded-full" />
      </div>
    </div>
  </div>
);

export default TypingIndicator;
