import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  Layers,
  Loader2,
  NotebookText,
  RefreshCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import { useAuth } from '@/auth/AuthContext';
import {
  KnowledgeBaseItem,
  KnowledgeBaseItemDetails,
  KnowledgeBaseResourceType,
  KnowledgeBaseSection,
  normalizeProcessingStatus,
  ProcessingStatus,
  useKnowledgeBase,
} from '@/hooks/useKnowledgeBase';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import VideoPlayerModal, { type TranscriptSegment } from '@/components/shared/VideoPlayerModal';
import PDFViewerModal from '@/components/shared/PDFViewerModal';
import { toPublicFileUrl } from '@/lib/fileUrl';

interface FacultyKnowledgeBaseProps {
  workspace: 'mathematics' | 'communication' | null;
}

type TabKey = 'all-files' | 'handouts' | 'parsed-syllabus';

const DEFAULT_STATUS_COUNTS = {
  pending: 0,
  processing: 0,
  indexed: 0,
  failed: 0,
  total: 0,
};

function parseJson<T>(value: unknown): T | null {
  if (!value) return null;
  if (typeof value === 'object') return value as T;
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function toMb(size?: number): string {
  const n = Number(size || 0);
  if (!Number.isFinite(n) || n <= 0) return '-';
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function getFileIcon(type: string) {
  const t = String(type || '').toLowerCase();
  if (t.includes('video')) return <Video className="h-4 w-4 text-blue-600" />;
  if (t.includes('transcript') || t.includes('srt') || t.includes('vtt')) {
    return <NotebookText className="h-4 w-4 text-violet-700" />;
  }
  if (t.includes('ppt') || t.includes('presentation')) {
    return <Layers className="h-4 w-4 text-orange-600" />;
  }
  if (t.includes('handout')) return <BookOpen className="h-4 w-4 text-emerald-700" />;
  return <FileText className="h-4 w-4 text-muted-foreground" />;
}

function getParseBadge(parseStatus?: KnowledgeBaseItem['parse_status']) {
  const value = String(parseStatus || 'pending').toLowerCase();

  if (value === 'completed' || value === 'cached') {
    return (
      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
        Parsed
      </Badge>
    );
  }

  if (value === 'parsing' || value === 'processing') {
    return (
      <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
        <Loader2 className="mr-1 h-3 w-3 animate-spin" /> Parsing
      </Badge>
    );
  }

  if (value === 'failed') {
    return (
      <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">
        Parse Failed
      </Badge>
    );
  }

  // 'pending', 'uploaded', or anything else
  return (
    <Badge variant="outline" className="border-border bg-muted/50 text-foreground/80">
      Parse Pending
    </Badge>
  );
}

function getIndexBadge(status?: string, parseStatus?: KnowledgeBaseItem['parse_status']) {
  const normalized = normalizeProcessingStatus(status as ProcessingStatus | 'processed' | undefined, parseStatus);

  if (normalized === 'indexed') {
    return (
      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
        Indexed
      </Badge>
    );
  }

  if (normalized === 'processing') {
    return (
      <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
        <Loader2 className="mr-1 h-3 w-3 animate-spin" /> Indexing
      </Badge>
    );
  }

  if (normalized === 'failed') {
    return (
      <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">
        Index Failed
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="border-border bg-muted/50 text-foreground/80">
      Index Pending
    </Badge>
  );
}

function getResourceType(item: KnowledgeBaseItem): string {
  return String(item.resource_type || item.file_type || 'RESOURCE').toUpperCase();
}

function isTranscriptItem(item: KnowledgeBaseItem): boolean {
  const type = getResourceType(item);
  const fileName = `${item.file_name} ${item.title}`.toLowerCase();

  if (type === 'TRANSCRIPT' || type === 'VIDEO_TRANSCRIPT') return true;
  return fileName.includes('transcript') || fileName.endsWith('.srt') || fileName.endsWith('.vtt');
}

function isVideoTranscriptItem(item: KnowledgeBaseItem): boolean {
  const type = getResourceType(item);
  const fileName = `${item.file_name} ${item.title}`.toLowerCase();
  if (type === 'VIDEO_TRANSCRIPT') return true;
  return /video\s*transcript|lecture\s*transcript/.test(fileName);
}

function detectResourceType(fileName: string): KnowledgeBaseResourceType {
  const lower = String(fileName || '').toLowerCase();

  if (/handout|syllabus|curriculum|course.?outline|course.?plan/.test(lower)) return 'HANDOUT';
  if (/video.?transcript|lecture.?transcript|caption|subtitle|closed.?caption/.test(lower)) return 'VIDEO_TRANSCRIPT';
  if (/transcript/.test(lower) || lower.endsWith('.srt') || lower.endsWith('.vtt')) return 'TRANSCRIPT';
  if (/\.mp4$|\.mov$|\.avi$|\.mkv$|\.webm$/.test(lower)) return 'VIDEO';
  if (/\.ppt$|\.pptx$/.test(lower)) return 'PPT';
  if (/note|lecture.?note|\.md$|\.txt$|\.rtf$/.test(lower)) return 'NOTES';

  return 'RESOURCE';
}

function getAiReady(item: KnowledgeBaseItem | null | undefined): boolean {
  if (!item) return false;
  const parse = String(item.parse_status || '').toLowerCase();
  const index = normalizeProcessingStatus(item.processing_status, item.parse_status);
  return (parse === 'completed' || parse === 'cached') && index === 'indexed';
}

interface NormalizedSyllabus {
  subject: string;
  chapters: Array<{ name: string; subtopics: string[] }>;
}

function normalizeSyllabus(item: KnowledgeBaseItem): NormalizedSyllabus {
  const chaptersStructure = parseJson<any>(item.chapters_structure);
  const syllabusModules = parseJson<any>(item.syllabus_modules);

  const subject =
    String(chaptersStructure?.courseName || chaptersStructure?.course_name || '').trim()
    || String(syllabusModules?.courseName || syllabusModules?.course_name || '').trim()
    || item.workspace;

  const rawChapters =
    (Array.isArray(chaptersStructure?.chapters) && chaptersStructure.chapters)
    || (Array.isArray(syllabusModules?.chapters) && syllabusModules.chapters)
    || (Array.isArray(syllabusModules?.modules) && syllabusModules.modules)
    || [];

  const chapters = rawChapters
    .map((entry: any) => {
      const chapterName =
        String(entry?.name || entry?.chapter_name || entry?.module_name || entry?.id || '').trim();

      const subtopicsRaw =
        (Array.isArray(entry?.subtopics) && entry.subtopics)
        || (Array.isArray(entry?.topics) && entry.topics)
        || [];

      const subtopics = subtopicsRaw
        .map((sub: any) => String(sub?.name || sub?.topic_name || sub || '').trim())
        .filter((x: string) => x.length > 0);

      if (!chapterName) return null;
      return { name: chapterName, subtopics };
    })
    .filter(Boolean) as Array<{ name: string; subtopics: string[] }>;

  return { subject, chapters };
}

// ---------------------------------------------------------------------------
// Upload card state shape
// ---------------------------------------------------------------------------
interface UploadCardState {
  fileObj: File | null;
  title: string;
  workspace: 'mathematics' | 'communication';
  isUploading: boolean;
}

const FacultyKnowledgeBase = ({ workspace }: FacultyKnowledgeBaseProps) => {
  const {
    items,
    summary,
    loading,
    error,
    uploadFile,
    deleteItem,
    retryIngestion,
    getItemDetails,
    refetch,
    resolveSection,
  } = useKnowledgeBase(workspace);

  const { user } = useAuth();

  const defaultWs: 'mathematics' | 'communication' =
    workspace === 'mathematics' || workspace === 'communication' ? workspace : 'mathematics';

  // Handout card state
  const [handoutCard, setHandoutCard] = useState<UploadCardState>({
    fileObj: null,
    title: '',
    workspace: defaultWs,
    isUploading: false,
  });
  const handoutFileRef = useRef<HTMLInputElement>(null);

  // Resource card state
  const [resourceCard, setResourceCard] = useState<UploadCardState>({
    fileObj: null,
    title: '',
    workspace: defaultWs,
    isUploading: false,
  });
  const [resourceType, setResourceType] = useState<KnowledgeBaseResourceType>('RESOURCE');
  const resourceFileRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('all-files');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProcessingStatus>('all');

  const [retryingId, setRetryingId] = useState<string | null>(null);

  const [videoModal, setVideoModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
    transcript: TranscriptSegment[];
  }>({ isOpen: false, url: '', title: '', transcript: [] });

  const [pdfModal, setPdfModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
  }>({ isOpen: false, url: '', title: '' });

  const [selectedItem, setSelectedItem] = useState<KnowledgeBaseItem | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<KnowledgeBaseItemDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Sync workspace prop into both card states
  useEffect(() => {
    if (workspace === 'mathematics' || workspace === 'communication') {
      setHandoutCard((prev) => ({ ...prev, workspace }));
      setResourceCard((prev) => ({ ...prev, workspace }));
    }
  }, [workspace]);

  // ---------------------------------------------------------------------------
  // Filtered / derived lists
  // ---------------------------------------------------------------------------
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const q = searchTerm.trim().toLowerCase();
      const inSearch =
        q.length === 0
        || item.title.toLowerCase().includes(q)
        || item.file_name.toLowerCase().includes(q)
        || getResourceType(item).toLowerCase().includes(q);

      const normalized = normalizeProcessingStatus(item.processing_status, item.parse_status);
      const inStatus = statusFilter === 'all' || normalized === statusFilter;

      return inSearch && inStatus;
    });
  }, [items, searchTerm, statusFilter]);

  const handoutItems = useMemo(
    () => filteredItems.filter((item) => resolveSection(item) === 'HANDOUT' || getResourceType(item) === 'HANDOUT'),
    [filteredItems, resolveSection],
  );

  const parsedSyllabusItems = useMemo(
    () => handoutItems.filter((item) => normalizeSyllabus(item).chapters.length > 0),
    [handoutItems],
  );

  const aiReadyCount = useMemo(() => filteredItems.filter(getAiReady).length, [filteredItems]);

  const handoutStats = summary?.HANDOUT || DEFAULT_STATUS_COUNTS;
  const resourceStats = summary?.RESOURCE || DEFAULT_STATUS_COUNTS;

  const tabCounts: Record<TabKey, number> = {
    'all-files': filteredItems.length,
    handouts: handoutItems.length,
    'parsed-syllabus': parsedSyllabusItems.length,
  };

  // ---------------------------------------------------------------------------
  // Upload helpers
  // ---------------------------------------------------------------------------
  const handleHandoutFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setHandoutCard((prev) => ({
      ...prev,
      fileObj: file,
      title: file && !prev.title.trim() ? file.name.replace(/\.[^/.]+$/, '') : prev.title,
    }));
  };

  const handleResourceFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    if (file) setResourceType(detectResourceType(file.name));
    setResourceCard((prev) => ({
      ...prev,
      fileObj: file,
      title: file && !prev.title.trim() ? file.name.replace(/\.[^/.]+$/, '') : prev.title,
    }));
  };

  const handleHandoutUpload = async () => {
    if (!handoutCard.fileObj || !handoutCard.title.trim()) return;
    setHandoutCard((prev) => ({ ...prev, isUploading: true }));

    const success = await uploadFile(
      handoutCard.fileObj,
      handoutCard.title.trim(),
      handoutCard.workspace,
      String(user?.name || 'Faculty').trim() || 'Faculty',
      { contentSection: 'HANDOUT', resourceType: 'HANDOUT' },
    );

    setHandoutCard((prev) => ({ ...prev, isUploading: false }));
    if (success) {
      setHandoutCard((prev) => ({ ...prev, fileObj: null, title: '' }));
      if (handoutFileRef.current) handoutFileRef.current.value = '';
    }
  };

  const handleResourceUpload = async () => {
    if (!resourceCard.fileObj || !resourceCard.title.trim()) return;
    setResourceCard((prev) => ({ ...prev, isUploading: true }));

    const success = await uploadFile(
      resourceCard.fileObj,
      resourceCard.title.trim(),
      resourceCard.workspace,
      String(user?.name || 'Faculty').trim() || 'Faculty',
      { contentSection: 'RESOURCE', resourceType },
    );

    setResourceCard((prev) => ({ ...prev, isUploading: false }));
    if (success) {
      setResourceCard((prev) => ({ ...prev, fileObj: null, title: '' }));
      setResourceType('RESOURCE');
      if (resourceFileRef.current) resourceFileRef.current.value = '';
    }
  };

  // ---------------------------------------------------------------------------
  // Detail / preview helpers
  // ---------------------------------------------------------------------------
  const handleOpenDetails = async (item: KnowledgeBaseItem) => {
    setSelectedItem(item);
    setSelectedDetails(null);
    setDetailsLoading(true);

    const details = await getItemDetails(item.id);
    setSelectedDetails(details);
    setDetailsLoading(false);
  };

  const handleRetry = async (id: string) => {
    setRetryingId(id);
    await retryIngestion(id);
    setRetryingId(null);
  };

  const handlePreviewFile = (item: KnowledgeBaseItem) => {
    const type = getResourceType(item);
    const fileName = (item.file_name || '').toLowerCase();
    const url = toPublicFileUrl(item.file_url) || item.file_url;

    if (type === 'VIDEO' || /\.(mp4|mov|avi|mkv|webm)$/.test(fileName)) {
      setVideoModal({ isOpen: true, url, title: item.title, transcript: [] });
      return;
    }

    if (fileName.endsWith('.pdf') || type === 'HANDOUT') {
      setPdfModal({ isOpen: true, url, title: item.title });
      return;
    }

    handleOpenDetails(item);
  };

  // ---------------------------------------------------------------------------
  // Table renderer
  // ---------------------------------------------------------------------------
  const renderTableRows = (list: KnowledgeBaseItem[]) => {
    if (loading) {
      return (
        <TableRow>
          <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
            <div className="flex items-center justify-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              Loading files...
            </div>
          </TableCell>
        </TableRow>
      );
    }

    if (list.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
            No files found.
          </TableCell>
        </TableRow>
      );
    }

    return list.map((item) => {
      const normalizedStatus = normalizeProcessingStatus(item.processing_status, item.parse_status);
      const isRetrying = retryingId === item.id;
      const aiReady = getAiReady(item);

      return (
        <TableRow key={item.id} className="hover:bg-muted/50">
          <TableCell>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card">
              {getFileIcon(item.file_type)}
            </div>
          </TableCell>

          <TableCell className="max-w-[260px]">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground" title={item.title}>{item.title}</p>
              <p className="truncate text-xs text-muted-foreground" title={item.file_name}>{item.file_name}</p>
            </div>
          </TableCell>

          <TableCell>
            <Badge variant="secondary" className="bg-slate-100 text-foreground/80 text-xs">
              {getResourceType(item)}
            </Badge>
          </TableCell>

          <TableCell className="text-sm text-foreground/80 capitalize">{item.workspace.replace('_', ' ')}</TableCell>

          <TableCell>{getParseBadge(item.parse_status)}</TableCell>

          <TableCell>{getIndexBadge(item.processing_status, item.parse_status)}</TableCell>

          <TableCell>
            {aiReady ? (
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                <CheckCircle2 className="mr-1 h-3 w-3" /> AI Ready
              </Badge>
            ) : (
              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                <Clock3 className="mr-1 h-3 w-3" /> Not Ready
              </Badge>
            )}
          </TableCell>

          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
            {item.created_at ? formatDistanceToNow(new Date(item.created_at), { addSuffix: true }) : '-'}
          </TableCell>

          <TableCell>
            <div className="flex items-center justify-end gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                title="Preview file"
                onClick={() => handlePreviewFile(item)}
              >
                <Eye className="h-4 w-4" />
              </Button>

              {normalizedStatus === 'failed' && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-amber-700"
                  title="Retry failed ingestion"
                  disabled={isRetrying}
                  onClick={() => handleRetry(item.id)}
                >
                  {isRetrying ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-blue-700"
                title="Open file"
                onClick={() => window.open(item.file_url, '_blank')}
              >
                <Download className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-red-700"
                title="Delete file"
                onClick={() => {
                  if (window.confirm('Are you sure you want to delete this file?')) {
                    void deleteItem(item.id);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </TableCell>
        </TableRow>
      );
    });
  };

  const renderFilesTable = (list: KnowledgeBaseItem[]) => (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="w-[46px]" />
            <TableHead>File Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead>Parsing</TableHead>
            <TableHead>Indexing</TableHead>
            <TableHead>AI Ready</TableHead>
            <TableHead>Uploaded</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{renderTableRows(list)}</TableBody>
      </Table>
    </div>
  );

  const detailsStatus = normalizeProcessingStatus(
    selectedDetails?.processingStatus || selectedItem?.processing_status,
    selectedItem?.parse_status,
  );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="page-shell max-w-[1600px] space-y-5">

      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Knowledge Base</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Manage handouts, learning resources, and AI-ready content.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-2" onClick={() => refetch()}>
          <RefreshCcw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {/* Error banner */}
      {error && (
        <Alert variant="destructive" className="border-red-200 bg-red-50">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Could not load knowledge-base data</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Upload cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

        {/* Handout upload card */}
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-1.5">
                <BookOpen className="h-4 w-4 text-emerald-700" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold text-foreground">Handout Upload</CardTitle>
                <CardDescription className="text-xs">
                  Upload course handouts to extract syllabus &amp; modules
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            <div className="space-y-1.5">
              <Label className="text-xs">Document Title</Label>
              <Input
                value={handoutCard.title}
                onChange={(e) => setHandoutCard((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. M1 Linear Algebra Handout"
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Subject / Workspace</Label>
              <Select
                value={handoutCard.workspace}
                onValueChange={(value: 'mathematics' | 'communication') =>
                  setHandoutCard((prev) => ({ ...prev, workspace: value }))
                }
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mathematics">Mathematics</SelectItem>
                  <SelectItem value="communication">Communication</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">File</Label>
              <Input
                ref={handoutFileRef}
                type="file"
                onChange={handleHandoutFileSelect}
                accept=".pdf,.doc,.docx,.txt,.md"
                className="h-9 cursor-pointer text-sm"
              />
            </div>

            {handoutCard.fileObj && (
              <p className="text-xs text-muted-foreground">
                Selected: <span className="font-medium text-foreground">{handoutCard.fileObj.name}</span> ({toMb(handoutCard.fileObj.size)})
              </p>
            )}

            <Button
              className="w-full gap-2 bg-emerald-700 text-white hover:bg-emerald-800"
              disabled={!handoutCard.fileObj || !handoutCard.title.trim() || handoutCard.isUploading}
              onClick={handleHandoutUpload}
            >
              {handoutCard.isUploading ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Uploading...</>
              ) : (
                <><BookOpen className="h-4 w-4" /> Upload Handout</>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Resource upload card */}
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <div className="rounded-lg border border-blue-100 bg-blue-50 p-1.5">
                <Upload className="h-4 w-4 text-blue-700" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold text-foreground">Upload Resources</CardTitle>
                <CardDescription className="text-xs">
                  Add PPTs, videos, transcripts and other learning materials
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Document Title</Label>
                <Input
                  value={resourceCard.title}
                  onChange={(e) => setResourceCard((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Week 3 Slides"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Resource Type</Label>
                <Select
                  value={resourceType}
                  onValueChange={(value: KnowledgeBaseResourceType) => setResourceType(value)}
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RESOURCE">General Resource</SelectItem>
                    <SelectItem value="VIDEO">Video</SelectItem>
                    <SelectItem value="PPT">PPT / Slides</SelectItem>
                    <SelectItem value="TRANSCRIPT">Transcript</SelectItem>
                    <SelectItem value="VIDEO_TRANSCRIPT">Video Transcript</SelectItem>
                    <SelectItem value="NOTES">Notes</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Subject / Workspace</Label>
              <Select
                value={resourceCard.workspace}
                onValueChange={(value: 'mathematics' | 'communication') =>
                  setResourceCard((prev) => ({ ...prev, workspace: value }))
                }
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mathematics">Mathematics</SelectItem>
                  <SelectItem value="communication">Communication</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">File</Label>
              <Input
                ref={resourceFileRef}
                type="file"
                onChange={handleResourceFileSelect}
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.mp4,.mov,.avi,.mkv,.webm,.srt,.vtt"
                className="h-9 cursor-pointer text-sm"
              />
            </div>

            {resourceCard.fileObj && (
              <p className="text-xs text-muted-foreground">
                Selected: <span className="font-medium text-foreground">{resourceCard.fileObj.name}</span> ({toMb(resourceCard.fileObj.size)})
              </p>
            )}

            <Button
              className="w-full gap-2 bg-slate-900 text-white hover:bg-slate-800"
              disabled={!resourceCard.fileObj || !resourceCard.title.trim() || resourceCard.isUploading}
              onClick={handleResourceUpload}
            >
              {resourceCard.isUploading ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Uploading...</>
              ) : (
                <><Upload className="h-4 w-4" /> Upload Resource</>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Stats row + inline search/filter */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Mini stats */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="rounded border border-border bg-muted/50 p-1"><FileText className="h-3.5 w-3.5 text-foreground/70" /></div>
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-sm font-semibold text-foreground">{filteredItems.length}</span>
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1.5">
            <div className="rounded border border-emerald-100 bg-emerald-50 p-1"><BookOpen className="h-3.5 w-3.5 text-emerald-700" /></div>
            <span className="text-sm text-muted-foreground">Handouts</span>
            <span className="text-sm font-semibold text-foreground">{handoutStats.total}</span>
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1.5">
            <div className="rounded border border-blue-100 bg-blue-50 p-1"><Layers className="h-3.5 w-3.5 text-blue-700" /></div>
            <span className="text-sm text-muted-foreground">Indexed</span>
            <span className="text-sm font-semibold text-foreground">{handoutStats.indexed + resourceStats.indexed}</span>
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1.5">
            <div className="rounded border border-indigo-100 bg-indigo-50 p-1"><Sparkles className="h-3.5 w-3.5 text-indigo-700" /></div>
            <span className="text-sm text-muted-foreground">AI Ready</span>
            <span className="text-sm font-semibold text-foreground">{aiReadyCount}</span>
          </div>
        </div>

        {/* Search + status filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search files..."
              className="h-9 pl-8 text-sm w-52"
            />
          </div>
          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as 'all' | ProcessingStatus)}>
            <SelectTrigger className="h-9 w-[160px] text-sm">
              <SelectValue placeholder="Status filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="indexed">Indexed</SelectItem>
              <SelectItem value="processing">Processing</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabs: All Files | Handouts | Parsed Syllabus */}
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as TabKey)}>
        <TabsList className="h-auto rounded-xl bg-slate-100 p-1">
          {(['all-files', 'handouts', 'parsed-syllabus'] as TabKey[]).map((key) => {
            const labels: Record<TabKey, string> = {
              'all-files': 'All Files',
              handouts: 'Handouts',
              'parsed-syllabus': 'Parsed Syllabus',
            };
            return (
              <TabsTrigger key={key} value={key} className="rounded-lg text-sm data-[state=active]:bg-card">
                {labels[key]} ({tabCounts[key]})
              </TabsTrigger>
            );
          })}
        </TabsList>

        <TabsContent value="all-files" className="mt-4">
          {renderFilesTable(filteredItems)}
        </TabsContent>

        <TabsContent value="handouts" className="mt-4">
          {renderFilesTable(handoutItems)}
        </TabsContent>

        <TabsContent value="parsed-syllabus" className="mt-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading parsed syllabus...
            </div>
          ) : parsedSyllabusItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-muted/50 p-10 text-center">
              <p className="text-sm font-medium text-foreground/80">No parsed syllabus structures available yet.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Upload handouts and wait for parsing and indexing to complete.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {parsedSyllabusItems.map((item) => {
                const normalized = normalizeSyllabus(item);
                return (
                  <div key={item.id} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">Subject: {normalized.subject}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {getParseBadge(item.parse_status)}
                        {getIndexBadge(item.processing_status, item.parse_status)}
                        {getAiReady(item) ? (
                          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">AI Ready</Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">Not Ready</Badge>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                      {normalized.chapters.map((chapter) => (
                        <div key={`${item.id}-${chapter.name}`} className="rounded-lg border border-border bg-muted/50 p-3">
                          <p className="text-xs font-semibold text-slate-800">{chapter.name}</p>
                          {chapter.subtopics.length > 0 ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {chapter.subtopics.slice(0, 8).join(' | ')}
                              {chapter.subtopics.length > 8 ? ' | ...' : ''}
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-muted-foreground">No subtopics extracted.</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* File details dialog */}
      <Dialog
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedItem(null);
            setSelectedDetails(null);
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[760px]">
          <DialogHeader>
            <DialogTitle>File Details</DialogTitle>
            <DialogDescription>
              Preview extraction, parse/index states, and content summary.
            </DialogDescription>
          </DialogHeader>

          {detailsLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading details...
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-border p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{selectedDetails?.title || selectedItem?.title}</p>
                    <p className="text-xs text-muted-foreground">{selectedDetails?.fileName || selectedItem?.file_name}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {getParseBadge(selectedItem?.parse_status)}
                    {getIndexBadge(detailsStatus, selectedItem?.parse_status)}
                    {getAiReady(selectedItem as KnowledgeBaseItem) ? (
                      <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">AI Ready</Badge>
                    ) : (
                      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">Not Ready</Badge>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-muted-foreground md:grid-cols-2">
                  <p><span className="text-slate-400">Subject:</span> {selectedDetails?.workspace || selectedItem?.workspace || '-'}</p>
                  <p><span className="text-slate-400">Type:</span> {selectedDetails?.fileType || selectedItem?.file_type || '-'}</p>
                  <p><span className="text-slate-400">Uploaded by:</span> {selectedDetails?.uploadedBy || selectedItem?.uploaded_by || '-'}</p>
                  <p>
                    <span className="text-slate-400">Uploaded:</span>{' '}
                    {selectedDetails?.createdAt
                      ? formatDistanceToNow(new Date(selectedDetails.createdAt), { addSuffix: true })
                      : selectedItem?.created_at
                        ? formatDistanceToNow(new Date(selectedItem.created_at), { addSuffix: true })
                        : '-'}
                  </p>
                </div>
              </div>

              {(selectedDetails?.processingError || selectedDetails?.ingestionLastError || selectedItem?.processing_error) && (
                <Alert className="border-red-200 bg-red-50 text-red-700">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Latest Processing Error</AlertTitle>
                  <AlertDescription className="text-xs">
                    {selectedDetails?.processingError || selectedDetails?.ingestionLastError || selectedItem?.processing_error}
                  </AlertDescription>
                </Alert>
              )}

              {selectedDetails?.summary && (
                <div className="rounded-xl border border-border p-4">
                  <p className="text-sm font-semibold text-foreground">Summary</p>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-foreground/80">{selectedDetails.summary}</p>
                </div>
              )}

              {(() => {
                const chapters = Array.isArray(selectedDetails?.chapters?.chapters)
                  ? selectedDetails?.chapters?.chapters
                  : [];

                if (chapters.length === 0) return null;

                return (
                  <div className="rounded-xl border border-border p-4">
                    <p className="text-sm font-semibold text-foreground">Extracted Chapters &amp; Subtopics</p>
                    <div className="mt-2 space-y-2">
                      {chapters.slice(0, 8).map((chapter: any) => (
                        <div key={chapter.id || chapter.name} className="rounded-lg border border-border bg-muted/50 p-2.5">
                          <p className="text-xs font-semibold text-slate-800">{chapter.name || chapter.id}</p>
                          {Array.isArray(chapter.subtopics) && chapter.subtopics.length > 0 ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {chapter.subtopics
                                .slice(0, 8)
                                .map((topic: any) => String(topic?.name || topic?.id || topic || '').trim())
                                .filter(Boolean)
                                .join(' | ')}
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-muted-foreground">No subtopics available.</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {selectedDetails?.parsedContent && (
                <div className="rounded-xl border border-border p-4">
                  <p className="text-sm font-semibold text-foreground">Content Preview</p>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-foreground/80">
                    {selectedDetails.parsedContent.slice(0, 1200)}
                    {selectedDetails.parsedContent.length > 1200 ? '...' : ''}
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => { setSelectedItem(null); setSelectedDetails(null); }}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VideoPlayerModal
        isOpen={videoModal.isOpen}
        onClose={() => setVideoModal((prev) => ({ ...prev, isOpen: false }))}
        videoUrl={videoModal.url}
        videoTitle={videoModal.title}
        transcript={videoModal.transcript}
      />

      <PDFViewerModal
        isOpen={pdfModal.isOpen}
        onClose={() => setPdfModal((prev) => ({ ...prev, isOpen: false }))}
        pdfUrl={pdfModal.url}
        pdfTitle={pdfModal.title}
      />
    </div>
  );
};

export default FacultyKnowledgeBase;
