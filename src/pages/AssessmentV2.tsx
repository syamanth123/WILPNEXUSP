import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { AssessmentGenerator } from '@/components/AssessmentGenerator';
import { AssessmentQuiz } from '@/components/AssessmentQuiz';
import { QuizQuestion } from '@/data/quizData';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ArrowLeft,
  AlertCircle,
  BookOpen,
  ChevronRight,
  Filter,
  GraduationCap,
  History,
  Loader2,
  Medal,
  RefreshCw,
  ShieldCheck,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/auth/AuthContext';
import { useQuizHistory } from '@/hooks/useQuizHistory';
import { useLeaderboard } from '@/hooks/useGamification';
import { useToast } from '@/hooks/use-toast';
import QuizHistorySection from '@/components/QuizHistorySection';
import { listPublishedFacultyAssessments } from '@/api/assessment';
import { PublishedFacultyAssessment, PublishedFacultyAssessmentFilters } from '@/types/assessment';
import { cn } from '@/lib/utils';

interface AssessmentV2Props {
  onNavigate?: (
    page: string,
    options?: {
      replace?: boolean;
      assessmentTab?: AssessmentTab;
      returnTo?: string;
      returnAssessmentTab?: AssessmentTab;
    },
  ) => void;
  initialTab?: AssessmentTab;
}

type AssessmentTab = 'self' | 'faculty' | 'history' | 'leaderboard';

function normalizeDifficulty(value: string | undefined): 'Easy' | 'Medium' | 'Hard' {
  const normalized = String(value || '').toLowerCase().trim();
  if (normalized === 'easy') return 'Easy';
  if (normalized === 'hard') return 'Hard';
  return 'Medium';
}

function mapFacultyAssessmentToQuiz(assessment: PublishedFacultyAssessment): QuizQuestion[] {
  const sourceQuestions = Array.isArray(assessment.generated_questions)
    ? assessment.generated_questions
    : [];

  return sourceQuestions
    .filter((q) => Array.isArray(q.options) && q.options.length >= 2)
    .map((q, index) => {
      const optionCount = Array.isArray(q.options) ? q.options.length : 0;
      const correctIndexRaw = Number((q as any)?.correctIndex);
      const safeCorrectIndex = Number.isInteger(correctIndexRaw)
        && correctIndexRaw >= 0
        && correctIndexRaw < optionCount
        ? correctIndexRaw
        : 0;

      return {
        id: Date.now() + index,
        question: String((q as any)?.question || '').trim(),
        options: (q.options || []).map((option) => String(option || '').trim()),
        correctIndex: safeCorrectIndex,
        explanation: String((q as any)?.explanation || 'No explanation provided.').trim(),
        difficulty: normalizeDifficulty((q as any)?.difficulty || assessment.difficulty),
        topic: `${assessment.module} - ${assessment.topic}`,
      };
    })
    .filter((q) => q.question.length > 0);
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

export default function AssessmentV2({ onNavigate, initialTab = 'self' }: AssessmentV2Props) {
  const [activeTab, setActiveTab] = useState<AssessmentTab>(initialTab);
  const [showAdvancedFacultyFilters, setShowAdvancedFacultyFilters] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [activeQuizTitle, setActiveQuizTitle] = useState('');
  const [activeQuizWorkspace, setActiveQuizWorkspace] = useState('General');
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [activeSourceSummary, setActiveSourceSummary] = useState<string>('');

  const [allFacultyAssessments, setAllFacultyAssessments] = useState<PublishedFacultyAssessment[]>([]);
  const [visibleFacultyAssessments, setVisibleFacultyAssessments] = useState<PublishedFacultyAssessment[]>([]);
  const [facultyLoading, setFacultyLoading] = useState(false);
  const [facultyRefreshing, setFacultyRefreshing] = useState(false);
  const [facultyError, setFacultyError] = useState<string | null>(null);

  const [facultySearch, setFacultySearch] = useState('');
  const [debouncedFacultySearch, setDebouncedFacultySearch] = useState('');
  const [facultySubjectFilter, setFacultySubjectFilter] = useState('all');
  const [facultyDifficultyFilter, setFacultyDifficultyFilter] = useState('all');
  const [facultyModuleFilter, setFacultyModuleFilter] = useState('all');
  const [facultyTopicFilter, setFacultyTopicFilter] = useState('all');
  const [facultySubtopicFilter, setFacultySubtopicFilter] = useState('all');
  const [facultySortBy, setFacultySortBy] = useState<NonNullable<PublishedFacultyAssessmentFilters['sortBy']>>('latest');

  const { user } = useAuth();
  const { toast } = useToast();
  const studentName = (user as any)?.name || 'Student';
  const {
    results: quizHistory,
    loading: quizHistoryLoading,
    error: quizHistoryError,
    refetch: refetchQuizHistory,
  } = useQuizHistory(studentName);
  const {
    entries: leaderboardEntries,
    loading: leaderboardLoading,
    refresh: refreshLeaderboard,
  } = useLeaderboard(20);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedFacultySearch(facultySearch.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [facultySearch]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const filterParams = useMemo<PublishedFacultyAssessmentFilters>(() => ({
    subject: facultySubjectFilter !== 'all' ? facultySubjectFilter : undefined,
    difficulty: facultyDifficultyFilter !== 'all'
      ? facultyDifficultyFilter as 'Easy' | 'Medium' | 'Hard'
      : undefined,
    module: facultyModuleFilter !== 'all' ? facultyModuleFilter : undefined,
    topic: facultyTopicFilter !== 'all' ? facultyTopicFilter : undefined,
    subtopic: facultySubtopicFilter !== 'all' ? facultySubtopicFilter : undefined,
    q: debouncedFacultySearch || undefined,
    sortBy: facultySortBy,
  }), [
    facultySubjectFilter,
    facultyDifficultyFilter,
    facultyModuleFilter,
    facultyTopicFilter,
    facultySubtopicFilter,
    debouncedFacultySearch,
    facultySortBy,
  ]);

  const fetchCatalog = useCallback(async () => {
    const items = await listPublishedFacultyAssessments();
    setAllFacultyAssessments(items);
  }, []);

  const fetchFilteredAssessments = useCallback(async (isRefresh = false) => {
    setFacultyError(null);

    if (isRefresh) {
      setFacultyRefreshing(true);
    } else {
      setFacultyLoading(true);
    }

    try {
      const items = await listPublishedFacultyAssessments(filterParams);
      setVisibleFacultyAssessments(items);
    } catch (error: any) {
      const message = error?.message || 'Please try again in a moment.';
      setFacultyError(message);
      toast({
        title: 'Unable to load faculty assessments',
        description: message,
        variant: 'destructive',
      });
    } finally {
      if (isRefresh) {
        setFacultyRefreshing(false);
      } else {
        setFacultyLoading(false);
      }
    }
  }, [filterParams, toast]);

  const refreshAll = useCallback(async () => {
    setFacultyRefreshing(true);
    try {
      await Promise.all([
        fetchCatalog(),
        fetchFilteredAssessments(true),
        refetchQuizHistory(),
        refreshLeaderboard(),
      ]);
    } finally {
      setFacultyRefreshing(false);
    }
  }, [fetchCatalog, fetchFilteredAssessments, refetchQuizHistory, refreshLeaderboard]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    fetchFilteredAssessments(false);
  }, [fetchFilteredAssessments]);

  const subjectOptions = useMemo(() => {
    return uniqueSorted(allFacultyAssessments.map((item) => item.subject));
  }, [allFacultyAssessments]);

  const constrainedOptionPool = useMemo(() => {
    if (facultySubjectFilter === 'all') return allFacultyAssessments;
    return allFacultyAssessments.filter((item) => item.subject === facultySubjectFilter);
  }, [allFacultyAssessments, facultySubjectFilter]);

  const moduleOptions = useMemo(() => {
    return uniqueSorted(constrainedOptionPool.map((item) => item.module));
  }, [constrainedOptionPool]);

  const topicOptions = useMemo(() => {
    const pool = facultyModuleFilter === 'all'
      ? constrainedOptionPool
      : constrainedOptionPool.filter((item) => item.module === facultyModuleFilter);
    return uniqueSorted(pool.map((item) => item.topic));
  }, [constrainedOptionPool, facultyModuleFilter]);

  const subtopicOptions = useMemo(() => {
    const poolByModule = facultyModuleFilter === 'all'
      ? constrainedOptionPool
      : constrainedOptionPool.filter((item) => item.module === facultyModuleFilter);
    const poolByTopic = facultyTopicFilter === 'all'
      ? poolByModule
      : poolByModule.filter((item) => item.topic === facultyTopicFilter);
    return uniqueSorted(poolByTopic.map((item) => item.subtopic));
  }, [constrainedOptionPool, facultyModuleFilter, facultyTopicFilter]);

  const averageScore = useMemo(() => {
    if (quizHistory.length === 0) return 0;
    return Math.round(quizHistory.reduce((acc, result) => acc + result.percentage, 0) / quizHistory.length);
  }, [quizHistory]);

  const bestScore = useMemo(() => {
    if (quizHistory.length === 0) return 0;
    return Math.max(...quizHistory.map((result) => result.percentage));
  }, [quizHistory]);

  const handleStartFacultyAssessment = (assessment: PublishedFacultyAssessment) => {
    const mapped = mapFacultyAssessmentToQuiz(assessment);

    if (mapped.length === 0) {
      toast({
        title: 'Assessment unavailable',
        description: 'This faculty assessment does not have a playable question set yet.',
        variant: 'destructive',
      });
      return;
    }

    setActiveQuizTitle(assessment.title);
    setActiveQuizWorkspace(assessment.subject || 'General');
    setActiveAttemptId(null);
    setActiveSourceSummary(`${assessment.module} / ${assessment.topic} / ${assessment.subtopic}`);
    setQuestions(mapped);
  };

  const handleStartSelfAssessment = (payload: {
    questions: QuizQuestion[];
    attemptId?: string | null;
    workspace: string;
  }) => {
    setActiveQuizTitle('Student Self-Assessment');
    setActiveQuizWorkspace(payload.workspace || 'General');
    setActiveAttemptId(payload.attemptId || null);
    setActiveSourceSummary(`Generated from selected syllabus and resources in ${payload.workspace}.`);
    setQuestions(payload.questions);
  };

  const clearFacultyFilters = () => {
    setFacultySearch('');
    setDebouncedFacultySearch('');
    setFacultySubjectFilter('all');
    setFacultyDifficultyFilter('all');
    setFacultyModuleFilter('all');
    setFacultyTopicFilter('all');
    setFacultySubtopicFilter('all');
    setFacultySortBy('latest');
  };

  if (questions) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50/70 via-background to-background px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto mb-5 flex max-w-6xl items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div>
            <Button
              variant="ghost"
              onClick={() => {
                setQuestions(null);
                setActiveAttemptId(null);
              }}
              className="h-8 pl-0 text-xs text-slate-600 hover:bg-transparent hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Assessment Dashboard
            </Button>
            <h1 className="text-lg font-semibold text-slate-900 sm:text-xl">{activeQuizTitle}</h1>
          </div>
          <Badge className="border-sky-200 bg-sky-50 text-sky-700">Live Quiz</Badge>
        </div>

        <AssessmentQuiz
          workspace={activeQuizWorkspace}
          questions={questions}
          attemptId={activeAttemptId || undefined}
          quizTitle={activeQuizTitle}
          sourceSummary={activeSourceSummary}
          onExit={() => {
            setQuestions(null);
            setActiveAttemptId(null);
          }}
        />
      </div>
    );
  }

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen bg-gradient-to-b from-slate-50/70 via-background to-background px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="animate-in fade-in slide-in-from-top-2 duration-300 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 p-2 shadow-md shadow-sky-200 animate-float-3d">
                <GraduationCap className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-sky-700">WILP Nexus</p>
                <h1 className="text-lg font-semibold tracking-tight text-gradient-blue sm:text-xl">Student Assessments</h1>
                <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                  One workspace for self quizzes, faculty assessments, past results, and leaderboard tracking.
                </p>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
              onClick={refreshAll}
              disabled={facultyRefreshing}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', facultyRefreshing && 'animate-spin')} /> Refresh
            </Button>
          </div>

          <div className="mt-4 perspective-container grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {[
              { label: 'Published', value: allFacultyAssessments.length, icon: BookOpen, tone: 'border-sky-100 bg-sky-50 text-sky-700' },
              { label: 'Attempts', value: quizHistory.length, icon: Target, tone: 'border-emerald-100 bg-emerald-50 text-emerald-700' },
              { label: 'Average', value: `${averageScore}%`, icon: History, tone: 'border-amber-100 bg-amber-50 text-amber-700' },
              { label: 'Best', value: `${bestScore}%`, icon: Trophy, tone: 'border-violet-100 bg-violet-50 text-violet-700' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className={cn('card-3d stat-glow rounded-xl border p-2.5', item.tone)}>
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium tracking-wide">{item.label}</p>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <p className="mt-1.5 text-lg font-semibold">{item.value}</p>
                </div>
              );
            })}
          </div>
        </header>

        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as AssessmentTab)}>
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 md:grid-cols-4">
            <TabsTrigger value="self" className="gap-1.5 rounded-lg text-xs sm:text-sm">
              <ShieldCheck className="h-3.5 w-3.5" /> Self Assessment
            </TabsTrigger>
            <TabsTrigger value="faculty" className="gap-1.5 rounded-lg text-xs sm:text-sm">
              <BookOpen className="h-3.5 w-3.5" /> Faculty Assessments
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-1.5 rounded-lg text-xs sm:text-sm">
              <History className="h-3.5 w-3.5" /> Past Results
            </TabsTrigger>
            <TabsTrigger value="leaderboard" className="gap-1.5 rounded-lg text-xs sm:text-sm">
              <Users className="h-3.5 w-3.5" /> Leaderboard
            </TabsTrigger>
          </TabsList>

          <TabsContent value="self" className="mt-4 animate-in fade-in duration-200">
            <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/70 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-sky-700" /> Self Assessment
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Generate a focused quiz from your selected syllabus context and resources.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5">
                <AssessmentGenerator onQuizGenerated={handleStartSelfAssessment} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="faculty" className="mt-4 space-y-4 animate-in fade-in duration-200">
            <Card className="border-slate-200 bg-white shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">Faculty Assessments</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      Browse published assessments and launch instantly.
                    </CardDescription>
                  </div>
                  <Badge className="border-slate-200 bg-slate-50 text-slate-700">
                    {visibleFacultyAssessments.length} found
                  </Badge>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2 lg:col-span-2">
                    <Label className="text-[11px] uppercase tracking-wide text-slate-500">Search</Label>
                    <Input
                      value={facultySearch}
                      onChange={(e) => setFacultySearch(e.target.value)}
                      placeholder="Search by title, module, topic..."
                      className="mt-1 h-9 text-sm"
                    />
                  </div>

                  <div>
                    <Label className="text-[11px] uppercase tracking-wide text-slate-500">Subject</Label>
                    <Select
                      value={facultySubjectFilter}
                      onValueChange={(value) => {
                        setFacultySubjectFilter(value);
                        setFacultyModuleFilter('all');
                        setFacultyTopicFilter('all');
                        setFacultySubtopicFilter('all');
                      }}
                    >
                      <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Subjects</SelectItem>
                        {subjectOptions.map((subject) => (
                          <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-[11px] uppercase tracking-wide text-slate-500">Difficulty</Label>
                    <Select value={facultyDifficultyFilter} onValueChange={setFacultyDifficultyFilter}>
                      <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Difficulties</SelectItem>
                        <SelectItem value="Easy">Easy</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Hard">Hard</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 gap-1.5 px-2 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    onClick={() => setShowAdvancedFacultyFilters((prev) => !prev)}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    {showAdvancedFacultyFilters ? 'Hide advanced filters' : 'Show advanced filters'}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                    onClick={clearFacultyFilters}
                  >
                    Clear Filters
                  </Button>
                </div>

                {showAdvancedFacultyFilters && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <Label className="text-[11px] uppercase tracking-wide text-slate-500">Sort</Label>
                      <Select value={facultySortBy} onValueChange={(value) => setFacultySortBy(value as NonNullable<PublishedFacultyAssessmentFilters['sortBy']>)}>
                        <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="latest">Latest</SelectItem>
                          <SelectItem value="difficulty">Difficulty</SelectItem>
                          <SelectItem value="question_count">Question Count</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-[11px] uppercase tracking-wide text-slate-500">Module</Label>
                      <Select
                        value={facultyModuleFilter}
                        onValueChange={(value) => {
                          setFacultyModuleFilter(value);
                          setFacultyTopicFilter('all');
                          setFacultySubtopicFilter('all');
                        }}
                      >
                        <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Modules</SelectItem>
                          {moduleOptions.map((value) => (
                            <SelectItem key={value} value={value}>{value}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-[11px] uppercase tracking-wide text-slate-500">Topic</Label>
                      <Select
                        value={facultyTopicFilter}
                        onValueChange={(value) => {
                          setFacultyTopicFilter(value);
                          setFacultySubtopicFilter('all');
                        }}
                      >
                        <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Topics</SelectItem>
                          {topicOptions.map((value) => (
                            <SelectItem key={value} value={value}>{value}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-[11px] uppercase tracking-wide text-slate-500">Subtopic</Label>
                      <Select value={facultySubtopicFilter} onValueChange={setFacultySubtopicFilter}>
                        <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Subtopics</SelectItem>
                          {subtopicOptions.map((value) => (
                            <SelectItem key={value} value={value}>{value}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </CardHeader>

              <CardContent>
                {facultyLoading ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="mt-2 h-3 w-full" />
                        <div className="mt-3 grid grid-cols-2 gap-1.5">
                          <Skeleton className="h-7 w-full" />
                          <Skeleton className="h-7 w-full" />
                          <Skeleton className="h-7 w-full" />
                          <Skeleton className="h-7 w-full" />
                        </div>
                        <div className="mt-3 flex justify-end">
                          <Skeleton className="h-8 w-28" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : facultyError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
                    <AlertCircle className="mx-auto h-5 w-5 text-red-600" />
                    <p className="mt-2 text-sm font-medium text-red-700">Could not load faculty assessments</p>
                    <p className="mt-1 text-xs text-red-700/90">{facultyError}</p>
                    <Button size="sm" className="mt-3 h-8" onClick={() => fetchFilteredAssessments(true)}>
                      Retry
                    </Button>
                  </div>
                ) : visibleFacultyAssessments.length === 0 ? (
                  <div className="p-8 text-center animate-in fade-in duration-300">
                    <p className="text-sm text-slate-700">No published faculty assessments match your filters.</p>
                    <Button variant="outline" size="sm" className="mt-3" onClick={clearFacultyFilters}>
                      Reset Filters
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {visibleFacultyAssessments.map((assessment) => (
                      <div key={assessment.id} className="rounded-xl border border-slate-200 bg-white p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold leading-snug text-slate-900">{assessment.title}</h3>
                          <Badge className="border-emerald-200 bg-emerald-50 text-[11px] text-emerald-700">Published</Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">{assessment.description || 'Faculty-published assessment'}</p>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                          <div className="rounded-md bg-slate-100 px-2 py-1.5">{assessment.subject}</div>
                          <div className="rounded-md bg-slate-100 px-2 py-1.5">{assessment.difficulty}</div>
                          <div className="rounded-md bg-slate-100 px-2 py-1.5">{assessment.question_count} questions</div>
                          <div className="rounded-md bg-slate-100 px-2 py-1.5">{assessment.time_limit_minutes} min</div>
                        </div>

                        <p className="mt-2.5 text-[11px] text-slate-500">
                          {assessment.module} / {assessment.topic} / {assessment.subtopic}
                        </p>

                        <div className="mt-3 flex justify-end">
                          <Button
                            size="sm"
                            className="h-8 gap-1.5 bg-sky-600 text-xs text-white hover:bg-sky-700"
                            onClick={() => handleStartFacultyAssessment(assessment)}
                          >
                            Start Assessment <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history" className="mt-4 animate-in fade-in duration-200">
            <Card className="border-slate-200 bg-white shadow-sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">Past Results</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      Review attempts, trends, and faculty feedback without leaving assessments.
                    </CardDescription>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                    onClick={() => refetchQuizHistory()}
                    disabled={quizHistoryLoading}
                  >
                    <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', quizHistoryLoading && 'animate-spin')} /> Refresh
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <QuizHistorySection
                  results={quizHistory}
                  loading={quizHistoryLoading}
                  error={quizHistoryError}
                  onRetry={refetchQuizHistory}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="leaderboard" className="mt-4 animate-in fade-in duration-200">
            <Card className="border-slate-200 bg-white shadow-sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">Leaderboard</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      Track top learners by XP, level, and streak inside this assessment experience.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                      <Medal className="mr-1 h-3.5 w-3.5" /> Top {Math.min(leaderboardEntries.length, 20)}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 border-slate-200 text-xs text-slate-700 hover:bg-slate-100"
                      onClick={() => refreshLeaderboard()}
                      disabled={leaderboardLoading}
                    >
                      <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', leaderboardLoading && 'animate-spin')} /> Refresh
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                {leaderboardLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                        <Skeleton className="h-4 w-2/5" />
                        <Skeleton className="mt-2 h-3 w-1/3" />
                      </div>
                    ))}
                  </div>
                ) : leaderboardEntries.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-8 text-center">
                    <p className="text-sm font-medium text-slate-700">Leaderboard is empty right now</p>
                    <p className="mt-1 text-xs text-slate-500">Complete assessments to start ranking.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {leaderboardEntries.map((entry) => (
                      <div key={`${entry.user_email}-${entry.rank}`} className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 transition-colors hover:bg-slate-100/80">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">#{entry.rank} {entry.user_name || entry.user_email}</p>
                            <p className="text-xs text-slate-500">Level {entry.level} • {entry.streak_days} day streak</p>
                          </div>
                          <p className="shrink-0 text-sm font-semibold text-amber-700">{entry.total_xp} XP</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </motion.div>
  );
}