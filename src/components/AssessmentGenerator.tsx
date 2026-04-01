import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SlidersHorizontal,
  Loader2,
  Check,
  AlertCircle,
  Filter,
  Search,
  BookOpen,
  Files,
  RefreshCw,
  CircleAlert,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { getSubjects, getChapters, getTopics, getFiles, generateAssessment } from '@/api/assessment';
import { AssessmentFile, AssessmentSubject } from '@/types/assessment';
import { QuizQuestion } from '@/data/quizData';

interface AssessmentGeneratorProps {
  onQuizGenerated: (payload: {
    questions: QuizQuestion[];
    attemptId?: string | null;
    workspace: string;
  }) => void;
}

const questionTypeOptions = ['MCQ', 'True/False', 'Explain'];

const resourceTagTone = (file: AssessmentFile) => {
  const value = String(file.resource_type || file.file_type || '').toLowerCase();

  if (value.includes('handout')) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (value.includes('video_transcript') || value.includes('transcript')) return 'border-violet-200 bg-violet-50 text-violet-700';
  if (value.includes('video')) return 'border-blue-200 bg-blue-50 text-blue-700';
  if (value.includes('ppt')) return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-slate-200 bg-slate-50 text-slate-700';
};

export function AssessmentGenerator({ onQuizGenerated }: AssessmentGeneratorProps) {
  const { toast } = useToast();

  const [subjects, setSubjects] = useState<AssessmentSubject[]>([]);
  const [chapters, setChapters] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [files, setFiles] = useState<AssessmentFile[]>([]);

  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedChapter, setSelectedChapter] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);

  const [difficulty, setDifficulty] = useState('Medium');
  const [questionCount, setQuestionCount] = useState(8);
  const [questionTypes, setQuestionTypes] = useState<string[]>(['MCQ']);

  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const [subjectLoadError, setSubjectLoadError] = useState<string | null>(null);
  const [chapterLoadError, setChapterLoadError] = useState<string | null>(null);
  const [fileLoadError, setFileLoadError] = useState<string | null>(null);
  const [topicLoadError, setTopicLoadError] = useState<string | null>(null);

  const [fileSearch, setFileSearch] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState('all');
  const [showFilesPanel, setShowFilesPanel] = useState(false);

  const generateInFlightRef = useRef(false);

  const hasSyllabusFlow = chapters.length > 0;
  const hasSelectedFiles = selectedFileIds.length > 0;

  const loadSubjects = async () => {
    setLoadingSubjects(true);
    setSubjectLoadError(null);

    try {
      const data = await getSubjects();
      setSubjects(Array.isArray(data) ? data : []);
    } catch (error: any) {
      setSubjects([]);
      setSubjectLoadError(String(error?.message || 'Unable to load subjects'));
    } finally {
      setLoadingSubjects(false);
    }
  };

  const loadScopeForSubject = async (subject: string) => {
    setLoadingChapters(true);
    setLoadingFiles(true);
    setChapterLoadError(null);
    setFileLoadError(null);

    try {
      const [chapterData, fileData] = await Promise.all([
        getChapters(subject),
        getFiles(subject),
      ]);

      setChapters(Array.isArray(chapterData) ? chapterData : []);
      setFiles(Array.isArray(fileData) ? fileData : []);
    } catch (error: any) {
      setChapters([]);
      setFiles([]);
      const message = String(error?.message || 'Unable to load chapter/file metadata');
      setChapterLoadError(message);
      setFileLoadError(message);
    } finally {
      setLoadingChapters(false);
      setLoadingFiles(false);
    }
  };

  const loadTopicsForChapter = async (subject: string, chapter: string) => {
    setLoadingTopics(true);
    setTopicLoadError(null);

    try {
      const topicData = await getTopics(subject, chapter);
      setTopics(Array.isArray(topicData) ? topicData : []);
    } catch (error: any) {
      setTopics([]);
      setTopicLoadError(String(error?.message || 'Unable to load subtopics'));
    } finally {
      setLoadingTopics(false);
    }
  };

  useEffect(() => {
    void loadSubjects();
  }, []);

  useEffect(() => {
    if (!selectedSubject) {
      setChapters([]);
      setTopics([]);
      setFiles([]);
      setSelectedChapter('');
      setSelectedTopic('');
      setSelectedFileIds([]);
      return;
    }

    setSelectedChapter('');
    setSelectedTopic('');
    setSelectedFileIds([]);
    void loadScopeForSubject(selectedSubject);
  }, [selectedSubject]);

  useEffect(() => {
    if (!selectedSubject || !selectedChapter) {
      setTopics([]);
      setTopicLoadError(null);
      return;
    }

    void loadTopicsForChapter(selectedSubject, selectedChapter);
  }, [selectedSubject, selectedChapter]);

  const availableFileTypes = useMemo(() => {
    const values = new Set<string>();
    files.forEach((file) => {
      const normalized = String(file.resource_type || file.file_type || 'resource').toUpperCase();
      values.add(normalized);
    });
    return Array.from(values).sort();
  }, [files]);

  const filteredFiles = useMemo(() => {
    const needle = fileSearch.trim().toLowerCase();

    return files.filter((file) => {
      const normalizedType = String(file.resource_type || file.file_type || 'resource').toUpperCase();
      const matchesType = fileTypeFilter === 'all' || normalizedType === fileTypeFilter;
      const matchesSearch = !needle
        || String(file.title || '').toLowerCase().includes(needle)
        || String(file.file_name || '').toLowerCase().includes(needle)
        || String(file.file_type || '').toLowerCase().includes(needle)
        || String(file.resource_type || '').toLowerCase().includes(needle);
      return matchesType && matchesSearch;
    });
  }, [files, fileSearch, fileTypeFilter]);

  const selectedFilesMeta = useMemo(() => {
    const selectedSet = new Set(selectedFileIds);
    return files.filter((file) => selectedSet.has(file.id));
  }, [files, selectedFileIds]);

  const toggleFileSelection = (fileId: string) => {
    setSelectedFileIds((current) =>
      current.includes(fileId)
        ? current.filter((id) => id !== fileId)
        : [...current, fileId],
    );
  };

  const handleGenerate = async () => {
    if (generateInFlightRef.current || isGenerating) return;

    if (!selectedSubject) {
      toast({
        title: 'Select a subject',
        description: 'Choose a subject/workspace first.',
        variant: 'destructive',
      });
      return;
    }

    if (hasSyllabusFlow && !selectedChapter) {
      toast({
        title: 'Select a chapter',
        description: 'Syllabus structure is available, so chapter selection is required unless you choose files.',
        variant: 'destructive',
      });
      return;
    }

    if (hasSyllabusFlow && topics.length > 0 && !selectedTopic) {
      toast({
        title: 'Select a subtopic',
        description: 'Choose a subtopic to keep quiz generation syllabus-aligned.',
        variant: 'destructive',
      });
      return;
    }

    if (!selectedChapter && !hasSelectedFiles) {
      toast({
        title: 'Select source scope',
        description: 'Pick chapter/subtopic or at least one file/resource.',
        variant: 'destructive',
      });
      return;
    }

    generateInFlightRef.current = true;
    setIsGenerating(true);

    try {
      const response = await generateAssessment({
        subject: selectedSubject,
        chapter: selectedChapter || undefined,
        topic: selectedTopic || undefined,
        subtopic: selectedTopic || undefined,
        difficulty,
        questionCount,
        questionTypes,
        sourceFileIds: hasSelectedFiles ? selectedFileIds : undefined,
      });

      if (!response.success || !Array.isArray(response.questions) || response.questions.length === 0) {
        toast({
          title: 'Quiz generation failed',
          description: response.error || 'No valid questions were generated for the selected scope.',
          variant: 'destructive',
        });
        return;
      }

      const mappedQuestions: QuizQuestion[] = response.questions.map((q, idx) => ({
        id: Date.now() + idx,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        difficulty: (['Easy', 'Medium', 'Hard'].includes(q.difficulty) ? q.difficulty : 'Medium') as any,
        topic: selectedTopic || selectedChapter || 'General',
      }));

      toast({
        title: 'Assessment ready',
        description: `Generated ${mappedQuestions.length} questions from parsed knowledge-base content.`,
      });

      onQuizGenerated({
        questions: mappedQuestions,
        attemptId: response.attempt_id || null,
        workspace: selectedSubject,
      });
    } catch (error: any) {
      toast({
        title: 'Generation error',
        description: String(error?.message || 'Failed to generate assessment'),
        variant: 'destructive',
      });
    } finally {
      generateInFlightRef.current = false;
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Self-Assessment Builder</h2>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm">
          Select scope first: subject, chapter, subtopic, and optional files. Quiz generation uses parsed content and syllabus structure when available.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="border-b border-slate-100 bg-slate-50/70 pb-3">
            <CardTitle className="text-sm font-semibold text-slate-900">1. Scope Selection</CardTitle>
            <CardDescription className="text-xs">Subject, chapter, subtopic, and optional file filters.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-[11px] uppercase tracking-wide text-slate-500">Subject</Label>
                {subjectLoadError && (
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={() => void loadSubjects()}>
                    <RefreshCw className="mr-1 h-3 w-3" /> Retry
                  </Button>
                )}
              </div>

              <Select value={selectedSubject} onValueChange={setSelectedSubject}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder={loadingSubjects ? 'Loading subjects...' : 'Select subject'} />
                </SelectTrigger>
                <SelectContent>
                  {subjects.map((subject) => (
                    <SelectItem key={subject.workspace} value={subject.workspace} className="text-sm">
                      <div className="flex min-w-[220px] items-center justify-between">
                        <span className="capitalize">{subject.workspace}</span>
                        <Badge variant="secondary" className="ml-2 text-[10px]">{subject.file_count} files</Badge>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {subjectLoadError && (
                <p className="flex items-center gap-1 text-xs text-red-600"><AlertCircle className="h-3.5 w-3.5" /> {subjectLoadError}</p>
              )}

              {!loadingSubjects && !subjectLoadError && subjects.length === 0 && (
                <p className="flex items-center gap-1 text-xs text-amber-700"><CircleAlert className="h-3.5 w-3.5" /> No processed subjects found yet.</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-[11px] uppercase tracking-wide text-slate-500">Chapter</Label>
                  {chapterLoadError && selectedSubject && (
                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={() => void loadScopeForSubject(selectedSubject)}>
                      <RefreshCw className="mr-1 h-3 w-3" /> Retry
                    </Button>
                  )}
                </div>

                <Select
                  value={selectedChapter}
                  onValueChange={(value) => {
                    setSelectedChapter(value);
                    setSelectedTopic('');
                  }}
                  disabled={!selectedSubject || loadingChapters || chapters.length === 0}
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue
                      placeholder={
                        !selectedSubject
                          ? 'Select subject first'
                          : loadingChapters
                            ? 'Loading chapters...'
                            : chapters.length === 0
                              ? 'No syllabus chapters found'
                              : 'Select chapter'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {chapters.map((chapter) => (
                      <SelectItem key={chapter} value={chapter}>{chapter}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {chapterLoadError && (
                  <p className="flex items-center gap-1 text-xs text-red-600"><AlertCircle className="h-3.5 w-3.5" /> {chapterLoadError}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-[11px] uppercase tracking-wide text-slate-500">Subtopic</Label>
                  {topicLoadError && selectedSubject && selectedChapter && (
                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={() => void loadTopicsForChapter(selectedSubject, selectedChapter)}>
                      <RefreshCw className="mr-1 h-3 w-3" /> Retry
                    </Button>
                  )}
                </div>

                <Select
                  value={selectedTopic}
                  onValueChange={setSelectedTopic}
                  disabled={!selectedChapter || loadingTopics || topics.length === 0}
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue
                      placeholder={
                        !selectedChapter
                          ? 'Select chapter first'
                          : loadingTopics
                            ? 'Loading subtopics...'
                            : topics.length === 0
                              ? 'No subtopics available'
                              : 'Select subtopic'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {topics.map((topic) => (
                      <SelectItem key={topic} value={topic}>{topic}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {topicLoadError && (
                  <p className="flex items-center gap-1 text-xs text-red-600"><AlertCircle className="h-3.5 w-3.5" /> {topicLoadError}</p>
                )}
              </div>
            </div>

            {selectedSubject && !loadingChapters && chapters.length === 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800">
                <p className="flex items-center gap-1.5 font-medium"><Info className="h-3.5 w-3.5" /> No syllabus structure found for this subject.</p>
                <p className="mt-1">You can still generate a quiz by selecting one or more parsed files/resources below.</p>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-slate-500">
                  <Files className="h-3.5 w-3.5" /> Optional Files/Resources
                </Label>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="border-slate-200 bg-white text-[10px] text-slate-700">
                    {selectedFileIds.length} selected
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => setShowFilesPanel((prev) => !prev)}
                  >
                    {showFilesPanel ? 'Hide' : 'Browse'}
                  </Button>
                </div>
              </div>

              {showFilesPanel && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <Input
                        value={fileSearch}
                        onChange={(e) => setFileSearch(e.target.value)}
                        className="h-8 pl-8 text-xs"
                        placeholder="Search files"
                      />
                    </div>

                    <Select value={fileTypeFilter} onValueChange={setFileTypeFilter}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Filter by file type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All file types</SelectItem>
                        {availableFileTypes.map((type) => (
                          <SelectItem key={type} value={type}>{type}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                    {loadingFiles ? (
                      <div className="flex items-center justify-center py-8 text-sm text-slate-500">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading files...
                      </div>
                    ) : fileLoadError ? (
                      <div className="px-4 py-8 text-center text-sm text-red-600">{fileLoadError}</div>
                    ) : filteredFiles.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">No files match current search/filter.</div>
                    ) : (
                      <div className="space-y-1.5 p-2">
                        {filteredFiles.map((file) => {
                          const selected = selectedFileIds.includes(file.id);
                          return (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => toggleFileSelection(file.id)}
                              className={cn(
                                'w-full rounded-md border px-2.5 py-2 text-left transition-colors',
                                selected
                                  ? 'border-sky-200 bg-sky-50'
                                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className={cn('truncate text-xs font-medium', selected ? 'text-sky-900' : 'text-slate-700')}>
                                    {file.title}
                                  </p>
                                  <p className="mt-0.5 text-[10px] text-slate-500">
                                    {file.file_name || file.file_type} - {new Date(file.created_at).toLocaleDateString()}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1">
                                  <Badge variant="outline" className={cn('text-[10px] capitalize', resourceTagTone(file))}>
                                    {String(file.resource_type || file.file_type || 'resource').replace(/_/g, ' ')}
                                  </Badge>
                                  {selected && <Check className="h-3.5 w-3.5 text-sky-700" />}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!showFilesPanel && hasSelectedFiles && (
                <p className="text-xs text-slate-600">
                  {selectedFilesMeta.slice(0, 2).map((file) => file.title).join(', ')}
                  {selectedFilesMeta.length > 2 ? ` +${selectedFilesMeta.length - 2} more` : ''}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="border-b border-slate-100 bg-slate-50/70 pb-3">
            <CardTitle className="text-sm font-semibold text-slate-900">2. Quiz Configuration</CardTitle>
            <CardDescription className="text-xs">Difficulty, question count, and question types.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-4">
            <div className="space-y-2.5">
              <Label className="text-[11px] uppercase tracking-wide text-slate-500">Difficulty</Label>
              <ToggleGroup type="single" value={difficulty} onValueChange={(value) => value && setDifficulty(value)} className="w-full justify-start gap-2">
                <ToggleGroupItem value="Easy" className="h-9 flex-1 rounded-lg border border-slate-200 text-xs data-[state=on]:border-emerald-200 data-[state=on]:bg-emerald-50 data-[state=on]:text-emerald-700">Easy</ToggleGroupItem>
                <ToggleGroupItem value="Medium" className="h-9 flex-1 rounded-lg border border-slate-200 text-xs data-[state=on]:border-amber-200 data-[state=on]:bg-amber-50 data-[state=on]:text-amber-700">Medium</ToggleGroupItem>
                <ToggleGroupItem value="Hard" className="h-9 flex-1 rounded-lg border border-slate-200 text-xs data-[state=on]:border-red-200 data-[state=on]:bg-red-50 data-[state=on]:text-red-700">Hard</ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-3 border-t border-dashed pt-4">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] uppercase tracking-wide text-slate-500">Question Count</Label>
                <Badge variant="secondary" className="bg-slate-100 text-slate-700">{questionCount}</Badge>
              </div>
              <Slider value={[questionCount]} onValueChange={(values) => setQuestionCount(values[0])} min={3} max={20} step={1} />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>3</span>
                <span>10</span>
                <span>20</span>
              </div>
            </div>

            <div className="space-y-3 border-t border-dashed pt-4">
              <Label className="text-[11px] uppercase tracking-wide text-slate-500">Question Types</Label>
              <div className="flex flex-wrap gap-2">
                {questionTypeOptions.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setQuestionTypes((current) => {
                        if (current.includes(type)) {
                          return current.length > 1 ? current.filter((entry) => entry !== type) : current;
                        }
                        return [...current, type];
                      });
                    }}
                    className={cn(
                      'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                      questionTypes.includes(type)
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                    )}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
              <p className="flex items-center gap-1 font-medium text-slate-800"><Filter className="h-3.5 w-3.5" /> Generation Scope</p>
              <p>Subject: <span className="font-medium text-slate-800">{selectedSubject || 'Not selected'}</span></p>
              <p>Chapter: <span className="font-medium text-slate-800">{selectedChapter || 'Not selected'}</span></p>
              <p>Subtopic: <span className="font-medium text-slate-800">{selectedTopic || 'Not selected'}</span></p>
              <p>Selected resources: <span className="font-medium text-slate-800">{selectedFileIds.length}</span></p>
              {hasSyllabusFlow ? (
                <p className="text-emerald-700">Syllabus structure available: chapter/subtopic selection will be used directly.</p>
              ) : (
                <p className="text-amber-700">No syllabus structure detected: generation will rely on selected parsed file content.</p>
              )}
              {hasSelectedFiles && (
                <p className="text-sky-700">Selected resources are sent as sourceFileIds for grounded quiz generation.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-2 pt-1">
        <Button
          onClick={handleGenerate}
          disabled={isGenerating || !selectedSubject}
          className="h-11 w-full gap-2 rounded-xl bg-sky-600 text-sm font-semibold text-white hover:bg-sky-700"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Generating quiz...
            </>
          ) : (
            <>
              <SlidersHorizontal className="h-4 w-4" /> Generate Self-Assessment
            </>
          )}
        </Button>

        {!selectedSubject && (
          <p className="flex items-center gap-1 text-xs text-amber-700">
            <AlertCircle className="h-3.5 w-3.5" /> Select a subject to begin.
          </p>
        )}

        {selectedSubject && hasSyllabusFlow && (!selectedChapter || (topics.length > 0 && !selectedTopic)) && (
          <p className="flex items-center gap-1 text-xs text-amber-700">
            <BookOpen className="h-3.5 w-3.5" /> Choose chapter/subtopic for syllabus-aligned generation.
          </p>
        )}

        {selectedSubject && !hasSyllabusFlow && !hasSelectedFiles && (
          <p className="flex items-center gap-1 text-xs text-amber-700">
            <Files className="h-3.5 w-3.5" /> Select at least one file/resource because syllabus structure is unavailable.
          </p>
        )}
      </div>
    </div>
  );
}
