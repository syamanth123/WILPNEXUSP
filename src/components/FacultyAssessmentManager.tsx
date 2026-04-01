import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  FileText,
  Image,
  Loader2,
  Plus,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sigma,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  createFacultyAssessment,
  deleteFacultyAssessment,
  generateFacultyAiQuizDraft,
  getChapters,
  getFiles,
  getSubjects,
  getTopics,
  listFacultyAssessments,
  updateFacultyAssessment,
  updateFacultyAssessmentStatus,
} from '@/api/assessment';
import { api } from '@/lib/api';
import {
  AssessmentFile,
  AssessmentSubject,
  FacultyAssessment,
  FacultyAssessmentStatus,
} from '@/types/assessment';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/auth/AuthContext';
import MathMarkdown from '@/components/MathMarkdown';

type FacultyTab = 'create' | 'drafts' | 'published' | 'results';

type EditableQuestion = {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  imageFile?: File | null;
  imagePreview?: string;
};

type ConfirmAction =
  | { type: 'update'; assessmentId: string }
  | { type: 'publish'; assessmentId: string }
  | { type: 'unpublish'; assessmentId: string }
  | { type: 'archive'; assessmentId: string }
  | { type: 'delete'; assessmentId: string }
  | null;

type QuizAttemptRow = {
  id: string;
  student_name: string;
  workspace: string;
  score: number;
  total_questions: number;
  percentage: number;
  recommendation_level: string;
  created_at: string;
  feedback?: QuizFeedbackRow[] | null;
};

type QuizFeedbackRow = {
  id: string;
  quiz_result_id: string;
  faculty_name: string;
  feedback_text: string;
  resources?: string;
  flag?: string;
  created_at: string;
  updated_at?: string;
};

type FeedbackDraft = {
  feedback_text: string;
  resources: string;
  flag: string;
};

const INITIAL_QUESTION = (): EditableQuestion => ({
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
});

const STATUS_BADGE_STYLE: Record<FacultyAssessmentStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  published: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  archived: 'bg-amber-100 text-amber-700 border-amber-200',
};

const DEFAULT_FORM = {
  title: '',
  description: '',
  subject: '',
  module: '',
  topic: '',
  subtopic: '',
  difficulty: 'Medium' as 'Easy' | 'Medium' | 'Hard',
  timeLimitMinutes: 30,
  instructions: '',
  sourceFileIds: [] as string[],
  status: 'draft' as FacultyAssessmentStatus,
  questions: [INITIAL_QUESTION()],
};

function uniqueNonEmptyStrings(values: string[]): string[] {
  const map = new Map<string, string>();
  values.forEach((value) => {
    const trimmed = String(value || '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!map.has(key)) {
      map.set(key, trimmed);
    }
  });
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

function canPublishAssessment(assessment: FacultyAssessment): boolean {
  const hasQuestions =
    Number(assessment.question_count || 0) > 0 ||
    (Array.isArray(assessment.generated_questions) && assessment.generated_questions.length > 0);

  return Boolean(
    assessment.title?.trim() &&
      assessment.subject?.trim() &&
      assessment.module?.trim() &&
      assessment.topic?.trim() &&
      assessment.subtopic?.trim() &&
      hasQuestions,
  );
}

function normalizeQuestionFromAssessment(raw: any): EditableQuestion {
  const safeOptions = Array.isArray(raw?.options)
    ? raw.options.map((opt: any) => String(opt || '').trim()).filter(Boolean)
    : [];
  const options = [...safeOptions];
  while (options.length < 4) {
    options.push('');
  }

  const correctRaw = Number(raw?.correctIndex);
  const correctIndex = Number.isInteger(correctRaw) && correctRaw >= 0 && correctRaw < options.length
    ? correctRaw
    : 0;

  return {
    question: String(raw?.question || '').trim(),
    options,
    correctIndex,
    explanation: String(raw?.explanation || '').trim(),
  };
}

function validateForm(form: typeof DEFAULT_FORM) {
  const errors: string[] = [];

  if (form.title.trim().length < 3) errors.push('Title must be at least 3 characters.');
  if (!form.subject.trim()) errors.push('Subject is required.');
  if (form.module.trim().length < 2) errors.push('Module is required.');
  if (form.topic.trim().length < 2) errors.push('Topic is required.');
  if (form.subtopic.trim().length < 2) errors.push('Subtopic is required.');

  if (form.timeLimitMinutes < 5 || form.timeLimitMinutes > 240) {
    errors.push('Time limit must be between 5 and 240 minutes.');
  }

  if (form.questions.length === 0) {
    errors.push('At least one question is required.');
  }

  form.questions.forEach((q, idx) => {
    if (q.question.trim().length < 3) {
      errors.push(`Question ${idx + 1} text is too short.`);
    }

    const validOptions = q.options.map((opt) => opt.trim()).filter(Boolean);
    if (validOptions.length < 2) {
      errors.push(`Question ${idx + 1} needs at least 2 options.`);
    }

    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
      errors.push(`Question ${idx + 1} has an invalid correct option index.`);
    }
  });

  return errors;
}

export default function FacultyAssessmentManager() {
  const { toast } = useToast();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<FacultyTab>('create');
  const [mathPreviewIndex, setMathPreviewIndex] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<AssessmentSubject[]>([]);
  const [filesBySubject, setFilesBySubject] = useState<Record<string, AssessmentFile[]>>({});
  const [chaptersBySubject, setChaptersBySubject] = useState<Record<string, string[]>>({});
  const [topicsBySubjectChapter, setTopicsBySubjectChapter] = useState<Record<string, string[]>>({});

  const [assessments, setAssessments] = useState<FacultyAssessment[]>([]);
  const [attemptRows, setAttemptRows] = useState<QuizAttemptRow[]>([]);

  const [loadingAssessments, setLoadingAssessments] = useState(false);
  const [loadingAttempts, setLoadingAttempts] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [expandedAttemptId, setExpandedAttemptId] = useState<string | null>(null);
  const [feedbackByAttempt, setFeedbackByAttempt] = useState<Record<string, QuizFeedbackRow[]>>({});
  const [feedbackDraftByAttempt, setFeedbackDraftByAttempt] = useState<Record<string, FeedbackDraft>>({});
  const [feedbackLoadingAttemptId, setFeedbackLoadingAttemptId] = useState<string | null>(null);
  const [feedbackSavingAttemptId, setFeedbackSavingAttemptId] = useState<string | null>(null);

  const [searchDrafts, setSearchDrafts] = useState('');
  const [searchPublished, setSearchPublished] = useState('');
  const [searchAttempts, setSearchAttempts] = useState('');

  const [form, setForm] = useState(DEFAULT_FORM);
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const [aiAssistEnabled, setAiAssistEnabled] = useState(false);
  const [aiManualInput, setAiManualInput] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiQuestionCount, setAiQuestionCount] = useState(5);

  const formErrors = useMemo(() => validateForm(form), [form]);
  const canSave = formErrors.length === 0 && !saving;

  const draftAssessments = useMemo(
    () => assessments.filter((a) => a.status === 'draft'),
    [assessments],
  );
  const publishedAssessments = useMemo(
    () => assessments.filter((a) => a.status === 'published'),
    [assessments],
  );
  const archivedAssessments = useMemo(
    () => assessments.filter((a) => a.status === 'archived'),
    [assessments],
  );

  const filteredDrafts = useMemo(() => {
    const q = searchDrafts.trim().toLowerCase();
    if (!q) return draftAssessments;
    return draftAssessments.filter((a) =>
      [a.title, a.subject, a.module, a.topic, a.subtopic].join(' ').toLowerCase().includes(q),
    );
  }, [draftAssessments, searchDrafts]);

  const filteredPublished = useMemo(() => {
    const q = searchPublished.trim().toLowerCase();
    if (!q) return publishedAssessments;
    return publishedAssessments.filter((a) =>
      [a.title, a.subject, a.module, a.topic, a.subtopic].join(' ').toLowerCase().includes(q),
    );
  }, [publishedAssessments, searchPublished]);

  const filteredAttempts = useMemo(() => {
    const q = searchAttempts.trim().toLowerCase();
    if (!q) return attemptRows;
    return attemptRows.filter((row) =>
      [row.student_name, row.workspace, row.recommendation_level].join(' ').toLowerCase().includes(q),
    );
  }, [attemptRows, searchAttempts]);

  const subjectOptions = useMemo(() => {
    const fromIndexedSubjects = subjects.map((subject) => subject.workspace);
    const fromExistingAssessments = assessments.map((assessment) => assessment.subject || '');
    return uniqueNonEmptyStrings([
      ...fromIndexedSubjects,
      ...fromExistingAssessments,
      form.subject,
    ]);
  }, [assessments, form.subject, subjects]);

  const chapterOptions = useMemo(() => {
    const subject = form.subject.trim();
    if (!subject) return [] as string[];

    const fromApi = chaptersBySubject[subject] || [];
    const fromExistingAssessments = assessments
      .filter((assessment) => (assessment.subject || '').trim().toLowerCase() === subject.toLowerCase())
      .map((assessment) => assessment.module || '');

    return uniqueNonEmptyStrings([...fromApi, ...fromExistingAssessments, form.module]);
  }, [assessments, chaptersBySubject, form.module, form.subject]);

  const topicOptions = useMemo(() => {
    const subject = form.subject.trim();
    const chapter = form.module.trim();

    const apiKey = `${subject}::${chapter}`;
    const fromApi = chapter ? topicsBySubjectChapter[apiKey] || [] : [];

    const fromExistingAssessments = assessments
      .filter((assessment) => {
        const sameSubject = (assessment.subject || '').trim().toLowerCase() === subject.toLowerCase();
        const sameModule = !chapter || (assessment.module || '').trim().toLowerCase() === chapter.toLowerCase();
        return sameSubject && sameModule;
      })
      .map((assessment) => assessment.topic || '');

    return uniqueNonEmptyStrings([...fromApi, ...fromExistingAssessments, form.topic]);
  }, [assessments, form.module, form.subject, form.topic, topicsBySubjectChapter]);

  const subtopicOptions = useMemo(() => {
    const subject = form.subject.trim();
    const chapter = form.module.trim();
    const topic = form.topic.trim();

    const fromExistingAssessments = assessments
      .filter((assessment) => {
        const sameSubject = (assessment.subject || '').trim().toLowerCase() === subject.toLowerCase();
        const sameModule = !chapter || (assessment.module || '').trim().toLowerCase() === chapter.toLowerCase();
        const sameTopic = !topic || (assessment.topic || '').trim().toLowerCase() === topic.toLowerCase();
        return sameSubject && sameModule && sameTopic;
      })
      .map((assessment) => assessment.subtopic || '');

    return uniqueNonEmptyStrings([...fromExistingAssessments, form.subtopic]);
  }, [assessments, form.module, form.subject, form.subtopic, form.topic]);

  const resultStats = useMemo(() => {
    const totalAttempts = filteredAttempts.length;
    const uniqueStudents = new Set(filteredAttempts.map((row) => String(row.student_name || '').toLowerCase())).size;
    const averagePercentage = totalAttempts > 0
      ? Math.round(filteredAttempts.reduce((sum, row) => sum + Number(row.percentage || 0), 0) / totalAttempts)
      : 0;
    const atRiskCount = filteredAttempts.filter((row) => Number(row.percentage || 0) < 50).length;
    const excellenceCount = filteredAttempts.filter((row) => Number(row.percentage || 0) >= 80).length;

    return {
      totalAttempts,
      uniqueStudents,
      averagePercentage,
      atRiskCount,
      excellenceCount,
    };
  }, [filteredAttempts]);

  const loadSubjects = useCallback(async () => {
    setLoadingSubjects(true);
    try {
      const subjectRows = await getSubjects();
      setSubjects(subjectRows);
    } catch {
      setSubjects([]);
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  const loadAssessments = useCallback(async () => {
    setLoadingAssessments(true);
    try {
      const rows = await listFacultyAssessments({ mineOnly: true });
      setAssessments(rows);
    } catch (error: any) {
      toast({
        title: 'Failed to load faculty assessments',
        description: String(error?.message || 'Please try again.'),
        variant: 'destructive',
      });
      setAssessments([]);
    } finally {
      setLoadingAssessments(false);
    }
  }, [toast]);

  const loadAttempts = useCallback(async () => {
    setLoadingAttempts(true);
    try {
      const data = await api<any>('/quiz-results', { method: 'GET' });
      const rows = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.data)
            ? data.data
            : [];
      setAttemptRows(rows);
      const feedbackMap = rows.reduce((acc: Record<string, QuizFeedbackRow[]>, row: QuizAttemptRow) => {
        acc[row.id] = Array.isArray(row.feedback) ? row.feedback : [];
        return acc;
      }, {});
      setFeedbackByAttempt(feedbackMap);
    } catch {
      setAttemptRows([]);
    } finally {
      setLoadingAttempts(false);
    }
  }, []);

  const fetchAttemptFeedback = useCallback(async (attemptId: string) => {
    if (!attemptId) return [] as QuizFeedbackRow[];
    setFeedbackLoadingAttemptId(attemptId);
    try {
      const data = await api<any>(`/quiz-results/${encodeURIComponent(attemptId)}/feedback`, { method: 'GET' });
      const rows = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : [];
      setFeedbackByAttempt((prev) => ({ ...prev, [attemptId]: rows }));
      return rows as QuizFeedbackRow[];
    } catch {
      setFeedbackByAttempt((prev) => ({ ...prev, [attemptId]: [] }));
      return [] as QuizFeedbackRow[];
    } finally {
      setFeedbackLoadingAttemptId((current) => (current === attemptId ? null : current));
    }
  }, []);

  const toggleAttemptFeedbackPanel = useCallback(async (attemptId: string) => {
    if (!attemptId) return;
    if (expandedAttemptId === attemptId) {
      setExpandedAttemptId(null);
      return;
    }

    setExpandedAttemptId(attemptId);
    if (!feedbackByAttempt[attemptId]) {
      await fetchAttemptFeedback(attemptId);
    }

    setFeedbackDraftByAttempt((prev) => ({
      ...prev,
      [attemptId]: prev[attemptId] || {
        feedback_text: '',
        resources: '',
        flag: 'reviewed',
      },
    }));
  }, [expandedAttemptId, feedbackByAttempt, fetchAttemptFeedback]);

  const updateFeedbackDraft = useCallback((attemptId: string, patch: Partial<FeedbackDraft>) => {
    setFeedbackDraftByAttempt((prev) => ({
      ...prev,
      [attemptId]: {
        feedback_text: prev[attemptId]?.feedback_text || '',
        resources: prev[attemptId]?.resources || '',
        flag: prev[attemptId]?.flag || 'reviewed',
        ...patch,
      },
    }));
  }, []);

  const submitAttemptFeedback = useCallback(async (attemptId: string) => {
    const draft = feedbackDraftByAttempt[attemptId];
    if (!draft || draft.feedback_text.trim().length < 3) {
      toast({
        title: 'Feedback is too short',
        description: 'Please enter at least 3 characters before submitting.',
        variant: 'destructive',
      });
      return;
    }

    const facultyName = String((user as any)?.name || (user as any)?.email || 'Faculty').trim();
    setFeedbackSavingAttemptId(attemptId);
    try {
      await api(`/quiz-results/${encodeURIComponent(attemptId)}/feedback`, {
        method: 'POST',
        body: JSON.stringify({
          faculty_name: facultyName,
          feedback_text: draft.feedback_text.trim(),
          resources: draft.resources.trim() || undefined,
          flag: draft.flag.trim() || 'reviewed',
        }),
      });

      await fetchAttemptFeedback(attemptId);
      updateFeedbackDraft(attemptId, {
        feedback_text: '',
        resources: '',
      });

      toast({
        title: 'Feedback sent',
        description: 'Faculty feedback was saved for this student attempt.',
      });
    } catch (error: any) {
      toast({
        title: 'Failed to submit feedback',
        description: String(error?.message || 'Please try again.'),
        variant: 'destructive',
      });
    } finally {
      setFeedbackSavingAttemptId((current) => (current === attemptId ? null : current));
    }
  }, [feedbackDraftByAttempt, fetchAttemptFeedback, toast, updateFeedbackDraft, user]);

  useEffect(() => {
    loadSubjects();
    loadAssessments();
    loadAttempts();
  }, [loadAssessments, loadAttempts, loadSubjects]);

  useEffect(() => {
    const subject = form.subject.trim();
    if (!subject || filesBySubject[subject]) return;

    (async () => {
      try {
        const files = await getFiles(subject);
        setFilesBySubject((prev) => ({ ...prev, [subject]: files }));
      } catch {
        setFilesBySubject((prev) => ({ ...prev, [subject]: [] }));
      }
    })();
  }, [filesBySubject, form.subject]);

  useEffect(() => {
    const subject = form.subject.trim();
    if (!subject || chaptersBySubject[subject]) return;

    (async () => {
      setLoadingChapters(true);
      try {
        const chapters = await getChapters(subject);
        setChaptersBySubject((prev) => ({ ...prev, [subject]: chapters }));
      } catch {
        setChaptersBySubject((prev) => ({ ...prev, [subject]: [] }));
      } finally {
        setLoadingChapters(false);
      }
    })();
  }, [chaptersBySubject, form.subject]);

  useEffect(() => {
    const subject = form.subject.trim();
    const chapter = form.module.trim();
    if (!subject || !chapter) return;

    const key = `${subject}::${chapter}`;
    if (topicsBySubjectChapter[key]) return;

    (async () => {
      setLoadingTopics(true);
      try {
        const topics = await getTopics(subject, chapter);
        setTopicsBySubjectChapter((prev) => ({ ...prev, [key]: topics }));
      } catch {
        setTopicsBySubjectChapter((prev) => ({ ...prev, [key]: [] }));
      } finally {
        setLoadingTopics(false);
      }
    })();
  }, [form.module, form.subject, topicsBySubjectChapter]);

  const resetForm = () => {
    setForm(DEFAULT_FORM);
    setEditingAssessmentId(null);
    setAiAssistEnabled(false);
    setAiManualInput('');
    setAiQuestionCount(5);
  };

  const hydrateFormForEdit = (assessment: FacultyAssessment) => {
    const hydratedQuestions = Array.isArray(assessment.generated_questions)
      ? assessment.generated_questions.map(normalizeQuestionFromAssessment)
      : [INITIAL_QUESTION()];

    setForm({
      title: assessment.title || '',
      description: assessment.description || '',
      subject: assessment.subject || '',
      module: assessment.module || '',
      topic: assessment.topic || '',
      subtopic: assessment.subtopic || '',
      difficulty: assessment.difficulty || 'Medium',
      timeLimitMinutes: assessment.time_limit_minutes || 30,
      instructions: assessment.instructions || '',
      sourceFileIds: Array.isArray(assessment.source_file_ids) ? assessment.source_file_ids : [],
      status: assessment.status,
      questions: hydratedQuestions.length > 0 ? hydratedQuestions : [INITIAL_QUESTION()],
    });

    setEditingAssessmentId(assessment.id);
    setActiveTab('create');
  };

  const buildCreatePayload = () => ({
    title: form.title.trim(),
    description: form.description.trim(),
    subject: form.subject.trim(),
    module: form.module.trim(),
    topic: form.topic.trim(),
    subtopic: form.subtopic.trim(),
    difficulty: form.difficulty,
    question_count: form.questions.length,
    question_types: ['MCQ'],
    time_limit_minutes: form.timeLimitMinutes,
    instructions: form.instructions.trim(),
    source_file_ids: form.sourceFileIds,
    questions: form.questions.map((q) => ({
      question: q.question.trim(),
      options: q.options.map((opt) => ({ text: opt.trim() })).filter((opt) => opt.text.length > 0),
      correct_index: q.correctIndex,
      explanation: q.explanation.trim(),
    })),
    status: 'draft' as FacultyAssessmentStatus,
  });

  const handleCreate = async () => {
    if (!canSave) {
      toast({
        title: 'Please fix validation errors',
        description: formErrors[0] || 'Assessment form is invalid.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      await createFacultyAssessment(buildCreatePayload());
      toast({ title: 'Draft saved', description: 'Assessment draft created successfully.' });
      await loadAssessments();
      resetForm();
      setActiveTab('drafts');
    } catch (error: any) {
      toast({
        title: 'Create failed',
        description: String(error?.message || 'Unable to create assessment.'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateConfirmed = async (assessmentId: string) => {
    if (!canSave) {
      toast({
        title: 'Please fix validation errors',
        description: formErrors[0] || 'Assessment form is invalid.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      await updateFacultyAssessment(assessmentId, buildCreatePayload());
      toast({ title: 'Draft updated', description: 'Assessment was updated successfully.' });
      await loadAssessments();
      resetForm();
      setActiveTab('drafts');
    } catch (error: any) {
      toast({
        title: 'Update failed',
        description: String(error?.message || 'Unable to update assessment.'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAiDraft = async () => {
    if (!form.subject || !form.module || !form.topic || !form.subtopic) {
      toast({
        title: 'Provide assessment scope first',
        description: 'Subject, module, topic, and subtopic are required before AI assist.',
        variant: 'destructive',
      });
      return;
    }

    if (aiManualInput.trim().length < 20) {
      toast({
        title: 'Add faculty guidance',
        description: 'Please provide at least 20 characters of manual guidance for AI assist.',
        variant: 'destructive',
      });
      return;
    }

    setAiGenerating(true);
    try {
      const response = await generateFacultyAiQuizDraft({
        subject: form.subject.trim(),
        module: form.module.trim(),
        topic: form.topic.trim(),
        subtopic: form.subtopic.trim(),
        difficulty: form.difficulty,
        questionCount: aiQuestionCount,
        questionTypes: ['MCQ'],
        manualInput: aiManualInput.trim(),
        useRag: form.sourceFileIds.length > 0,
        selectedFileIds: form.sourceFileIds,
      });

      const hydrated = (response.questions || []).map(normalizeQuestionFromAssessment);
      if (hydrated.length === 0) {
        throw new Error('AI did not return valid questions.');
      }

      setForm((prev) => ({ ...prev, questions: hydrated }));
      toast({
        title: 'AI suggestions applied',
        description: `${hydrated.length} question(s) loaded into manual editor. Review before saving.`,
      });
    } catch (error: any) {
      toast({
        title: 'AI assist failed',
        description: String(error?.message || 'Could not generate AI draft.'),
        variant: 'destructive',
      });
    } finally {
      setAiGenerating(false);
    }
  };

  const handleStatusUpdate = async (assessmentId: string, nextStatus: FacultyAssessmentStatus) => {
    setStatusUpdating(true);
    try {
      await updateFacultyAssessmentStatus(assessmentId, nextStatus);
      await loadAssessments();
      toast({
        title: nextStatus === 'published' ? 'Assessment published' : 'Status updated',
        description:
          nextStatus === 'published'
            ? 'This assessment is now visible on the student assessment page.'
            : `Assessment moved to ${nextStatus}.`,
      });
    } catch (error: any) {
      toast({
        title: 'Status update failed',
        description: String(error?.message || 'Could not update status.'),
        variant: 'destructive',
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    setStatusUpdating(true);
    try {
      await deleteFacultyAssessment(assessmentId);
      await loadAssessments();
      toast({ title: 'Assessment deleted', description: 'Draft removed successfully.' });
    } catch (error: any) {
      toast({
        title: 'Delete failed',
        description: String(error?.message || 'Could not delete assessment.'),
        variant: 'destructive',
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const performConfirmAction = async () => {
    const action = confirmAction;
    if (!action) return;

    setConfirmAction(null);
    if (action.type === 'update') {
      await handleUpdateConfirmed(action.assessmentId);
      return;
    }
    if (action.type === 'publish') {
      await handleStatusUpdate(action.assessmentId, 'published');
      return;
    }
    if (action.type === 'unpublish') {
      await handleStatusUpdate(action.assessmentId, 'draft');
      return;
    }
    if (action.type === 'archive') {
      await handleStatusUpdate(action.assessmentId, 'archived');
      return;
    }
    if (action.type === 'delete') {
      await handleDeleteAssessment(action.assessmentId);
    }
  };

  const selectedFiles = filesBySubject[form.subject] || [];

  const renderAssessmentCard = (assessment: FacultyAssessment, mode: 'draft' | 'published') => {
    const readyToPublish = canPublishAssessment(assessment);

    return (
      <Card key={assessment.id} className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold text-slate-900 truncate">{assessment.title}</CardTitle>
              <CardDescription className="mt-1 text-xs text-slate-600 truncate">
                {assessment.subject} • {assessment.module} / {assessment.topic} / {assessment.subtopic}
              </CardDescription>
            </div>
            <Badge className={cn('border text-xs capitalize', STATUS_BADGE_STYLE[assessment.status])}>
              {assessment.status}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="rounded-md bg-slate-50 border border-slate-200 px-2 py-1.5">
              Difficulty: <span className="font-semibold">{assessment.difficulty}</span>
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-200 px-2 py-1.5">
              Questions: <span className="font-semibold">{assessment.question_count}</span>
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-200 px-2 py-1.5">
              Time: <span className="font-semibold">{assessment.time_limit_minutes} min</span>
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-200 px-2 py-1.5">
              Updated: <span className="font-semibold">{new Date(assessment.updated_at).toLocaleDateString()}</span>
            </div>
          </div>

          {mode === 'draft' && !readyToPublish && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-700">
              This draft is incomplete and cannot be published yet.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'draft' && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1"
                onClick={() => hydrateFormForEdit(assessment)}
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </Button>
            )}

            {mode === 'draft' && (
              <Button
                size="sm"
                className="h-8 gap-1 bg-emerald-600 hover:bg-emerald-700"
                disabled={!readyToPublish || statusUpdating}
                onClick={() => setConfirmAction({ type: 'publish', assessmentId: assessment.id })}
              >
                <Upload className="w-3.5 h-3.5" /> Publish
              </Button>
            )}

            {mode === 'published' && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1"
                disabled={statusUpdating}
                onClick={() => setConfirmAction({ type: 'unpublish', assessmentId: assessment.id })}
              >
                <FileText className="w-3.5 h-3.5" /> Move to Draft
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1 border-amber-200 text-amber-700 hover:bg-amber-50"
              disabled={statusUpdating}
              onClick={() => setConfirmAction({ type: 'archive', assessmentId: assessment.id })}
            >
              <ShieldAlert className="w-3.5 h-3.5" /> Archive
            </Button>

            {mode === 'draft' && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1 border-red-200 text-red-700 hover:bg-red-50"
                disabled={statusUpdating}
                onClick={() => setConfirmAction({ type: 'delete', assessmentId: assessment.id })}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </Button>
            )}
          </div>

          {mode === 'published' && (
            <p className="text-xs text-slate-500">
              To edit this assessment, move it back to Draft first.
            </p>
          )}
        </CardContent>
      </Card>
    );
  };

  const confirmCopy = useMemo(() => {
    if (!confirmAction) return null;

    if (confirmAction.type === 'update') {
      return {
        title: 'Confirm assessment update',
        description: 'This will overwrite the current draft content. Continue?',
        actionLabel: 'Update draft',
      };
    }

    if (confirmAction.type === 'publish') {
      return {
        title: 'Publish this assessment?',
        description: 'Published assessments become immediately visible on the student assessment page and are locked from direct edits.',
        actionLabel: 'Publish',
      };
    }

    if (confirmAction.type === 'unpublish') {
      return {
        title: 'Move assessment back to draft?',
        description: 'Students will no longer see this assessment in published listings.',
        actionLabel: 'Move to draft',
      };
    }

    if (confirmAction.type === 'archive') {
      return {
        title: 'Archive this assessment?',
        description: 'Archived assessments are hidden from active management and student usage.',
        actionLabel: 'Archive',
      };
    }

    return {
      title: 'Delete this draft?',
      description: 'This action cannot be undone.',
      actionLabel: 'Delete',
    };
  }, [confirmAction]);

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-xl font-semibold text-slate-900">Faculty Assessment Management</CardTitle>
          <CardDescription>
            Create manually-authored assessments, optionally use AI assist, and manage publish lifecycle with safeguards.
          </CardDescription>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge className="border-slate-200 bg-slate-100 text-slate-700">Drafts: {draftAssessments.length}</Badge>
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">Published: {publishedAssessments.length}</Badge>
            <Badge className="border-amber-200 bg-amber-50 text-amber-700">Archived: {archivedAssessments.length}</Badge>
          </div>
        </CardHeader>
      </Card>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as FacultyTab)}>
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto gap-1 p-1 border border-slate-200 bg-white rounded-xl">
          <TabsTrigger value="create" className="text-xs sm:text-sm gap-1.5 rounded-lg">
            <Plus className="w-3.5 h-3.5" />
            Create Assessment
            <Badge className="ml-1 border-slate-200 bg-slate-100 text-slate-700 text-[10px]">{editingAssessmentId ? 'Editing' : 'Manual'}</Badge>
          </TabsTrigger>

          <TabsTrigger value="drafts" className="text-xs sm:text-sm gap-1.5 rounded-lg">
            <FileText className="w-3.5 h-3.5" />
            Drafts
            <Badge className="ml-1 border-slate-200 bg-slate-100 text-slate-700 text-[10px]">{draftAssessments.length}</Badge>
          </TabsTrigger>

          <TabsTrigger value="published" className="text-xs sm:text-sm gap-1.5 rounded-lg">
            <BookOpen className="w-3.5 h-3.5" />
            Published
            <Badge className="ml-1 border-slate-200 bg-slate-100 text-slate-700 text-[10px]">{publishedAssessments.length}</Badge>
          </TabsTrigger>

          <TabsTrigger value="results" className="text-xs sm:text-sm gap-1.5 rounded-lg">
            <Users className="w-3.5 h-3.5" />
            Results/Attempts
            <Badge className="ml-1 border-slate-200 bg-slate-100 text-slate-700 text-[10px]">{attemptRows.length}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="create" className="mt-4 space-y-4">
          <Card className="border-slate-200 bg-white shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    {editingAssessmentId ? 'Edit Assessment Draft' : 'Create Assessment'}
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Manual creation is the primary flow. AI assist is optional and does not auto-publish.
                  </CardDescription>
                </div>
                {editingAssessmentId && (
                  <Button variant="outline" size="sm" onClick={resetForm}>
                    Cancel Edit
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Title</Label>
                  <Input
                    value={form.title}
                    onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="Assessment title"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Subject</Label>
                  <Input
                    list="faculty-subject-options"
                    value={form.subject}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        subject: e.target.value,
                        module: '',
                        topic: '',
                        subtopic: '',
                        sourceFileIds: [],
                      }))
                    }
                    placeholder={loadingSubjects ? 'Loading subjects...' : 'Select or type subject'}
                  />
                  <datalist id="faculty-subject-options">
                    {subjectOptions.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                  <p className="text-[11px] text-slate-500">
                    You can type a custom subject if it is not listed.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label>Module</Label>
                  <Input
                    list="faculty-module-options"
                    value={form.module}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        module: e.target.value,
                        topic: '',
                        subtopic: '',
                      }))
                    }
                    placeholder="Module name"
                  />
                  <datalist id="faculty-module-options">
                    {chapterOptions.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                  {loadingChapters && form.subject.trim() && (
                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Loading module suggestions...
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Topic</Label>
                  <Input
                    list="faculty-topic-options"
                    value={form.topic}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        topic: e.target.value,
                        subtopic: '',
                      }))
                    }
                    placeholder="Topic"
                  />
                  <datalist id="faculty-topic-options">
                    {topicOptions.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                  {loadingTopics && form.subject.trim() && form.module.trim() && (
                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Loading topic suggestions...
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Subtopic</Label>
                  <Input
                    list="faculty-subtopic-options"
                    value={form.subtopic}
                    onChange={(e) => setForm((prev) => ({ ...prev, subtopic: e.target.value }))}
                    placeholder="Subtopic"
                  />
                  <datalist id="faculty-subtopic-options">
                    {subtopicOptions.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label>Difficulty</Label>
                    <Select
                      value={form.difficulty}
                      onValueChange={(value) => setForm((prev) => ({ ...prev, difficulty: value as any }))}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Easy">Easy</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Hard">Hard</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Time Limit (min)</Label>
                    <Input
                      type="number"
                      min={5}
                      max={240}
                      value={form.timeLimitMinutes}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          timeLimitMinutes: Number(e.target.value || 30),
                        }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  placeholder="Short description for faculty context"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Instructions</Label>
                <Textarea
                  value={form.instructions}
                  onChange={(e) => setForm((prev) => ({ ...prev, instructions: e.target.value }))}
                  rows={2}
                  placeholder="Optional student instructions"
                />
              </div>

              <div className="space-y-2">
                <Label>Source Files (optional)</Label>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 max-h-40 overflow-y-auto space-y-1.5">
                  {form.subject && selectedFiles.length === 0 && (
                    <p className="text-xs text-slate-500">No indexed source files found for this subject.</p>
                  )}
                  {!form.subject && (
                    <p className="text-xs text-slate-500">Select a subject to load source files.</p>
                  )}

                  {selectedFiles.map((file) => {
                    const checked = form.sourceFileIds.includes(file.id);
                    return (
                      <label key={file.id} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setForm((prev) => {
                              const exists = prev.sourceFileIds.includes(file.id);
                              return {
                                ...prev,
                                sourceFileIds: exists
                                  ? prev.sourceFileIds.filter((id) => id !== file.id)
                                  : [...prev.sourceFileIds, file.id],
                              };
                            });
                          }}
                        />
                        <span className="truncate">{file.title}</span>
                        <Badge variant="outline" className="ml-auto text-[10px]">{file.file_type}</Badge>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
                <button
                  type="button"
                  className="w-full flex items-center justify-between text-sm font-medium text-slate-800"
                  onClick={() => setAiAssistEnabled((prev) => !prev)}
                >
                  <span className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-indigo-600" /> Optional AI-Assisted Draft
                  </span>
                  <Badge className="border-slate-200 bg-white text-slate-700">{aiAssistEnabled ? 'Enabled' : 'Disabled'}</Badge>
                </button>

                {aiAssistEnabled && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs text-slate-600">
                      Add faculty guidance, generate AI suggestions, then review and edit manually before saving.
                    </p>
                    <Textarea
                      rows={4}
                      value={aiManualInput}
                      onChange={(e) => setAiManualInput(e.target.value)}
                      placeholder="Describe expected concepts, constraints, and framing for AI suggestions..."
                    />
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        max={30}
                        value={aiQuestionCount}
                        onChange={(e) => setAiQuestionCount(Number(e.target.value || 5))}
                        className="w-24"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 gap-1"
                        disabled={aiGenerating}
                        onClick={handleGenerateAiDraft}
                      >
                        {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Generate AI Suggestion
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">Manual Questions</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1"
                    onClick={() => setForm((prev) => ({ ...prev, questions: [...prev.questions, INITIAL_QUESTION()] }))}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Question
                  </Button>
                </div>

                <div className="space-y-3">
                  {form.questions.map((question, qIndex) => (
                    <Card key={`question-${qIndex}`} className="border-slate-200">
                      <CardContent className="pt-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-slate-600">Question {qIndex + 1}</p>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant={mathPreviewIndex === qIndex ? "default" : "ghost"}
                              className="h-7 text-xs gap-1"
                              title="Toggle math preview"
                              onClick={() => setMathPreviewIndex(mathPreviewIndex === qIndex ? null : qIndex)}
                            >
                              <Sigma className="w-3 h-3" />
                              {mathPreviewIndex === qIndex ? 'Edit' : 'Preview'}
                            </Button>
                            {form.questions.length > 1 && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-red-600 hover:text-red-700"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    questions: prev.questions.filter((_, index) => index !== qIndex),
                                  }))
                                }
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        </div>

                        {/* Math hint */}
                        {mathPreviewIndex !== qIndex && (
                          <p className="text-[10px] text-muted-foreground">
                            Tip: Use <code className="bg-muted px-1 rounded text-[10px]">$...$</code> for inline math and <code className="bg-muted px-1 rounded text-[10px]">$$...$$</code> for block equations.
                          </p>
                        )}

                        {mathPreviewIndex === qIndex ? (
                          <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 min-h-[60px]">
                            <MathMarkdown>{question.question || '*No question text entered*'}</MathMarkdown>
                          </div>
                        ) : (
                          <Textarea
                            rows={2}
                            value={question.question}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                questions: prev.questions.map((q, index) =>
                                  index === qIndex ? { ...q, question: e.target.value } : q,
                                ),
                              }))
                            }
                            placeholder="Question prompt (supports $LaTeX$ math)"
                          />
                        )}

                        {/* Image upload for question */}
                        <div className="flex items-center gap-2">
                          <input
                            type="file"
                            id={`q-image-${qIndex}`}
                            accept="image/*,video/mp4,video/webm"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              if (file) {
                                const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
                                setForm((prev) => ({
                                  ...prev,
                                  questions: prev.questions.map((q, index) =>
                                    index === qIndex ? { ...q, imageFile: file, imagePreview: preview } : q,
                                  ),
                                }));
                              }
                              e.target.value = '';
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1"
                            onClick={() => document.getElementById(`q-image-${qIndex}`)?.click()}
                          >
                            <Image className="w-3 h-3" /> Attach Image/Video
                          </Button>
                          {question.imageFile && (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="truncate max-w-[120px]">{question.imageFile.name}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((q, index) =>
                                      index === qIndex ? { ...q, imageFile: null, imagePreview: undefined } : q,
                                    ),
                                  }))
                                }
                                className="text-red-500 hover:text-red-700"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                        {question.imagePreview && (
                          <img
                            src={question.imagePreview}
                            alt={`Question ${qIndex + 1} attachment`}
                            className="max-h-32 rounded-lg border border-border object-contain"
                          />
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {question.options.map((option, optIndex) => (
                            <div key={`opt-${qIndex}-${optIndex}`} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`correct-${qIndex}`}
                                checked={question.correctIndex === optIndex}
                                onChange={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((q, index) =>
                                      index === qIndex ? { ...q, correctIndex: optIndex } : q,
                                    ),
                                  }))
                                }
                              />
                              <Input
                                value={option}
                                onChange={(e) =>
                                  setForm((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((q, index) =>
                                      index === qIndex
                                        ? {
                                            ...q,
                                            options: q.options.map((opt, i) => (i === optIndex ? e.target.value : opt)),
                                          }
                                        : q,
                                    ),
                                  }))
                                }
                                placeholder={`Option ${optIndex + 1}`}
                              />
                            </div>
                          ))}
                        </div>

                        <Textarea
                          rows={2}
                          value={question.explanation}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              questions: prev.questions.map((q, index) =>
                                index === qIndex ? { ...q, explanation: e.target.value } : q,
                              ),
                            }))
                          }
                          placeholder="Optional explanation"
                        />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>

              {formErrors.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 space-y-1">
                  <p className="font-semibold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Validation</p>
                  {formErrors.slice(0, 6).map((error, idx) => (
                    <p key={`error-${idx}`}>• {error}</p>
                  ))}
                  {formErrors.length > 6 && <p>• +{formErrors.length - 6} more</p>}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <Button variant="outline" disabled={saving} onClick={resetForm}>Reset</Button>
                {!editingAssessmentId ? (
                  <Button disabled={!canSave} onClick={handleCreate} className="gap-1 bg-slate-900 hover:bg-slate-800">
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Draft
                  </Button>
                ) : (
                  <Button
                    disabled={!canSave}
                    onClick={() => setConfirmAction({ type: 'update', assessmentId: editingAssessmentId })}
                    className="gap-1 bg-slate-900 hover:bg-slate-800"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardCheck className="w-3.5 h-3.5" />}
                    Update Draft
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="drafts" className="mt-4 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <Input
              className="pl-8"
              placeholder="Search drafts by title/module/topic"
              value={searchDrafts}
              onChange={(e) => setSearchDrafts(e.target.value)}
            />
          </div>

          {loadingAssessments ? (
            <Card className="border-slate-200 bg-white"><CardContent className="py-10 flex justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin mr-2" />Loading drafts...</CardContent></Card>
          ) : filteredDrafts.length === 0 ? (
            <Card className="border-slate-200 bg-white"><CardContent className="py-10 text-center text-sm text-slate-600">No drafts found.</CardContent></Card>
          ) : (
            filteredDrafts.map((assessment) => renderAssessmentCard(assessment, 'draft'))
          )}
        </TabsContent>

        <TabsContent value="published" className="mt-4 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <Input
              className="pl-8"
              placeholder="Search published assessments"
              value={searchPublished}
              onChange={(e) => setSearchPublished(e.target.value)}
            />
          </div>

          {loadingAssessments ? (
            <Card className="border-slate-200 bg-white"><CardContent className="py-10 flex justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin mr-2" />Loading published...</CardContent></Card>
          ) : filteredPublished.length === 0 ? (
            <Card className="border-slate-200 bg-white"><CardContent className="py-10 text-center text-sm text-slate-600">No published assessments yet.</CardContent></Card>
          ) : (
            filteredPublished.map((assessment) => renderAssessmentCard(assessment, 'published'))
          )}
        </TabsContent>

        <TabsContent value="results" className="mt-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            <Card className="border-slate-200 bg-white/95 shadow-sm">
              <CardContent className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Attempts</p>
                <p className="text-lg font-semibold text-slate-900">{resultStats.totalAttempts}</p>
              </CardContent>
            </Card>
            <Card className="border-slate-200 bg-white/95 shadow-sm">
              <CardContent className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Students</p>
                <p className="text-lg font-semibold text-slate-900">{resultStats.uniqueStudents}</p>
              </CardContent>
            </Card>
            <Card className="border-slate-200 bg-white/95 shadow-sm">
              <CardContent className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Avg Score</p>
                <p className="text-lg font-semibold text-slate-900">{resultStats.averagePercentage}%</p>
              </CardContent>
            </Card>
            <Card className="border-red-200 bg-red-50/70 shadow-sm">
              <CardContent className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-red-700">Need Support</p>
                <p className="text-lg font-semibold text-red-800">{resultStats.atRiskCount}</p>
              </CardContent>
            </Card>
            <Card className="border-emerald-200 bg-emerald-50/70 shadow-sm">
              <CardContent className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-emerald-700">High Performers</p>
                <p className="text-lg font-semibold text-emerald-800">{resultStats.excellenceCount}</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <Input
                className="pl-8"
                placeholder="Search attempts by student/subject"
                value={searchAttempts}
                onChange={(e) => setSearchAttempts(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-9"
              onClick={loadAttempts}
              disabled={loadingAttempts}
            >
              {loadingAttempts && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}
              Refresh Results
            </Button>
          </div>

          <Card className="border-slate-200 bg-white shadow-sm">
            <CardContent className="p-0">
              <div className="grid grid-cols-12 gap-2 px-3 py-2 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                <div className="col-span-3">Student</div>
                <div className="col-span-2">Subject</div>
                <div className="col-span-2">Score</div>
                <div className="col-span-2">Level</div>
                <div className="col-span-2">Attempt Date</div>
                <div className="col-span-1 text-right">Feedback</div>
              </div>

              {loadingAttempts ? (
                <div className="py-10 flex justify-center text-slate-500 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading attempts...
                </div>
              ) : filteredAttempts.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-600">No attempt data found.</div>
              ) : (
                filteredAttempts.slice(0, 200).map((row) => {
                  const feedbackRows = feedbackByAttempt[row.id] || (Array.isArray(row.feedback) ? row.feedback : []);
                  const draft = feedbackDraftByAttempt[row.id] || {
                    feedback_text: '',
                    resources: '',
                    flag: 'reviewed',
                  };

                  return (
                    <div key={row.id} className="border-b border-slate-100">
                      <div className="grid grid-cols-12 gap-2 px-3 py-2.5 text-sm">
                        <div className="col-span-3 text-slate-900 font-medium truncate">{row.student_name}</div>
                        <div className="col-span-2 text-slate-700 capitalize">{row.workspace}</div>
                        <div className="col-span-2 text-slate-900 font-semibold">{row.score}/{row.total_questions} ({row.percentage}%)</div>
                        <div className="col-span-2">
                          <Badge variant="outline" className="text-[10px]">
                            {row.recommendation_level}
                          </Badge>
                        </div>
                        <div className="col-span-2 text-slate-600 text-xs">{new Date(row.created_at).toLocaleString()}</div>
                        <div className="col-span-1 flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => void toggleAttemptFeedbackPanel(row.id)}
                          >
                            {feedbackRows.length > 0 ? `View (${feedbackRows.length})` : 'Add'}
                          </Button>
                        </div>
                      </div>

                      {expandedAttemptId === row.id && (
                        <div className="px-3 pb-3">
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
                            <div>
                              <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Faculty Feedback History</p>
                              {feedbackLoadingAttemptId === row.id ? (
                                <p className="mt-2 text-xs text-slate-500 flex items-center"><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> Loading feedback...</p>
                              ) : feedbackRows.length === 0 ? (
                                <p className="mt-2 text-xs text-slate-500">No feedback submitted yet for this attempt.</p>
                              ) : (
                                <div className="mt-2 space-y-2">
                                  {feedbackRows.slice(0, 5).map((feedback) => (
                                    <div key={feedback.id} className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-semibold text-slate-800">{feedback.faculty_name || 'Faculty'}</p>
                                        <p className="text-[10px] text-slate-500">{new Date(feedback.created_at).toLocaleString()}</p>
                                      </div>
                                      <p className="mt-1 text-xs text-slate-700 whitespace-pre-wrap">{feedback.feedback_text}</p>
                                      {(feedback.resources || feedback.flag) && (
                                        <p className="mt-1 text-[11px] text-slate-500">
                                          {feedback.flag ? `Flag: ${feedback.flag}` : ''}
                                          {feedback.resources ? `${feedback.flag ? ' | ' : ''}Resources: ${feedback.resources}` : ''}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                              <div className="md:col-span-2 space-y-1">
                                <Label className="text-xs">Feedback</Label>
                                <Textarea
                                  rows={3}
                                  value={draft.feedback_text}
                                  onChange={(e) => updateFeedbackDraft(row.id, { feedback_text: e.target.value })}
                                  placeholder="Add coaching feedback for this student attempt"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Resources</Label>
                                <Textarea
                                  rows={3}
                                  value={draft.resources}
                                  onChange={(e) => updateFeedbackDraft(row.id, { resources: e.target.value })}
                                  placeholder="Optional links or material references"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Flag</Label>
                                <Select
                                  value={draft.flag || 'reviewed'}
                                  onValueChange={(value) => updateFeedbackDraft(row.id, { flag: value })}
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select flag" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="reviewed">Reviewed</SelectItem>
                                    <SelectItem value="needs_follow_up">Needs Follow Up</SelectItem>
                                    <SelectItem value="critical_support">Critical Support</SelectItem>
                                    <SelectItem value="excellent_progress">Excellent Progress</SelectItem>
                                  </SelectContent>
                                </Select>
                                <Button
                                  type="button"
                                  className="w-full h-9 mt-1"
                                  onClick={() => void submitAttemptFeedback(row.id)}
                                  disabled={feedbackSavingAttemptId === row.id}
                                >
                                  {feedbackSavingAttemptId === row.id && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}
                                  Submit Feedback
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={statusUpdating || saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={performConfirmAction} disabled={statusUpdating || saving}>
              {(statusUpdating || saving) && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}
              {confirmCopy?.actionLabel || 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
