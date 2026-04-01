import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Trophy,
  AlertTriangle,
  Loader2,
  BarChart3,
  Target,
  Clock,
  MessageSquare,
  Link2,
  Flag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { QuizResult } from '@/hooks/useQuizHistory';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface QuizHistorySectionProps {
  results: QuizResult[];
  loading: boolean;
  error?: string | null;
  compact?: boolean;
  onRetry?: () => void;
}

const QuizHistorySection = ({ results, loading, error, compact = false, onRetry }: QuizHistorySectionProps) => {
  const [expandedFeedback, setExpandedFeedback] = useState<string | null>(null);

  const stats = useMemo(() => {
    if (results.length === 0) {
      return {
        average: 0,
        best: 0,
        latest: 0,
      };
    }

    const average = Math.round(results.reduce((sum, item) => sum + item.percentage, 0) / results.length);
    const best = Math.max(...results.map((item) => item.percentage));
    const latest = results[0]?.percentage || 0;

    return { average, best, latest };
  }, [results]);

  const trendData = useMemo(() => {
    return [...results].reverse().map((item, index) => ({
      attempt: `#${index + 1}`,
      score: item.percentage,
    }));
  }, [results]);

  if (loading) {
    return (
      <div className="space-y-2 py-1">
        {Array.from({ length: compact ? 3 : 5 }).map((_, idx) => (
          <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-3">
            <div className="flex items-center gap-2 text-slate-500">
              {idx === 0 && <Loader2 className="h-4 w-4 animate-spin" />}
              <div className="h-3 w-1/3 rounded bg-slate-200" />
            </div>
            <div className="mt-2 h-3 w-1/4 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardContent className="py-8 text-center text-red-700">
          <AlertTriangle className="w-6 h-6 mx-auto mb-2" />
          <p className="text-sm font-medium">Could not load past results</p>
          <p className="text-xs mt-1">{error}</p>
          {onRetry && (
            <Button size="sm" className="mt-3 h-8" onClick={onRetry}>
              Retry
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  if (results.length === 0) {
    return (
      <Card className="border-slate-200 bg-white">
        <CardContent className="pt-8 pb-10 text-center">
          <Trophy className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 mb-1">No Results Yet</h3>
          <p className="text-sm text-slate-600">Complete a self-assessment or faculty assessment to build your progress history.</p>
          {onRetry && (
            <Button variant="outline" size="sm" className="mt-3 h-8" onClick={onRetry}>
              Refresh Results
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-slate-200 bg-white">
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1 mb-1 text-slate-500 text-xs">
              <BarChart3 className="w-3.5 h-3.5" /> Attempts
            </div>
            <p className="text-2xl font-bold text-slate-900">{results.length}</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1 mb-1 text-slate-500 text-xs">
              <Target className="w-3.5 h-3.5" /> Average
            </div>
            <p className="text-2xl font-bold text-slate-900">{stats.average}%</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1 mb-1 text-slate-500 text-xs">
              <Trophy className="w-3.5 h-3.5 text-amber-600" /> Best
            </div>
            <p className="text-2xl font-bold text-amber-700">{stats.best}%</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1 mb-1 text-slate-500 text-xs">
              <Clock className="w-3.5 h-3.5" /> Latest
            </div>
            <p className={cn('text-2xl font-bold', stats.latest >= 80 ? 'text-emerald-700' : stats.latest >= 50 ? 'text-amber-700' : 'text-red-700')}>
              {stats.latest}%
            </p>
          </CardContent>
        </Card>
      </div>

      {!compact && trendData.length >= 2 && (
        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-900">Score Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="attempt" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}
                  formatter={(value: number) => [`${value}%`, 'Score']}
                />
                <Line type="monotone" dataKey="score" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-slate-900">Recent Attempts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {results.map((item) => {
            const hasFeedback = Array.isArray(item.feedback) && item.feedback.length > 0;
            const expanded = expandedFeedback === item.id;

            return (
              <div key={item.id} className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-white">
                  <div>
                    <p className="text-sm font-medium text-slate-900 capitalize">{item.workspace} Quiz</p>
                    <p className="text-xs text-slate-500">
                      {new Date(item.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700">{item.score}/{item.total_questions}</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-xs',
                        item.percentage >= 80
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : item.percentage >= 50
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-red-200 bg-red-50 text-red-700',
                      )}
                    >
                      {item.percentage}%
                    </Badge>
                  </div>
                </div>

                {hasFeedback && (
                  <div className="border-t border-slate-100">
                    <Button
                      variant="ghost"
                      onClick={() => setExpandedFeedback(expanded ? null : item.id)}
                      className="h-auto w-full justify-between rounded-none px-3 py-2 text-left"
                    >
                      <div className="flex items-center gap-2 text-xs text-blue-700">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Faculty Feedback ({item.feedback!.length})
                      </div>
                      {expanded ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
                    </Button>

                    {expanded && (
                      <div className="px-3 pb-3 space-y-2 bg-slate-50/60">
                        {item.feedback!.map((feedback) => (
                          <div key={feedback.id} className="rounded-md border border-blue-100 bg-blue-50/70 p-2.5">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-semibold text-blue-900">{feedback.faculty_name}</span>
                              {feedback.flag && (
                                <Badge className="text-[10px] bg-amber-100 text-amber-700 border-amber-200">
                                  <Flag className="w-2.5 h-2.5 mr-0.5" /> {feedback.flag}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-slate-700 whitespace-pre-wrap">{feedback.feedback_text}</p>

                            {feedback.resources && (
                              <div className="mt-2">
                                <p className="text-[11px] font-medium text-blue-700 flex items-center gap-1">
                                  <Link2 className="w-3 h-3" /> Resources
                                </p>
                                {feedback.resources
                                  .split('\n')
                                  .map((line) => line.trim())
                                  .filter(Boolean)
                                  .map((line, index) => (
                                    <a
                                      key={`${feedback.id}-resource-${index}`}
                                      href={line.startsWith('http') ? line : undefined}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="block text-[11px] text-blue-700 hover:underline truncate"
                                    >
                                      {line}
                                    </a>
                                  ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
};

export default QuizHistorySection;
