import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  XCircle,
  Trophy,
  Clock,
  Flame,
  Sparkles,
  Brain,
  RotateCcw,
  Bot,
  X,
  Loader2,
  PlayCircle,
  Target,
  BookOpen,
  CircleCheck,
  CircleDashed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { QuizQuestion } from '@/data/quizData';
import { cn } from '@/lib/utils';
import MathMarkdown from '@/components/MathMarkdown';
import { useToast } from '@/hooks/use-toast';
import { getToken } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { useQuizHistory } from '@/hooks/useQuizHistory';
import { useGamification } from '@/hooks/useGamification';
import { completeAssessmentAttempt } from '@/api/assessment';

interface AssessmentQuizProps {
  questions: QuizQuestion[];
  onExit: () => void;
  workspace?: string;
  attemptId?: string;
  quizTitle?: string;
  sourceSummary?: string;
}

export function AssessmentQuiz({
  questions,
  onExit,
  workspace = 'General',
  attemptId,
  quizTitle,
  sourceSummary,
}: AssessmentQuizProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const studentName = (user as any)?.name || 'Student';
  const { saveResult } = useQuizHistory(studentName, { autoFetch: false });
  const { refresh: refreshGamification } = useGamification();

  const [started, setStarted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(new Array(questions.length).fill(null));
  const [showExplanation, setShowExplanation] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [completionTime, setCompletionTime] = useState<number | null>(null);
  const [aiReport, setAiReport] = useState<string>('');
  const [aiReportLoading, setAiReportLoading] = useState(false);
  const [activeAttemptId, setActiveAttemptId] = useState<string | undefined>(attemptId);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [resultSaved, setResultSaved] = useState<boolean | null>(null);
  const [finalizationError, setFinalizationError] = useState<string | null>(null);

  const totalQuestions = questions.length;

  const score = useMemo(() => {
    return answers.reduce((acc, answer, index) => acc + (answer === questions[index].correctIndex ? 1 : 0), 0);
  }, [answers, questions]);

  const percentage = useMemo(() => {
    if (totalQuestions === 0) return 0;
    return Math.round((score / totalQuestions) * 100);
  }, [totalQuestions, score]);

  const currentQuestion = questions[currentIndex];
  const answeredCount = useMemo(() => answers.filter((answer) => answer !== null).length, [answers]);
  const getQuestionTopic = (question: QuizQuestion): string => String((question as any)?.topic || 'General');

  const difficultyStats = useMemo(() => {
    const counts: Record<string, number> = { Easy: 0, Medium: 0, Hard: 0 };
    questions.forEach((question) => {
      const level = String(question.difficulty || 'Medium');
      if (counts[level] != null) {
        counts[level] += 1;
      } else {
        counts.Medium += 1;
      }
    });
    return counts;
  }, [questions]);

  const resetQuiz = useCallback((resetAttempt = false) => {
    setStarted(false);
    setCurrentIndex(0);
    setAnswers(new Array(questions.length).fill(null));
    setShowExplanation(false);
    setIsComplete(false);
    setStartTime(null);
    setCompletionTime(null);
    setAiReport('');
    setAiReportLoading(false);
    setIsFinalizing(false);
    setResultSaved(null);
    setFinalizationError(null);
    if (resetAttempt) {
      setActiveAttemptId(undefined);
    }
  }, [totalQuestions]);

  useEffect(() => {
    setActiveAttemptId(attemptId);
    resetQuiz(false);
  }, [attemptId, questions, resetQuiz]);

  useEffect(() => {
    if (currentIndex > Math.max(totalQuestions - 1, 0)) {
      setCurrentIndex(0);
    }
  }, [currentIndex, totalQuestions]);

  const generateAIReport = async (finalScore: number, finalPercentage: number) => {
    setAiReportLoading(true);
    setAiReport('');

    const wrongQuestions = questions
      .filter((_, index) => answers[index] !== questions[index].correctIndex)
      .map((question) => `"${question.question}" (${getQuestionTopic(question)})`);

    try {
      const prompt = `Student scored ${finalPercentage}% (${finalScore}/${questions.length}) on a ${workspace} quiz.
Wrong questions: ${wrongQuestions.join(', ') || 'None'}.
Provide a concise 100-word performance review with 2 concrete study recommendations. Use markdown.`;

      const token = getToken();
      const response = await fetch('/api/ai/tutor-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], workspace }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate AI report');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let reportText = '';

      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (!line.startsWith('data: ') || line === 'data: [DONE]') continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            const content =
              parsed.candidates?.[0]?.content?.parts?.[0]?.text
              || parsed.choices?.[0]?.delta?.content
              || '';
            reportText += content;
            setAiReport(reportText);
          } catch {
            // Ignore malformed chunks.
          }
        }
      }

      if (!reportText) {
        setAiReport('Great effort. Review incorrect questions and revisit your chapter notes to strengthen retention.');
      }
    } catch {
      setAiReport('Great effort. Revisit incorrect questions and practice one more targeted quiz on weak subtopics.');
    } finally {
      setAiReportLoading(false);
    }
  };

  const handleAnswer = (optionIndex: number) => {
    if (!currentQuestion) return;
    if (answers[currentIndex] !== null) return;
    if (isFinalizing || isComplete) return;

    const next = [...answers];
    next[currentIndex] = optionIndex;
    setAnswers(next);
    setShowExplanation(true);
  };

  const handleNext = async () => {
    if (!currentQuestion) return;
    if (answers[currentIndex] === null) return;

    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setShowExplanation(false);
      return;
    }

    if (isFinalizing) return;
    setIsFinalizing(true);
    setFinalizationError(null);
    setResultSaved(null);

    const completedAt = Date.now();
    setCompletionTime(completedAt);
    setIsComplete(true);

    const correctCount = answers.filter((answer, index) => answer === questions[index].correctIndex).length;
    const calculatedPercentage = Math.round((correctCount / questions.length) * 100);
    const recommendationLevel = calculatedPercentage >= 80 ? 'Mastery' : calculatedPercentage >= 50 ? 'Developing' : 'Gap Detected';

    void generateAIReport(correctCount, calculatedPercentage);

    try {
      const createdResult = await saveResult({
        student_name: studentName,
        workspace: workspace || 'General',
        score: correctCount,
        total_questions: questions.length,
        percentage: calculatedPercentage,
        recommendation_level: recommendationLevel,
      });

      if (activeAttemptId) {
        try {
          await completeAssessmentAttempt(activeAttemptId, {
            score: correctCount,
            total_questions: questions.length,
            percentage: calculatedPercentage,
            recommendation_level: recommendationLevel,
            quiz_result_id: createdResult?.id,
          });
        } catch (attemptError) {
          console.warn('Assessment attempt completion failed', attemptError);
        }
      }

      await refreshGamification();
      setResultSaved(true);
      toast({ title: 'Assessment complete', description: 'Results saved and XP awarded.' });
    } catch (error) {
      console.error('Error saving assessment result', error);
      setResultSaved(false);
      setFinalizationError('Quiz finished, but result persistence failed. Please retry sync later.');
      toast({
        title: 'Assessment completed',
        description: 'Quiz finished, but result persistence failed. Please retry sync later.',
        variant: 'destructive',
      });
    } finally {
      setIsFinalizing(false);
    }
  };

  const handleStartQuiz = () => {
    if (totalQuestions === 0) return;
    if (started || isComplete) return;
    setStarted(true);
    setStartTime(Date.now());
    setCompletionTime(null);
  };

  const progress = ((currentIndex + 1) / Math.max(questions.length, 1)) * 100;
  const totalTimeSeconds = completionTime && startTime ? Math.max(0, Math.round((completionTime - startTime) / 1000)) : 0;
  const minutes = Math.floor(totalTimeSeconds / 60);
  const seconds = totalTimeSeconds % 60;

  if (totalQuestions === 0) {
    return (
      <div className="max-w-3xl mx-auto animate-in fade-in duration-300">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-8 pb-8 text-center">
            <CircleDashed className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-slate-900">No Questions Available</h2>
            <p className="mt-1 text-sm text-slate-600">This quiz payload is empty. Go back and generate a new assessment.</p>
            <Button onClick={onExit} variant="outline" className="mt-4 h-10">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Assessment
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!started && !isComplete) {
    return (
      <div className="max-w-3xl mx-auto animate-in fade-in duration-300">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="border-b border-slate-100 bg-slate-50/70">
            <CardTitle className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <PlayCircle className="w-5 h-5 text-sky-700" />
              {quizTitle || 'Assessment Quiz'}
            </CardTitle>
            <CardDescription className="text-sm text-slate-600">
              Review scope and begin when ready. Your results will be saved automatically.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Questions</p>
                <p className="text-xl font-semibold text-slate-900 mt-1">{totalQuestions}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Workspace</p>
                <p className="text-sm font-semibold text-slate-900 mt-1 capitalize">{workspace}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Difficulty Mix</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {difficultyStats.Easy}/{difficultyStats.Medium}/{difficultyStats.Hard}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Attempt</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">{activeAttemptId ? 'Tracked' : 'Local'}</p>
              </div>
            </div>

            {sourceSummary && (
              <div className="rounded-lg border border-sky-100 bg-sky-50/70 px-3 py-2.5 text-xs text-sky-800 flex items-start gap-2">
                <BookOpen className="w-3.5 h-3.5 mt-0.5" />
                <span>{sourceSummary}</span>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-700">
              <p className="font-medium text-slate-800">Before you start</p>
              <p className="mt-1">Each question locks after one selection. Read explanations and then move to next question.</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Button variant="outline" className="h-10 sm:flex-1" onClick={onExit}>
                <ArrowLeft className="w-4 h-4 mr-2" /> Back
              </Button>
              <Button className="h-10 sm:flex-1 bg-sky-600 hover:bg-sky-700" onClick={handleStartQuiz}>
                <PlayCircle className="w-4 h-4 mr-2" /> Start Quiz
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isComplete) {
    const recommendationLevel = percentage >= 80 ? 'Mastery' : percentage >= 50 ? 'Developing' : 'Gap Detected';

    return (
      <div className="max-w-3xl mx-auto space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-8 pb-7 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-100 mb-3">
              <Trophy className="w-8 h-8 text-amber-700" />
            </div>
            <h2 className="text-3xl font-bold text-slate-900">{percentage}%</h2>
            <p className="text-sm text-slate-600 mt-1">You answered {score} out of {totalQuestions} correctly.</p>
            <div className="mt-2 flex justify-center">
              <Badge className={cn(
                'border',
                recommendationLevel === 'Mastery' && 'border-emerald-200 bg-emerald-50 text-emerald-700',
                recommendationLevel === 'Developing' && 'border-amber-200 bg-amber-50 text-amber-700',
                recommendationLevel === 'Gap Detected' && 'border-red-200 bg-red-50 text-red-700',
              )}>
                {recommendationLevel}
              </Badge>
            </div>

            {isFinalizing && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving result...
              </p>
            )}

            {resultSaved === true && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-700">
                <CircleCheck className="w-3.5 h-3.5" /> Result synced to history
              </p>
            )}

            {resultSaved === false && (
              <p className="mt-2 text-xs text-red-700">{finalizationError || 'Result sync failed.'}</p>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="border-slate-200 bg-white">
            <CardContent className="pt-4 pb-4 text-center">
              <Clock className="w-4 h-4 text-blue-600 mx-auto mb-1" />
              <p className="text-xl font-semibold text-slate-900">{minutes}:{String(seconds).padStart(2, '0')}</p>
              <p className="text-xs text-slate-500">Time Taken</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="pt-4 pb-4 text-center">
              <Flame className="w-4 h-4 text-orange-600 mx-auto mb-1" />
              <p className="text-xl font-semibold text-slate-900">{totalQuestions - score}</p>
              <p className="text-xs text-slate-500">Incorrect</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="pt-4 pb-4 text-center">
              <Target className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
              <p className="text-xl font-semibold text-slate-900">{score * 10}</p>
              <p className="text-xs text-slate-500">XP Earned</p>
            </CardContent>
          </Card>
        </div>

        <Card className="border-indigo-100 bg-white overflow-hidden">
          <div className="bg-indigo-50 px-4 py-2.5 border-b border-indigo-100 flex items-center gap-2">
            <Bot className="w-4 h-4 text-indigo-700" />
            <h3 className="text-sm font-semibold text-indigo-900">AI Performance Insight</h3>
          </div>
          <CardContent className="pt-4 pb-4">
            {aiReportLoading && !aiReport ? (
              <div className="flex items-center gap-2 text-slate-600 text-sm">
                <Sparkles className="w-4 h-4" /> Generating personalized feedback...
              </div>
            ) : (
              <div className="prose prose-slate max-w-none text-sm">
                <MathMarkdown>{aiReport}</MathMarkdown>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col sm:flex-row gap-2">
          <Button onClick={onExit} variant="outline" className="h-10 sm:flex-1">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Assessment
          </Button>
          <Button onClick={() => resetQuiz(true)} className="h-10 sm:flex-1 bg-sky-600 hover:bg-sky-700">
            <RotateCcw className="w-4 h-4 mr-2" /> Start Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onExit} className="text-slate-500 hover:text-slate-900 pl-0">
          <X className="w-4 h-4 mr-1" /> Exit
        </Button>
        <div className="text-right">
          <p className="text-xs sm:text-sm font-medium text-slate-600">
            Question {currentIndex + 1} of {totalQuestions}
          </p>
          <p className="text-[11px] text-slate-500">Answered {answeredCount}/{totalQuestions}</p>
        </div>
      </div>

      <Progress value={progress} className="h-2" />

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardContent className="pt-6 pb-6 space-y-6">
          <div className="space-y-3">
            {getQuestionTopic(currentQuestion) && (
              <Badge variant="outline" className="text-sky-700 border-sky-200 bg-sky-50">
                {getQuestionTopic(currentQuestion)}
              </Badge>
            )}
            <p className="text-xs text-slate-500">Choose one answer to reveal explanation.</p>
            <h3 className="text-xl sm:text-2xl font-semibold leading-relaxed text-slate-900">
              <MathMarkdown>{currentQuestion.question}</MathMarkdown>
            </h3>
          </div>

          <div className="space-y-2.5">
            {currentQuestion.options.map((option, index) => {
              const selected = answers[currentIndex] === index;
              const isCorrect = currentQuestion.correctIndex === index;
              const answered = answers[currentIndex] !== null;

              const tone = answered
                ? isCorrect
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                  : selected
                    ? 'border-red-500 bg-red-50 text-red-900'
                    : 'border-slate-200 opacity-70'
                : selected
                  ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-300'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50';

              return (
                <button
                  key={`${currentIndex}-${index}`}
                  type="button"
                  onClick={() => handleAnswer(index)}
                  className={cn('w-full rounded-xl border-2 px-4 py-3 text-left transition-colors flex items-start gap-3', tone, answered && 'cursor-default')}
                >
                  <div className={cn(
                    'w-7 h-7 rounded-full border flex items-center justify-center text-xs font-bold mt-0.5',
                    answered && isCorrect
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : answered && selected
                        ? 'bg-red-600 border-red-600 text-white'
                        : selected
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-white border-slate-300 text-slate-500',
                  )}>
                    {String.fromCharCode(65 + index)}
                  </div>

                  <div className="flex-1 text-base text-slate-800">
                    <MathMarkdown>{option}</MathMarkdown>
                  </div>

                  {answered && isCorrect && <CheckCircle className="w-5 h-5 text-emerald-600 mt-1" />}
                  {answered && selected && !isCorrect && <XCircle className="w-5 h-5 text-red-600 mt-1" />}
                </button>
              );
            })}
          </div>

          {showExplanation && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 animate-in fade-in duration-300">
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-1.5">
                <Brain className="w-4 h-4 text-violet-600" /> Explanation
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">
                <MathMarkdown>{currentQuestion.explanation}</MathMarkdown>
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {showExplanation && (
        <div className="flex justify-end">
          <Button onClick={handleNext} className="h-11 px-6 bg-sky-600 hover:bg-sky-700" disabled={isFinalizing}>
            {currentIndex === questions.length - 1 ? (
              <>
                {isFinalizing ? 'Finalizing...' : 'See Results'} <Trophy className="ml-2 w-4 h-4" />
              </>
            ) : (
              <>
                Next Question <ArrowRight className="ml-2 w-4 h-4" />
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
