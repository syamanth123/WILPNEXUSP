import { useMemo, useState } from 'react';
import { Bot, User, Copy, Check, RotateCcw, Search, BookOpen, MessageCircleQuestion, Loader2, FileText, Video } from 'lucide-react';
import MathMarkdown from '@/components/MathMarkdown';
import type { ChatSource } from '@/types/ai-chat';
import { cn } from '@/lib/utils';

interface ChatMessageProps {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp?: Date;
  sources?: ChatSource[];
  sourceLabel?: string;
  confidenceLabel?: 'high' | 'medium' | 'low';
  fallbackUsed?: boolean;
  isError?: boolean;
  isLoading?: boolean;
  isSearchingKnowledgeBase?: boolean;
  isPostingDoubt?: boolean;
  showActions?: boolean;
  onRetry?: () => void;
  onSearchKnowledgeBase?: () => void;
  onViewReferences?: () => void;
  onPostAsDoubt?: () => void;
  onOpenVideo?: (source: ChatSource) => void;
  onOpenPdf?: (source: ChatSource) => void;
  userName?: string;
}

const ChatMessage = ({
  id,
  text,
  sender,
  timestamp,
  sources,
  sourceLabel,
  confidenceLabel,
  fallbackUsed,
  isError,
  isLoading,
  isSearchingKnowledgeBase,
  isPostingDoubt,
  showActions = true,
  onRetry,
  onSearchKnowledgeBase,
  onViewReferences,
  onPostAsDoubt,
  onOpenVideo,
  onOpenPdf,
  userName,
}: ChatMessageProps) => {
  const [copied, setCopied] = useState(false);
  const [showReferenceDetails, setShowReferenceDetails] = useState(false);

  const isAI = sender === 'ai';
  const canShowActions = isAI && !isError && !isLoading && showActions;
  const hasReferences = Array.isArray(sources) && sources.length > 0;

  const headerLabel = useMemo(() => {
    if (!isAI) return userName || 'You';
    if (isError) return 'AI Tutor Error';
    return 'Nexus AI Tutor';
  }, [isAI, isError, userName]);

  const handleCopy = () => {
    navigator.clipboard.writeText(text || '').then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {
      setCopied(false);
    });
  };

  const formatTimestamp = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const safeText = text || '';

  return (
    <div className="group px-3 py-3.5 md:px-0">
      <div className="mx-auto flex max-w-3xl items-start gap-3">
        <div
          className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
            isAI
              ? 'border border-cyan-200/70 bg-cyan-50 text-cyan-700'
              : 'border border-slate-200/80 bg-slate-100 text-slate-700'
          )}
        >
          {isAI ? (
            <Bot className="h-4 w-4" />
          ) : (
            <User className="h-4 w-4" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-xs font-semibold tracking-tight text-foreground">
              {headerLabel}
            </span>
            {timestamp && (
              <span className="text-[10px] text-muted-foreground/60">
                {timestamp.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div
            className={cn('rounded-2xl border px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
              isAI
                ? isError
                  ? 'border-red-200/70 bg-red-50/70'
                  : 'border-border/70 bg-card'
                : 'border-sky-100/90 bg-sky-50/70'
            )}
          >
            {isAI && !isError && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                {sourceLabel && (
                  <span className="rounded-full border border-border/70 bg-muted/35 px-2 py-0.5 text-muted-foreground">
                    Source: {sourceLabel}
                  </span>
                )}
                {confidenceLabel && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">
                    Confidence: {confidenceLabel}
                  </span>
                )}
                {fallbackUsed && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700">
                    Fallback answer
                  </span>
                )}
              </div>
            )}

            {isLoading ? (
              <div className="space-y-2 py-1">
                <div className="h-2.5 w-32 animate-pulse rounded-full bg-slate-200" />
                <div className="h-2.5 w-full animate-pulse rounded-full bg-slate-100" />
                <div className="h-2.5 w-4/5 animate-pulse rounded-full bg-slate-100" />
              </div>
            ) : isAI ? (
              <div className="prose prose-sm max-w-none text-sm leading-7 dark:prose-invert [&_p]:my-2 [&_ul]:my-2">
                <MathMarkdown>{safeText || '...'}</MathMarkdown>
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-sm leading-7 text-foreground">{safeText}</p>
            )}

            {isAI && hasReferences && (
              <div className="mt-3 border-t border-border/60 pt-2.5">
                <button
                  type="button"
                  onClick={() => setShowReferenceDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-muted/35 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/60"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  {showReferenceDetails ? 'Hide references' : `View references (${sources!.length})`}
                </button>

                {showReferenceDetails && (
                  <div className="mt-2.5 space-y-2">
                    {sources!.map((source, idx) => (
                      <div key={`${id}-source-${idx}`} className="rounded-xl border border-emerald-100 bg-emerald-50/45 px-3 py-2">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            <p className="truncate text-xs font-medium text-emerald-900">{source.fileName}</p>
                          </div>
                          {(source.confidenceLabel || source.sourceLabel) && (
                            <span className="text-[10px] uppercase tracking-wide text-emerald-700/80">
                              {source.confidenceLabel || source.sourceLabel}
                            </span>
                          )}
                        </div>

                        {(source.summary || source.snippet) && (
                          <p className="text-xs leading-5 text-emerald-900/90">{source.summary || source.snippet}</p>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-emerald-800/80">
                          {source.section && <span>Section: {source.section}</span>}
                          {source.chapter && <span>Chapter: {source.chapter}</span>}
                          {source.subtopic && <span>Topic: {source.subtopic}</span>}
                          {source.page && <span>Page: {source.page}</span>}
                          {typeof source.relevance === 'number' && <span>Score: {source.relevance}</span>}
                        </div>

                        {/* Clickable action chips for video and PDF sources */}
                        {onOpenVideo && source.fileType && /video|VIDEO|VIDEO_TRANSCRIPT/i.test(source.fileType) && (
                          <button
                            type="button"
                            onClick={() => onOpenVideo(source)}
                            className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-200 transition-colors"
                          >
                            <Video className="h-3 w-3" />
                            {source.page ? `Watch at ${formatTimestamp(source.page)}` : 'Open video'}
                          </button>
                        )}
                        {onOpenPdf && source.fileType && /pdf|PDF|HANDOUT/i.test(source.fileType) && (
                          <button
                            type="button"
                            onClick={() => onOpenPdf(source)}
                            className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-200 transition-colors"
                          >
                            <FileText className="h-3 w-3" />
                            {source.page ? `Page ${source.page}` : 'Open PDF'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {canShowActions && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
              {onSearchKnowledgeBase && (
                <button
                  type="button"
                  onClick={onSearchKnowledgeBase}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted/45"
                  disabled={Boolean(isSearchingKnowledgeBase)}
                  aria-label="Search Knowledge Base"
                >
                  {isSearchingKnowledgeBase ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  Search Knowledge Base
                </button>
              )}

              {(hasReferences || onViewReferences) && (
                <button
                  type="button"
                  onClick={() => {
                    if (hasReferences) {
                      setShowReferenceDetails((prev) => !prev);
                      return;
                    }

                    onViewReferences?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted/45"
                  aria-label="View References"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  View References
                </button>
              )}

              {onPostAsDoubt && (
                <button
                  type="button"
                  onClick={onPostAsDoubt}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted/45"
                  disabled={Boolean(isPostingDoubt)}
                  aria-label="Post as Doubt"
                >
                  {isPostingDoubt ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircleQuestion className="h-3.5 w-3.5" />}
                  Post as Doubt
                </button>
              )}

              {!isLoading && safeText && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted/45"
                  aria-label="Copy response"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
          )}

          {isAI && safeText && !isError && !canShowActions && (
            <div className="mt-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                title="Copy response"
              >
                {copied ? (
                  <Check className="w-3 h-3 text-green-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                  title="Retry"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          )}

          {isAI && isError && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 bg-red-100/50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry this message
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;
