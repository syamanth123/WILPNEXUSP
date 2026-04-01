import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Sparkles, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import MathMarkdown from '@/components/MathMarkdown';
import { api } from '@/lib/api';

interface DoubtSummaryProps {
  title: string;
  description: string;
  subject: string;
  category: string;
  doubtId?: string;
}

const DoubtSummary = ({ title, description, subject, category, doubtId }: DoubtSummaryProps) => {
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
      const data = await api<{ summary: string }>('/ai/summarize-doubt', {
        method: 'POST',
        body: JSON.stringify({ title, description, subject, category }),
      });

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
    <div className="mb-4">
      <Button
        variant="outline"
        size="sm"
        onClick={handleGenerateSummary}
        disabled={isLoading}
        className="mb-2 bg-gradient-to-r from-primary/10 to-secondary/10 border-primary/30 hover:bg-primary/20"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Generating Summary...
          </>
        ) : summary ? (
          <>
            <Sparkles className="w-4 h-4 mr-2 text-primary" />
            AI Summary
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 ml-2" />
            ) : (
              <ChevronDown className="w-4 h-4 ml-2" />
            )}
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4 mr-2 text-primary" />
            Generate AI Summary
          </>
        )}
      </Button>

      {summary && isExpanded && (
        <Card className="border-l-4 border-l-primary bg-gradient-to-r from-primary/5 to-transparent animate-fade-in">
          <CardContent className="p-4">
            <MathMarkdown>{summary}</MathMarkdown>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DoubtSummary;
