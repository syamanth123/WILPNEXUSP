import { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Sparkles, ArrowLeft, ArrowRight, CheckCircle, XCircle, Trophy, BookOpen, AlertTriangle, Loader2, Brain, Bot, History, Medal, FileText, Video, Presentation, ListTree, GraduationCap, ChevronDown, ChevronUp, BookMarked } from 'lucide-react';
import { cn } from '@/lib/utils';
import { mathematicsQuiz, communicationQuiz, QuizQuestion } from '@/data/quizData';
import { useQuizHistory } from '@/hooks/useQuizHistory';
import { useAuth } from '@/auth/AuthContext';
import { api, getToken } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { useKnowledgeBase, KnowledgeBaseItem } from '@/hooks/useKnowledgeBase';
import { TopicSelectionTab } from '@/components/TopicSelectionTab';
import QuizHistorySection from '@/components/QuizHistorySection';
import { Checkbox } from '@/components/ui/checkbox';
import MathMarkdown from '@/components/MathMarkdown';

interface SyllabusModule {
  name: string;
  topics: string[];
}

interface Chapter {
  id: string;
  title: string;
  subtopics?: Subtopic[];
}

interface Subtopic {
  id: string;
  title: string;
}

interface SyllabusData {
  id: string;
  title: string;
  syllabus_modules: {
    courseName?: string;
    markComponents?: { component: string; weightage: string }[];
    textbooks?: { title: string; author: string; edition?: string }[];
    referenceBooks?: { title: string; author: string }[];
    modules: SyllabusModule[];
  } | null;
  chapters?: string;
}

interface AssessmentProps {
  onNavigate: (page: string) => void;
  workspace?: 'mathematics' | 'communication' | null;
}

type Phase = 'landing' | 'loading' | 'quiz' | 'results';

const FILE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  ppt: Presentation,
  video: Video,
  lecture_notes: FileText,
  book: BookOpen,
};

const Assessment = ({ onNavigate, workspace }: AssessmentProps) => {
  const [phase, setPhase] = useState<Phase>('landing');
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(Array(12).fill(null));
  const [selected, setSelected] = useState<string>("");
  const [aiQuestions, setAiQuestions] = useState<QuizQuestion[] | null>(null);
  const [selectedKbIds, setSelectedKbIds] = useState<string[]>([]);
  const { items: kbItems, loading: kbLoading } = useKnowledgeBase(workspace || null);
  const { user } = useAuth();
  const { toast } = useToast();
  const studentName = (user as any)?.name || 'Student';
  const { saveResult, results: quizHistory, loading: quizHistoryLoading } = useQuizHistory(studentName);
  const [showHistory, setShowHistory] = useState(false);
  const [difficulty, setDifficulty] = useState<string>('mixed');
  const [questionCount, setQuestionCount] = useState<number>(12);
  
  // Landing page section expansion states
  const [expandKb, setExpandKb] = useState(true);
  const [expandTopics, setExpandTopics] = useState(true);
  const [expandChapters, setExpandChapters] = useState(true);
  const [expandSettings, setExpandSettings] = useState(true);

  // Extraction/Chapter-Subtopic Selector state
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [selectedSubtopicIds, setSelectedSubtopicIds] = useState<string[]>([]);
  const [parsedChapters, setParsedChapters] = useState<Chapter[]>([]);
  const [validationError, setValidationError] = useState<string>('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationStatus, setValidationStatus] = useState<'valid' | 'invalid' | 'idle'>('idle');

  // Inline AI Study Report state
  const [aiReport, setAiReport] = useState<string>('');
  const [aiReportLoading, setAiReportLoading] = useState(false);
  const [showAiReport, setShowAiReport] = useState(false);

  // Syllabus modules & topic selection
  const [syllabusData, setSyllabusData] = useState<SyllabusData[]>([]);
  const [syllabusLoading, setSyllabusLoading] = useState(true);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [expandedModules, setExpandedModules] = useState<string[]>([]);

  // Fetch syllabus modules from handouts
  useEffect(() => {
    const parseChaptersToModules = (chapters: string): SyllabusModule[] => {
      if (!chapters) return [];
      const lines = chapters.split('\n').filter(l => l.trim());
      const modules: SyllabusModule[] = [];
      let currentModule: SyllabusModule | null = null;

      for (const line of lines) {
        const trimmed = line.trim();
        // Check if it's a module header (Module X, Chapter X, Unit X, etc.)
        const moduleMatch = trimmed.match(/^(module|chapter|unit|section|part|week)\s+[\dxvi-]+[\s:]*(.+?)$/i);
        if (moduleMatch) {
          if (currentModule && currentModule.topics.length > 0) {
            modules.push(currentModule);
          }
          currentModule = {
            name: trimmed,
            topics: [],
          };
        } else if (currentModule && trimmed) {
          // Add as topic to current module
          currentModule.topics.push(trimmed);
        }
      }
      // Push last module if exists
      if (currentModule && currentModule.topics.length > 0) {
        modules.push(currentModule);
      }
      return modules;
    };

    const fetchSyllabus = async () => {
      setSyllabusLoading(true);
      try {
        const qs = workspace ? `?workspace=${workspace}` : '';
        const data = await api<any[]>(`/knowledge-base/syllabus-modules${qs}`);
        
        if (!data || data.length === 0) {
          setSyllabusData([]);
          setSyllabusLoading(false);
          return;
        }

        // Process each handout and parse modules
        const processedData: SyllabusData[] = data.map((item: any) => {
          let modules: SyllabusModule[] = [];

          // Try to get modules from syllabus_modules field
          if (item.syllabus_modules) {
            try {
              const parsed = typeof item.syllabus_modules === 'string'
                ? JSON.parse(item.syllabus_modules)
                : item.syllabus_modules;
              
              if (parsed?.modules && Array.isArray(parsed.modules)) {
                modules = parsed.modules;
              } else if (parsed?.modules) {
                modules = Object.values(parsed.modules) as SyllabusModule[];
              }
            } catch (e) {
              console.warn('Could not parse syllabus_modules:', e);
            }
          }

          // Fallback: extract modules from chapters
          if (modules.length === 0 && item.chapters) {
            modules = parseChaptersToModules(item.chapters);
          }

          return {
            id: item.id,
            title: item.title,
            syllabus_modules: modules.length > 0 ? { modules } : null,
          };
        });

        setSyllabusData(processedData);
      } catch (err) {
        console.error('Error fetching syllabus modules:', err);
        setSyllabusData([]);
      }
      setSyllabusLoading(false);
    };
    
    fetchSyllabus();
  }, [workspace, kbItems]);

  // Collect all modules from all handouts
  const allModules: SyllabusModule[] = syllabusData.flatMap(
    (s) => s.syllabus_modules?.modules || [],
  );

  // Collect all unique topics
  const allTopics: string[] = allModules.flatMap((m) => m.topics || []);

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  };

  const toggleModule = (moduleName: string) => {
    setExpandedModules((prev) =>
      prev.includes(moduleName) ? prev.filter((m) => m !== moduleName) : [...prev, moduleName],
    );
  };

  const selectAllTopicsInModule = (mod: SyllabusModule) => {
    const modTopics = mod.topics || [];
    const allSelected = modTopics.every((t) => selectedTopics.includes(t));
    if (allSelected) {
      setSelectedTopics((prev) => prev.filter((t) => !modTopics.includes(t)));
    } else {
      setSelectedTopics((prev) => [...new Set([...prev, ...modTopics])]);
    }
  };

  const selectAllTopics = () => {
    if (selectedTopics.length === allTopics.length) {
      setSelectedTopics([]);
    } else {
      setSelectedTopics([...new Set(allTopics)]);
    }
  };

  const isMath = workspace === 'mathematics';
  const questions: QuizQuestion[] = aiQuestions || (isMath ? mathematicsQuiz : communicationQuiz) || [];
  const getQuestionTopic = (question: QuizQuestion): string => String((question as any)?.topic || 'General');

  // Generate inline AI Study Report using streaming
  const generateInlineAIReport = useCallback(async () => {
    if (aiReportLoading || !questions.length) return;
    setAiReportLoading(true);
    setAiReport('');
    setShowAiReport(true);

    const score = answers.slice(0, questions.length).reduce<number>(
      (s, a, i) => s + (a === questions[i]?.correctIndex ? 1 : 0),
      0
    );
    const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
    const wrongQs = questions
      .filter((q, i) => answers[i] !== q.correctIndex)
      .map(q => `"${q.question}" (Topic: ${getQuestionTopic(q)}, Difficulty: ${q.difficulty})`);
    const correctQs = questions
      .filter((q, i) => answers[i] === q.correctIndex)
      .map(q => `"${q.question}" (Topic: ${getQuestionTopic(q)}, Difficulty: ${q.difficulty})`);
    const level = pct >= 80 ? 'Mastery' : pct >= 50 ? 'Developing' : 'Gap Detected';

    const prompt = `You are an academic report generator. A student just completed a ${isMath ? 'Mathematics' : 'Communication'} quiz and scored ${pct}% (${score}/${questions.length}).

Performance Level: ${level}

Questions I got WRONG:
${wrongQs.length > 0 ? wrongQs.map((q, i) => `${i + 1}. ${q}`).join('\n') : 'None — perfect score!'}

Questions I got RIGHT:
${correctQs.slice(0, 5).map((q, i) => `${i + 1}. ${q}`).join('\n')}${correctQs.length > 5 ? `\n... and ${correctQs.length - 5} more` : ''}

Generate a COMPREHENSIVE AI Study Report with:
1. **Performance Summary** — one paragraph analyzing overall performance
2. **Weak Areas Identified** — bullet list of specific topics to review with explanations  
3. **Strong Areas** — topics where student performed well
4. **Detailed Study Plan** — prioritized action items with estimated time
5. **Practice Exercises** — 2-3 specific practice problems for each weak area
6. **Tips for Improvement** — concrete strategies to improve understanding
7. **Next Steps** — what to do immediately after this assessment

Use markdown formatting. Be detailed and actionable. Include specific examples.`;

    try {
      const token = getToken();
      const resp = await fetch('/api/ai/tutor-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: prompt }],
          workspace: isMath ? 'mathematics' : 'communication',
        }),
      });

      if (!resp.ok || !resp.body) throw new Error('Stream failed');
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let report = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const tk =
              parsed?.candidates?.[0]?.content?.parts?.[0]?.text ??
              parsed?.choices?.[0]?.delta?.content ??
              '';
            if (tk) {
              report += tk;
              setAiReport(report);
            }
          } catch { /* ignore */ }
        }
      }
      if (!report) setAiReport('Great effort! Review the questions above and try again.');
    } catch {
      setAiReport('Could not generate AI report. Please try again or check your connection.');
    } finally {
      setAiReportLoading(false);
    }
  }, [answers, questions, workspace, aiReportLoading]);

  // Filter only parsed/ready KB items
  const readyKbItems = kbItems.filter(
    (item) => item.parse_status === 'completed' || item.parsed_content || item.transcript,
  );
  const parsingItems = kbItems.filter((item) => item.parse_status === 'parsing');

  // Filter only approved extractions
  const approvedKbItems = kbItems.filter(
    (item) => (item as any)?.extraction_status === 'approved'
  );
  const primaryHandout = kbItems.find((item) => item.is_primary_handout);

  // Parse chapters structure from primary or selected approved file
  const parseChaptersStructure = (chaptersStructureJson: string | null | undefined): Chapter[] => {
    if (!chaptersStructureJson) return [];
    try {
      const parsed = typeof chaptersStructureJson === 'string' 
        ? JSON.parse(chaptersStructureJson) 
        : chaptersStructureJson;
      if (Array.isArray(parsed.chapters)) {
        return parsed.chapters.map((ch: any) => ({
          id: ch.id || ch.title?.toLowerCase().replace(/\s+/g, '_') || '',
          title: ch.title || '',
          subtopics: Array.isArray(ch.subtopics) ? ch.subtopics.map((st: any) => ({
            id: st.id || st.title?.toLowerCase().replace(/\s+/g, '_') || '',
            title: st.title || '',
          })) : [],
        }));
      }
    } catch (e) {
      console.warn('Could not parse chapters structure:', e);
    }
    return [];
  };

  // Update parsed chapters when primary handout changes
  useEffect(() => {
    if (primaryHandout?.chapters_structure) {
      const chapters = parseChaptersStructure(primaryHandout.chapters_structure);
      setParsedChapters(chapters);
      // Reset chapter/subtopic selection when primary changes
      setSelectedChapterId('');
      setSelectedSubtopicIds([]);
      setValidationStatus('idle');
      setValidationError('');
    }
  }, [primaryHandout]);

  const toggleKbItem = (id: string) => {
    setSelectedKbIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllKb = () => {
    if (selectedKbIds.length === readyKbItems.length) {
      setSelectedKbIds([]);
    } else {
      setSelectedKbIds(readyKbItems.map((item) => item.id));
    }
  };

  const getFileIcon = (type: string) => {
    const Icon = FILE_ICON_MAP[type] || FileText;
    return <Icon className="w-4 h-4" />;
  };

  // Handler: Toggle subtopic selection
  const toggleSubtopic = (subtopicId: string) => {
    setSelectedSubtopicIds((prev) =>
      prev.includes(subtopicId)
        ? prev.filter((id) => id !== subtopicId)
        : [...prev, subtopicId]
    );
    setValidationStatus('idle');
    setValidationError('');
  };

  // Handler: Validate chapter/subtopic selection
  const handleValidateSelection = async () => {
    if (!primaryHandout) {
      setValidationError('No syllabus authority file found. Faculty must mark a primary handout.');
      setValidationStatus('invalid');
      return;
    }

    if (!selectedChapterId) {
      setValidationError('Please select a chapter.');
      setValidationStatus('invalid');
      return;
    }

    if (selectedSubtopicIds.length === 0) {
      setValidationError('Please select at least one subtopic.');
      setValidationStatus('invalid');
      return;
    }

    setIsValidating(true);
    setValidationError('');

    try {
      const response = await api<{ valid: boolean; error?: string; details?: any }>(
        '/knowledge-base/validate-selection',
        {
          method: 'POST',
          body: JSON.stringify({
            fileId: primaryHandout.id,
            chapterId: selectedChapterId,
            subtopicId: selectedSubtopicIds[0] || undefined,
            workspaceId: workspace || 'mathematics',
          }),
        }
      );

      if (response.valid) {
        setValidationStatus('valid');
        setValidationError('');
      } else {
        setValidationStatus('invalid');
        setValidationError(response.error || 'Selection validation failed. Please try different topics.');
      }
    } catch (error: any) {
      setValidationStatus('invalid');
      setValidationError(error?.message || 'Validation failed. Please try again.');
      console.error('Validation error:', error);
    } finally {
      setIsValidating(false);
    }
  };

  const handleGenerate = async () => {
    if (readyKbItems.length === 0) {
      toast({
        title: 'No Knowledge Base Materials',
        description: 'Your faculty has not uploaded any materials yet. Please ask them to upload course materials first.',
        variant: 'destructive',
      });
      return;
    }

    // If primary handout exists with chapters, require validation
    if (primaryHandout && parsedChapters.length > 0) {
      if (validationStatus !== 'valid') {
        toast({
          title: 'Selection Not Validated',
          description: 'Please select and validate a chapter and subtopic from the syllabus before generating a quiz.',
          variant: 'destructive',
        });
        return;
      }
    }

    setPhase('loading');

    try {
      const requestBody: any = {
        workspace: workspace || 'mathematics',
        selectedKbIds: selectedKbIds.length > 0 ? selectedKbIds : undefined,
        selectedTopics: selectedTopics.length > 0 ? selectedTopics : undefined,
        difficulty,
        questionCount,
      };

      const data = await api<{ questions: QuizQuestion[] | null; error?: string }>('/ai/generate-quiz', {
        method: 'POST',
        body: JSON.stringify(requestBody),
      });

      if (data?.questions && Array.isArray(data.questions)) {
        setAiQuestions(data.questions);
        setAnswers(Array(data.questions.length).fill(null));
        setCurrentQ(0);
        setSelected("");
        setPhase('quiz');
        return;
      } else {
        toast({ title: 'Notice', description: 'AI could not generate questions. Using standard quiz.', variant: 'default' });
      }
    } catch (err: any) {
      console.error('Quiz generation error:', err);
      toast({
        title: 'AI Generation Issue',
        description: 'Falling back to standard quiz. ' + (err?.message || ''),
        variant: 'destructive',
      });
    }

    // Fallback to standard questions only if AI fails
    setAiQuestions(null);
    const fallbackQuestions = isMath ? mathematicsQuiz : communicationQuiz;
    setAnswers(Array(fallbackQuestions.length).fill(null));
    setCurrentQ(0);
    setSelected("");
    setTimeout(() => setPhase('quiz'), 2000);
  };

  const handleSelect = (val: string) => {
    setSelected(val);
    const updated = [...answers];
    updated[currentQ] = parseInt(val);
    setAnswers(updated);
  };

  const handleNext = () => {
    if (currentQ < questions.length - 1) {
      const nextQ = currentQ + 1;
      setCurrentQ(nextQ);
      setSelected(answers[nextQ] !== null ? String(answers[nextQ]) : "");
    }
  };

  const handlePrev = () => {
    if (currentQ > 0) {
      const prevQ = currentQ - 1;
      setCurrentQ(prevQ);
      setSelected(answers[prevQ] !== null ? String(answers[prevQ]) : "");
    }
  };

  const handleSubmit = async () => {
    const totalQ = questions.length;
    if (totalQ === 0) return;
    const s = answers.slice(0, totalQ).reduce<number>((acc, a, i) => acc + (a === questions[i]?.correctIndex ? 1 : 0), 0);
    const p = Math.round((s / totalQ) * 100);
    const pctThreshold80 = Math.round(totalQ * 0.8);
    const pctThreshold50 = Math.round(totalQ * 0.5);
    const level = s >= pctThreshold80 ? 'Mastery' : s >= pctThreshold50 ? 'Developing' : 'Gap Detected';
    try {
      await saveResult({
        student_name: studentName,
        workspace: workspace || 'mathematics',
        score: s,
        total_questions: totalQ,
        percentage: p,
        recommendation_level: level,
      });
    } catch (err) {
      toast({ title: 'Error saving result', description: 'Your quiz score could not be saved. Please try again.', variant: 'destructive' });
    }
    setSelected("");
    setPhase('results');
  };

  const score = answers.slice(0, questions.length).reduce<number>((s, a, i) => s + (a === questions[i]?.correctIndex ? 1 : 0), 0);
  const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;

  const getRecommendation = () => {
    if (pct >= 80) return { level: 'Mastery', icon: Trophy, color: 'text-success', bg: 'bg-emerald-50 border-emerald-200', text: 'Excellent command of advanced topics. You are ready for the final assignment.' };
    if (pct >= 50) return { level: 'Developing', icon: BookOpen, color: 'text-amber-600', bg: 'bg-amber-50 border-amber-200', text: 'Strong fundamentals, but you struggled with some questions. Recommendation: Review the verified faculty examples on those concepts.' };
    return { level: 'Gap Detected', icon: AlertTriangle, color: 'text-destructive', bg: 'bg-red-50 border-red-200', text: "Let's strengthen these core concepts before moving forward. Recommendation: Ask the Nexus Copilot to break down the fundamental theories step-by-step." };
  };

  // ─── LANDING ───
  if (phase === 'landing') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-white">
        <div className="mx-auto p-6 pt-8 max-w-2xl">
          <Button variant="ghost" size="sm" onClick={() => onNavigate('home')} className="mb-6 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back
          </Button>

          {/* Header Card */}
          <Card className="border border-blue-100/60 shadow-sm bg-white mb-6">
            <CardContent className="pt-6 pb-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <div className="flex-1">
                  <h1 className="text-2xl font-bold text-foreground mb-1">Assessment</h1>
                  <p className="text-sm text-muted-foreground">
                    AI-powered quiz generated from your faculty's knowledge base
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Main Content */}
          <div className="space-y-4">
            {/* Section 1: Knowledge Base Materials */}
            <Card className="border border-blue-100/60 shadow-sm bg-white overflow-hidden">
              <button
                onClick={() => setExpandKb(!expandKb)}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-blue-50/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                  <div className="text-left">
                    <h2 className="font-semibold text-foreground">Knowledge Base Materials</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {selectedKbIds.length > 0 ? `${selectedKbIds.length} selected` : 'Select materials for quiz'}
                    </p>
                  </div>
                </div>
                <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform", expandKb && "rotate-180")} />
              </button>

              {expandKb && (
                <>
                  <div className="border-t border-blue-100/60 px-6 py-4">
                    {kbLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-5 h-5 animate-spin text-blue-600 mr-2" />
                        <span className="text-sm text-muted-foreground">Loading materials...</span>
                      </div>
                    ) : readyKbItems.length === 0 ? (
                      <div className="border-2 border-dashed border-amber-200 rounded-xl p-6 text-center bg-amber-50/50">
                        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                        <p className="text-sm text-amber-700 font-medium">No materials available yet</p>
                        <p className="text-xs text-amber-600 mt-1">
                          {parsingItems.length > 0
                            ? `${parsingItems.length} file(s) being processed. Please wait...`
                            : 'Your faculty needs to upload course materials first.'}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold text-muted-foreground uppercase">
                            {readyKbItems.length} Material{readyKbItems.length !== 1 ? 's' : ''}
                          </span>
                          {readyKbItems.length > 0 && (
                            <Button variant="ghost" size="sm" onClick={selectAllKb} className="text-xs text-blue-600 hover:text-blue-700 h-auto px-2 py-1">
                              {selectedKbIds.length === readyKbItems.length ? 'Deselect All' : 'Select All'}
                            </Button>
                          )}
                        </div>
                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                          {readyKbItems.map((item) => {
                            const isSelected = selectedKbIds.includes(item.id);
                            return (
                              <label key={item.id} className={cn(
                                'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all',
                                isSelected ? 'border-blue-300 bg-blue-50/80' : 'border-border/60 hover:border-blue-200 hover:bg-blue-50/30',
                              )}>
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleKbItem(item.id)}
                                  className="data-[state=checked]:bg-blue-600"
                                />
                                <div className={cn(
                                  'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                                  isSelected ? 'bg-blue-100 text-blue-700' : 'bg-muted text-muted-foreground',
                                )}>
                                  {getFileIcon(item.file_type)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                                  <p className="text-xs text-muted-foreground truncate">{item.file_type}</p>
                                </div>
                              </label>
                            );
                          })}
                          {parsingItems.length > 0 && (
                            <div className="flex items-center gap-2 p-3 rounded-lg border border-amber-200 bg-amber-50/50 text-xs">
                              <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
                              <span className="text-amber-700">{parsingItems.length} file(s) processing...</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </Card>

            {/* Section 2: Handout Topics */}
            {(syllabusLoading || allModules.length > 0) && (
              <Card className="border border-blue-100/60 shadow-sm bg-white overflow-hidden">
                <button
                  onClick={() => setExpandTopics(!expandTopics)}
                  className="w-full px-6 py-4 flex items-center justify-between hover:bg-blue-50/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <ListTree className="w-5 h-5 text-violet-600" />
                    <div className="text-left">
                      <h2 className="font-semibold text-foreground">Handout Topics</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {syllabusLoading
                          ? 'Loading topics from handouts...'
                          : selectedTopics.length > 0
                          ? `${selectedTopics.length} selected`
                          : 'Select topics to focus on'}
                      </p>
                    </div>
                  </div>
                  <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform", expandTopics && "rotate-180")} />
                </button>

                {expandTopics && (
                  <div className="border-t border-blue-100/60 px-6 py-4">
                    {syllabusLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-5 h-5 animate-spin text-violet-600 mr-2" />
                        <span className="text-sm text-muted-foreground">Extracting topics from handouts...</span>
                      </div>
                    ) : allModules.length === 0 ? (
                      <div className="border-2 border-dashed border-violet-200 rounded-xl p-6 text-center bg-violet-50/50">
                        <ListTree className="w-8 h-8 text-violet-400 mx-auto mb-2" />
                        <p className="text-sm text-violet-700 font-medium">No topics found</p>
                        <p className="text-xs text-violet-600 mt-1">
                          Faculty needs to upload a course handout with modules for topics to appear here.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold text-muted-foreground uppercase">
                            {allTopics.length} Total Topics
                          </span>
                          {allModules.length > 0 && (
                            <Button variant="ghost" size="sm" onClick={selectAllTopics} className="text-xs text-violet-600 hover:text-violet-700 h-auto px-2 py-1">
                              {selectedTopics.length === allTopics.length ? 'Deselect All' : 'Select All'}
                            </Button>
                          )}
                        </div>
                        <div className="space-y-2 max-h-[350px] overflow-y-auto pr-2">
                      {allModules.map((mod, modIdx) => {
                        const modTopics = mod.topics || [];
                        const selectedInModule = modTopics.filter((t) => selectedTopics.includes(t)).length;
                        const isExpanded = expandedModules.includes(mod.name);
                        return (
                          <div key={modIdx} className="border border-violet-100 rounded-lg overflow-hidden">
                            <button
                              onClick={() => toggleModule(mod.name)}
                              className="w-full px-3 py-3 flex items-center justify-between hover:bg-violet-50/50 transition-colors"
                            >
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <GraduationCap className="w-4 h-4 text-violet-600 shrink-0" />
                                <span className="text-sm font-medium text-foreground truncate">{mod.name}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {selectedInModule > 0 && (
                                  <span className="text-xs bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full">
                                    {selectedInModule}/{modTopics.length}
                                  </span>
                                )}
                                <ChevronDown className={cn("w-4 h-4 text-muted-foreground shrink-0 transition-transform", isExpanded && "rotate-180")} />
                              </div>
                            </button>
                            {isExpanded && (
                              <div className="px-3 pb-3 space-y-1.5 bg-white/50 border-t border-violet-100/60">
                                {modTopics.map((topic, topicIdx) => {
                                  const isSelected = selectedTopics.includes(topic);
                                  return (
                                    <label key={topicIdx} className={cn(
                                      'flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer transition-all text-sm',
                                      isSelected ? 'bg-violet-50 text-violet-800' : 'hover:bg-violet-50/30 text-muted-foreground',
                                    )}>
                                      <Checkbox
                                        checked={isSelected}
                                        onCheckedChange={() => toggleTopic(topic)}
                                        className="data-[state=checked]:bg-violet-600"
                                      />
                                      <span className="truncate">{topic}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </Card>
            )}

            {/* Section 2.5: Syllabus Chapter/Subtopic Selection */}
            {primaryHandout && parsedChapters.length > 0 && (
              <Card className="border border-emerald-100/60 shadow-sm bg-white overflow-hidden">
                <button
                  onClick={() => setExpandChapters(!expandChapters)}
                  className="w-full px-6 py-4 flex items-center justify-between hover:bg-emerald-50/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <BookMarked className="w-5 h-5 text-emerald-600" />
                    <div className="text-left">
                      <h2 className="font-semibold text-foreground">Syllabus Authority Chapters</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {selectedChapterId
                          ? `Chapter: ${parsedChapters.find((ch) => ch.id === selectedChapterId)?.title} • ${selectedSubtopicIds.length} subtopic${selectedSubtopicIds.length !== 1 ? 's' : ''} selected`
                          : 'Select a chapter and subtopic from approved syllabus'}
                      </p>
                    </div>
                  </div>
                  <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform", expandChapters && "rotate-180")} />
                </button>

                {expandChapters && (
                  <div className="border-t border-emerald-100/60 px-6 py-4">
                    <div className="space-y-4">
                      {/* Primary Handout Info */}
                      <div className="p-3 bg-emerald-50/50 border border-emerald-100 rounded-lg">
                        <p className="text-xs font-semibold text-emerald-800">Syllabus Authority</p>
                        <p className="text-sm text-emerald-700 mt-1">{primaryHandout.title}</p>
                      </div>

                      {/* Chapter Selector */}
                      <div>
                        <Label className="text-xs font-semibold text-muted-foreground mb-2 block uppercase">Select Chapter</Label>
                        <select
                          value={selectedChapterId}
                          onChange={(e) => {
                            setSelectedChapterId(e.target.value);
                            setSelectedSubtopicIds([]);
                            setValidationStatus('idle');
                            setValidationError('');
                          }}
                          className="w-full h-10 rounded-lg border border-emerald-200 bg-white px-3 text-sm focus:ring-2 focus:ring-emerald-200 focus:border-emerald-300"
                        >
                          <option value="">Choose a chapter...</option>
                          {parsedChapters.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Subtopic Selector */}
                      {selectedChapterId && (
                        <div>
                          <Label className="text-xs font-semibold text-muted-foreground mb-2 block uppercase">
                            Select Subtopic{parsedChapters.find((ch) => ch.id === selectedChapterId)?.subtopics?.length !== 1 ? 's' : ''}
                          </Label>
                          <div className="space-y-1.5 max-h-[250px] overflow-y-auto p-2 border border-emerald-100 rounded-lg bg-white/50">
                            {parsedChapters
                              .find((ch) => ch.id === selectedChapterId)
                              ?.subtopics?.map((subtopic) => {
                                const isSelected = selectedSubtopicIds.includes(subtopic.id);
                                return (
                                  <label
                                    key={subtopic.id}
                                    className={cn(
                                      'flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-all text-sm',
                                      isSelected
                                        ? 'bg-emerald-50 text-emerald-800'
                                        : 'hover:bg-emerald-50/30 text-muted-foreground',
                                    )}
                                  >
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={() => toggleSubtopic(subtopic.id)}
                                      className="data-[state=checked]:bg-emerald-600"
                                    />
                                    <span className="truncate">{subtopic.title}</span>
                                  </label>
                                );
                              }) || (
                              <p className="text-xs text-muted-foreground px-3 py-2">
                                No subtopics found for this chapter
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Validation Status */}
                      {validationStatus === 'valid' && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2">
                          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <p className="text-xs text-emerald-700">Selection validated. Ready to generate quiz.</p>
                        </div>
                      )}

                      {validationError && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <p className="text-xs text-red-700">{validationError}</p>
                        </div>
                      )}

                      {/* Validate Button */}
                      <Button
                        onClick={handleValidateSelection}
                        disabled={!selectedChapterId || selectedSubtopicIds.length === 0 || isValidating}
                        className={cn(
                          'w-full h-9',
                          validationStatus === 'valid'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'
                        )}
                      >
                        {isValidating ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Validating...
                          </>
                        ) : validationStatus === 'valid' ? (
                          <>
                            <CheckCircle className="w-4 h-4 mr-2" />
                            Selection Valid
                          </>
                        ) : (
                          'Validate Selection'
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )}

            {/* Section 3: Quiz Settings */}
            {readyKbItems.length > 0 && (
              <Card className="border border-blue-100/60 shadow-sm bg-white overflow-hidden">
                <button
                  onClick={() => setExpandSettings(!expandSettings)}
                  className="w-full px-6 py-4 flex items-center justify-between hover:bg-blue-50/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Brain className="w-5 h-5 text-blue-600" />
                    <div className="text-left">
                      <h2 className="font-semibold text-foreground">Quiz Settings</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {difficulty} difficulty • {questionCount} questions
                      </p>
                    </div>
                  </div>
                  <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform", expandSettings && "rotate-180")} />
                </button>

                {expandSettings && (
                  <div className="border-t border-blue-100/60 px-6 py-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs font-semibold text-muted-foreground mb-2 block uppercase">Difficulty</Label>
                        <select
                          value={difficulty}
                          onChange={(e) => setDifficulty(e.target.value)}
                          className="w-full h-9 rounded-lg border border-blue-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-200 focus:border-blue-300"
                        >
                          <option value="mixed">Mixed</option>
                          <option value="easy">Easy</option>
                          <option value="medium">Medium</option>
                          <option value="hard">Hard</option>
                        </select>
                      </div>
                      <div>
                        <Label className="text-xs font-semibold text-muted-foreground mb-2 block uppercase">Question Count</Label>
                        <select
                          value={questionCount}
                          onChange={(e) => setQuestionCount(Number(e.target.value))}
                          className="w-full h-9 rounded-lg border border-blue-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-200 focus:border-blue-300"
                        >
                          <option value={5}>5</option>
                          <option value={8}>8</option>
                          <option value={10}>10</option>
                          <option value={12}>12</option>
                          <option value={15}>15</option>
                          <option value={20}>20</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            )}

            {/* Generate Button */}
            {/* Generate Button */}
            <Button
              size="lg"
              className="w-full text-base bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200 rounded-lg"
              onClick={handleGenerate}
              disabled={readyKbItems.length === 0}
            >
              <Sparkles className="w-5 h-5 mr-2" />
              {selectedTopics.length > 0
                ? `Generate Quiz on ${selectedTopics.length} Topic${selectedTopics.length !== 1 ? 's' : ''}`
                : selectedKbIds.length > 0
                ? `Generate from ${selectedKbIds.length} Material${selectedKbIds.length !== 1 ? 's' : ''}`
                : 'Generate Quiz from All Materials'}
            </Button>

            {/* Past Results & Leaderboard Section */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Button
                variant="outline"
                className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50"
                onClick={() => setShowHistory(!showHistory)}
              >
                <History className="w-4 h-4" />
                <span className="hidden sm:inline">Past Results</span>
                <span className="sm:hidden">Results</span>
                {!quizHistoryLoading && quizHistory.length > 0 && (
                  <span className="ml-auto text-xs bg-blue-100 px-2 py-0.5 rounded-full">
                    {quizHistory.length}
                  </span>
                )}
              </Button>
              <Button
                variant="outline"
                className="gap-2 border-amber-200 text-amber-700 hover:bg-amber-50"
                onClick={() => onNavigate('leaderboard')}
              >
                <Medal className="w-4 h-4" />
                <span className="hidden sm:inline">Leaderboard</span>
                <span className="sm:hidden">Top</span>
              </Button>
            </div>
          </div>

          {/* Past Quiz History */}
          {showHistory && (
            <div className="mt-6 animate-fade-in-up">
              <QuizHistorySection results={quizHistory} loading={quizHistoryLoading} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── LOADING ───
  if (phase === 'loading') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-white flex items-center justify-center">
        <Card className="w-full max-w-md border border-blue-100/60 shadow-sm overflow-hidden bg-white">
          <CardContent className="flex flex-col items-center gap-5 py-12 relative">
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent" />
            <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
            <p className="text-center font-medium text-blue-700">
              Nexus AI is analyzing your faculty's knowledge base and generating personalized questions...
            </p>
            <p className="text-xs text-muted-foreground text-center">
              {selectedTopics.length > 0
                ? `Focusing on ${selectedTopics.length} selected topic${selectedTopics.length !== 1 ? 's' : ''}`
                : selectedKbIds.length > 0
                ? `Using ${selectedKbIds.length} selected materials`
                : `Using all ${readyKbItems.length} available materials`}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ─── QUIZ ───
  if (phase === 'quiz') {
    if (!questions || questions.length === 0) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-white flex items-center justify-center">
          <Card className="w-full max-w-md border border-red-100/60 shadow-sm overflow-hidden bg-white">
            <CardContent className="flex flex-col items-center gap-5 py-12">
              <AlertTriangle className="w-12 h-12 text-red-600" />
              <div className="text-center">
                <p className="font-medium text-red-700 mb-2">No Quiz Available</p>
                <p className="text-sm text-muted-foreground mb-4">
                  Could not load quiz questions. Please try generating again.
                </p>
                <Button onClick={() => onNavigate('home')} className="gap-2">
                  <ArrowLeft className="w-4 h-4" />
                  Back to Home
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }
    
    const q = questions[currentQ];
    const progress = ((currentQ + 1) / questions.length) * 100;
    const isLast = currentQ === questions.length - 1;

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-white">
        <div className="max-w-2xl mx-auto p-6 pt-8">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-blue-700">Question {currentQ + 1} of {questions.length}</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">{q.difficulty}</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>

          <Card className="border border-blue-100/60 shadow-sm bg-white">
            <CardHeader>
              <CardTitle className="text-lg leading-relaxed font-medium">
                <MathMarkdown>{q.question}</MathMarkdown>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup key={currentQ} value={selected} onValueChange={handleSelect} className="space-y-3">
                {q.options.map((opt, i) => (
                  <Label
                    key={i}
                    htmlFor={`q${currentQ}-opt-${i}`}
                    className={cn(
                      'flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all',
                      selected === String(i) ? 'bg-blue-50 border-blue-300 shadow-sm' : 'border-zinc-200 hover:border-blue-200 hover:bg-blue-50/30'
                    )}
                  >
                    <RadioGroupItem value={String(i)} id={`q${currentQ}-opt-${i}`} />
                    <span className="text-sm flex-1 min-w-0 break-words">
                      <MathMarkdown>{opt}</MathMarkdown>
                    </span>
                  </Label>
                ))}
              </RadioGroup>

              <div className="flex items-center justify-between mt-6">
                <Button variant="outline" onClick={handlePrev} disabled={currentQ === 0} className="border-blue-200 text-blue-700 hover:bg-blue-50">
                  <ArrowLeft className="w-4 h-4 mr-1" /> Previous
                </Button>
                {isLast ? (
                  <Button onClick={handleSubmit} disabled={!selected} className="bg-blue-600 hover:bg-blue-700 text-white">
                    Submit Quiz
                  </Button>
                ) : (
                  <Button onClick={handleNext} disabled={!selected} className="bg-blue-600 hover:bg-blue-700 text-white">
                    Next <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // ─── RESULTS ───
  const rec = getRecommendation();
  const RecIcon = rec.icon;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-white">
      <div className="max-w-2xl mx-auto p-6 pt-8">
        <Button variant="ghost" size="sm" onClick={() => onNavigate('home')} className="mb-6 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4 mr-2" /> Back
        </Button>

        <Card className="border border-blue-100/60 shadow-sm mb-6 bg-white">
          <CardContent className="flex flex-col items-center py-8">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-blue-200">
              <span className="text-2xl font-bold text-white">{pct}%</span>
            </div>
            <h2 className="text-2xl font-bold text-foreground">Score: {score}/{questions.length}</h2>
            <p className="text-muted-foreground mt-1">{isMath ? 'Mathematics' : 'Communication'} Assessment</p>
            {aiQuestions && (
              <span className="mt-2 text-xs px-3 py-1 rounded-full bg-primary/10 text-primary font-medium">
                ✨ AI-Generated from your resources
              </span>
            )}
          </CardContent>
        </Card>

        <h3 className="text-base font-semibold text-foreground mb-4">Review</h3>
        <div className="space-y-4 mb-8">
          {questions.map((q, i) => {
            const userAns = answers[i];
            const isCorrect = userAns === q.correctIndex;
            return (
              <Card key={q.id} className="border border-zinc-200 shadow-sm">
                <CardContent className="py-4">
                  <div className="flex items-start gap-3 mb-3">
                    {isCorrect ? (
                      <CheckCircle className="w-5 h-5 text-success mt-0.5 shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-destructive mt-0.5 shrink-0" />
                    )}
                    <p className="text-sm font-medium text-foreground"><span className="mr-1">{i + 1}.</span> <MathMarkdown>{q.question}</MathMarkdown></p>
                  </div>
                  <div className="ml-8 space-y-1.5">
                    {q.options.map((opt, oi) => {
                      const isUserChoice = userAns === oi;
                      const isCorrectOpt = q.correctIndex === oi;
                      let cls = 'text-sm px-3 py-1.5 rounded-lg';
                      if (isCorrect && isUserChoice) cls += ' bg-emerald-100 text-emerald-800 font-medium';
                      else if (!isCorrect && isUserChoice) cls += ' bg-red-100 text-red-800 line-through';
                      else if (!isCorrect && isCorrectOpt) cls += ' bg-emerald-100 text-emerald-800 font-medium';
                      else cls += ' text-muted-foreground';
                      return (
                        <p key={oi} className={cls}>
                          {isCorrectOpt && !isCorrect && '✓ '}<MathMarkdown>{opt}</MathMarkdown>
                        </p>
                      );
                    })}
                  </div>
                  <div className="ml-8 mt-3 p-3 rounded-lg bg-muted text-xs text-muted-foreground">
                    <span className="font-semibold">AI Explanation:</span> {q.explanation}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className={cn('border-2 mb-6', rec.bg)}>
          <CardHeader>
            <div className="flex items-center gap-3">
              <RecIcon className={cn('w-6 h-6', rec.color)} />
              <CardTitle className="text-lg">Action Plan — {rec.level}</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-foreground">{rec.text}</p>
          </CardContent>
        </Card>

        {/* AI Study Report Card — Inline Generation */}
        <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 via-indigo-50/40 to-white mb-6 overflow-hidden">
          <CardContent className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-500 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200/50 shrink-0">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-bold text-foreground mb-1">
                  {showAiReport ? 'Your Personalized AI Study Report' : 'Get Your Personalized AI Study Report'}
                </h3>
                {!showAiReport && (
                  <p className="text-sm text-muted-foreground mb-4">
                    Let Nexus AI analyze your quiz performance and create a targeted study plan — including weak areas, recommended topics, and practice strategies.
                  </p>
                )}
                {!showAiReport ? (
                  <Button
                    className="gap-2 bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white shadow-lg shadow-blue-200/50 hover-lift"
                    onClick={generateInlineAIReport}
                    disabled={aiReportLoading}
                  >
                    {aiReportLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Generating Report...
                      </>
                    ) : (
                      <>
                        <Bot className="w-4 h-4" />
                        Get AI Study Report
                      </>
                    )}
                  </Button>
                ) : (
                  <div className="mt-4">
                    {aiReportLoading && !aiReport ? (
                      <div className="space-y-3 py-4">
                        <div className="h-3 bg-blue-100 rounded-full w-full animate-pulse" />
                        <div className="h-3 bg-blue-100 rounded-full w-4/5 animate-pulse" />
                        <div className="h-3 bg-blue-100 rounded-full w-3/5 animate-pulse" />
                        <p className="text-xs text-blue-500 mt-3 flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3" />
                          Analyzing your performance and generating study plan...
                        </p>
                      </div>
                    ) : aiReport ? (
                      <div className="text-sm">
                        <MathMarkdown>{aiReport}</MathMarkdown>
                      </div>
                    ) : null}
                    {aiReport && !aiReportLoading && (
                      <div className="flex gap-2 mt-4 pt-4 border-t border-blue-200/50">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs border-blue-200 text-blue-700 hover:bg-blue-50"
                          onClick={() => { setShowAiReport(false); setAiReport(''); }}
                        >
                          Close Report
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs border-blue-200 text-blue-700 hover:bg-blue-50"
                          onClick={generateInlineAIReport}
                        >
                          Regenerate
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-3 mb-8">
          <Button variant="outline" className="border-blue-200 text-blue-700 hover:bg-blue-50" onClick={() => { setPhase('landing'); setAnswers(Array(questions.length).fill(null)); setCurrentQ(0); setSelected(""); setAiQuestions(null); setSelectedKbIds([]); setSelectedTopics([]); setShowAiReport(false); setAiReport(''); }}>
            Retake
          </Button>
          <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={() => onNavigate('home')}>
            Back to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Assessment;
