import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import ReactMarkdown from "react-markdown";
import { api } from "@/lib/api";

interface GenerativeAISummaryProps {
  title: string;
  description: string;
  subject: string;
  category: string;
  doubtId?: string;
  responses?: string[];

  // ✅ NEW: allow parent to autosave AI summary into collaborative answer
  onGenerated?: (summaryMarkdown: string) => void;
}

const GenerativeAISummary = ({
  title,
  description,
  subject,
  category,
  doubtId,
  responses = [],
  onGenerated,
}: GenerativeAISummaryProps) => {
  const { toast } = useToast();
  const [summary, setSummary] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);

  const handleGenerateSummary = async () => {
    // if already generated -> toggle open/close
    if (summary) {
      setIsExpanded((v) => !v);
      return;
    }

    setIsLoading(true);
    try {
      const data = await api<{ summary?: string }>("/ai/summarize-doubt", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          subject,
          category,
          doubtId,
          includeResponses: responses.length > 0 || !!doubtId,
          responses,
        }),
      });

      const text = (data?.summary || "No summary returned.").trim();
      setSummary(text);
      setIsExpanded(true);

      // ✅ NEW: notify parent so it can save to DB as collaborative answer
      try {
        onGenerated?.(text);
      } catch {
        // ignore parent callback errors
      }
    } catch (error) {
      console.error("Summary error:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate summary",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mt-3">
      <Button
        variant="ghost"
        size="sm"
        onClick={handleGenerateSummary}
        disabled={isLoading}
        className="h-8 px-3 text-xs bg-gradient-to-r from-primary/10 to-secondary/10 border border-primary/20 hover:bg-primary/20 hover:border-primary/40 transition-all"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
            Generating...
          </>
        ) : summary ? (
          <>
            <Sparkles className="w-3.5 h-3.5 mr-1.5 text-primary" />
            Generative AI Summary
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 ml-1.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 ml-1.5" />
            )}
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 mr-1.5 text-primary" />
            Generative AI Summary
          </>
        )}
      </Button>

      {summary && isExpanded && (
        <div className="mt-2 p-3 rounded-lg bg-gradient-to-r from-primary/5 to-transparent border-l-2 border-l-primary animate-fade-in">
          <div className="prose prose-sm dark:prose-invert max-w-none text-foreground leading-relaxed text-sm [&>p]:mb-2 [&>p:last-child]:mb-0 [&>ul]:my-2 [&>ol]:my-2">
            <ReactMarkdown>{summary}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
};

export default GenerativeAISummary;
