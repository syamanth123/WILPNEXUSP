import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import ReactMarkdown from 'react-markdown';

interface GenerativeAISummaryProps {
  title: string;
  description: string;
  subject: string;
  category: string;
  responses?: string[];
}

const SUMMARIZE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/summarize-doubt`;

const GenerativeAISummary = ({ title, description, subject, category, responses = [] }: GenerativeAISummaryProps) => {
  const { toast } = useToast();
  const [summary, setSummary] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);

  const handleGenerateSummary = async () => {
    if (summary) {
      setIsExpanded(!isExpanded);
      return;
    }

    setIsLoading(true);
    try {
      const resp = await fetch(SUMMARIZE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ 
          title, 
          description, 
          subject, 
          category,
          includeResponses: responses.length > 0,
          responses: responses.slice(0, 5) // Limit to first 5 responses
        }),
      });

      if (!resp.ok) {
        const errorData = await resp.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to generate summary');
      }

      const data = await resp.json();
      setSummary(data.summary);
      setIsExpanded(true);
    } catch (error) {
      console.error('Summary error:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to generate summary',
        variant: 'destructive',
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
          <div className="prose prose-sm dark:prose-invert max-w-none text-sm [&>p]:mb-2 [&>p:last-child]:mb-0 [&>ul]:my-2 [&>ol]:my-2">
            <ReactMarkdown>{summary}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
};

export default GenerativeAISummary;
