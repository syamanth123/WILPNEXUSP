import { useCallback, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  staggerContainer,
  staggerItem,
  fadeUpVariants,
  smoothTransition,
} from '@/lib/design-system/animations';
import {
  useKnowledgeBase,
  type KnowledgeBaseItem,
  normalizeProcessingStatus,
} from '@/hooks/useKnowledgeBase';
import { api } from '@/lib/api';
import { toPublicFileUrl } from '@/lib/fileUrl';
import VideoPlayerModal, { type TranscriptSegment } from '@/components/shared/VideoPlayerModal';
import PDFViewerModal from '@/components/shared/PDFViewerModal';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNow } from 'date-fns';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Video,
  FileText,
  BookOpen,
  Search,
  Download,
  Eye,
  Clock,
  Loader2,
  FileQuestion,
  Play,
  Filter,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface StudentKnowledgeBaseProps {
  onNavigate: (page: string) => void;
  workspace?: 'mathematics' | 'communication' | null;
}

interface SearchChunk {
  id: string;
  chunk_text: string;
  score: number;
  metadata: {
    file_name: string;
    file_type: string;
    start_time?: number;
    end_time?: number;
    page_number?: number;
    material_id?: string;
  };
}

interface SearchResponse {
  chunks: SearchChunk[];
}

type FilterTab = 'all' | 'videos' | 'pdfs' | 'documents';

interface VideoModalState {
  isOpen: boolean;
  videoUrl: string;
  videoTitle: string;
  transcript: TranscriptSegment[];
  initialTimestamp: number;
}

interface PdfModalState {
  isOpen: boolean;
  pdfUrl: string;
  pdfTitle: string;
  initialPage: number;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getFileIcon(item: KnowledgeBaseItem) {
  const ft = (item.file_type || item.file_name || '').toLowerCase();
  if (ft.includes('video') || ft.endsWith('.mp4') || ft.endsWith('.webm') || ft.endsWith('.mov')) {
    return Video;
  }
  if (ft.includes('pdf') || ft.endsWith('.pdf')) {
    return FileText;
  }
  return BookOpen;
}

function isVideoItem(item: KnowledgeBaseItem): boolean {
  const ft = (item.file_type || item.file_name || '').toLowerCase();
  return ft.includes('video') || ft.endsWith('.mp4') || ft.endsWith('.webm') || ft.endsWith('.mov');
}

function isPdfItem(item: KnowledgeBaseItem): boolean {
  const ft = (item.file_type || item.file_name || '').toLowerCase();
  return ft.includes('pdf') || ft.endsWith('.pdf');
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'indexed':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    case 'processing':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
    case 'pending':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30';
    case 'failed':
      return 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30';
    default:
      return 'bg-muted text-muted-foreground border-border';
  }
}

function matchesFilter(item: KnowledgeBaseItem, filter: FilterTab): boolean {
  if (filter === 'all') return true;
  if (filter === 'videos') return isVideoItem(item);
  if (filter === 'pdfs') return isPdfItem(item);
  // "documents" = everything that is not video and not PDF
  return !isVideoItem(item) && !isPdfItem(item);
}

function isVideoFileType(fileType: string): boolean {
  const ft = fileType.toLowerCase();
  return ft.includes('video') || ft.endsWith('.mp4') || ft.endsWith('.webm') || ft.endsWith('.mov');
}

function isPdfFileType(fileType: string): boolean {
  const ft = fileType.toLowerCase();
  return ft.includes('pdf') || ft.endsWith('.pdf');
}

/* ------------------------------------------------------------------ */
/*  Skeleton loader                                                    */
/* ------------------------------------------------------------------ */

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <Card key={i} className="overflow-hidden">
          <CardContent className="p-4 space-y-3">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-8 w-16 rounded-md" />
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const StudentKnowledgeBase = ({ onNavigate, workspace }: StudentKnowledgeBaseProps) => {
  const { toast } = useToast();
  const { items, loading, error } = useKnowledgeBase(workspace ?? null);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchChunk[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Filter state
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');

  // Modal state
  const [videoModal, setVideoModal] = useState<VideoModalState>({
    isOpen: false,
    videoUrl: '',
    videoTitle: '',
    transcript: [],
    initialTimestamp: 0,
  });

  const [pdfModal, setPdfModal] = useState<PdfModalState>({
    isOpen: false,
    pdfUrl: '',
    pdfTitle: '',
    initialPage: 1,
  });

  /* ---------- Filtered items ---------- */

  const filteredItems = useMemo(
    () => items.filter((item) => matchesFilter(item, activeFilter)),
    [items, activeFilter],
  );

  /* ---------- Search ---------- */

  const handleSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (!q) return;

    setIsSearching(true);
    setHasSearched(true);

    try {
      const response = await api<SearchResponse>('/knowledge-base/retrieve', {
        method: 'POST',
        body: JSON.stringify({
          query: q,
          ...(workspace ? { workspace } : {}),
        }),
      });

      setSearchResults(response.chunks ?? []);
    } catch (err: unknown) {
      const message =
        (err as { message?: string })?.message || 'Search failed. Please try again.';
      toast({
        title: 'Search error',
        description: message,
        variant: 'destructive',
      });
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery, workspace, toast]);

  const handleSearchKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        void handleSearch();
      }
    },
    [handleSearch],
  );

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
  }, []);

  /* ---------- Open video modal ---------- */

  const openVideo = useCallback(
    (item: KnowledgeBaseItem, startTime = 0) => {
      const url = toPublicFileUrl(item.file_url);
      if (!url) {
        toast({ title: 'Error', description: 'Could not resolve video URL.', variant: 'destructive' });
        return;
      }

      // Parse transcript from item if available
      let transcript: TranscriptSegment[] = [];
      if (item.transcript) {
        try {
          const parsed: unknown = JSON.parse(item.transcript);
          if (Array.isArray(parsed)) {
            transcript = parsed.map((seg: Record<string, unknown>) => ({
              text: String(seg.text ?? ''),
              start_time: Number(seg.start_time ?? seg.start ?? 0),
              end_time: Number(seg.end_time ?? seg.end ?? 0),
            }));
          }
        } catch {
          // transcript is plain text, not JSON segments — skip
        }
      }

      setVideoModal({
        isOpen: true,
        videoUrl: url,
        videoTitle: item.title || item.file_name,
        transcript,
        initialTimestamp: startTime,
      });
    },
    [toast],
  );

  /* ---------- Open PDF modal ---------- */

  const openPdf = useCallback(
    (item: KnowledgeBaseItem, page = 1) => {
      const url = toPublicFileUrl(item.file_url);
      if (!url) {
        toast({ title: 'Error', description: 'Could not resolve PDF URL.', variant: 'destructive' });
        return;
      }

      setPdfModal({
        isOpen: true,
        pdfUrl: url,
        pdfTitle: item.title || item.file_name,
        initialPage: page,
      });
    },
    [toast],
  );

  /* ---------- Download handler ---------- */

  const handleDownload = useCallback((item: KnowledgeBaseItem) => {
    const url = toPublicFileUrl(item.file_url);
    if (url) {
      window.open(url, '_blank');
    }
  }, []);

  /* ---------- View handler (open appropriate modal or download) ---------- */

  const handleView = useCallback(
    (item: KnowledgeBaseItem) => {
      if (isVideoItem(item)) {
        openVideo(item);
      } else if (isPdfItem(item)) {
        openPdf(item);
      } else {
        handleDownload(item);
      }
    },
    [openVideo, openPdf, handleDownload],
  );

  /* ---------- Search result click handlers ---------- */

  const handleSearchResultVideoClick = useCallback(
    (chunk: SearchChunk) => {
      const materialId = chunk.metadata.material_id;
      const matchingItem = materialId
        ? items.find((item) => item.id === materialId)
        : items.find((item) =>
            item.file_name.toLowerCase() === chunk.metadata.file_name.toLowerCase(),
          );

      if (matchingItem) {
        openVideo(matchingItem, chunk.metadata.start_time ?? 0);
      } else {
        toast({
          title: 'Material not found',
          description: 'The source material could not be located.',
          variant: 'destructive',
        });
      }
    },
    [items, openVideo, toast],
  );

  const handleSearchResultPdfClick = useCallback(
    (chunk: SearchChunk) => {
      const materialId = chunk.metadata.material_id;
      const matchingItem = materialId
        ? items.find((item) => item.id === materialId)
        : items.find((item) =>
            item.file_name.toLowerCase() === chunk.metadata.file_name.toLowerCase(),
          );

      if (matchingItem) {
        openPdf(matchingItem, chunk.metadata.page_number ?? 1);
      } else {
        toast({
          title: 'Material not found',
          description: 'The source material could not be located.',
          variant: 'destructive',
        });
      }
    },
    [items, openPdf, toast],
  );

  /* ---------- Filter tabs ---------- */

  const filterTabs: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'videos', label: 'Videos' },
    { key: 'pdfs', label: 'PDFs' },
    { key: 'documents', label: 'Documents' },
  ];

  /* ---------------------------------------------------------------- */
  /*  Render                                                          */
  /* ---------------------------------------------------------------- */

  return (
    <motion.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={smoothTransition}
      className="space-y-6"
    >
      {/* ---- Header ---- */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200/40">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Knowledge Base</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Browse course materials, search with AI, and jump to relevant content
              </p>
            </div>
          </div>
          {workspace && (
            <Badge variant="outline" className="self-start capitalize">
              {workspace}
            </Badge>
          )}
        </div>

        {/* ---- Search bar ---- */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search materials with AI (e.g., 'explain convolution theorem')..."
              className="pl-10 pr-4"
            />
          </div>
          <Button onClick={handleSearch} disabled={isSearching || !searchQuery.trim()}>
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            <span className="ml-2 hidden sm:inline">Search</span>
          </Button>
          {hasSearched && (
            <Button variant="ghost" onClick={clearSearch} className="text-muted-foreground">
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* ---- Search Results Panel ---- */}
      <AnimatePresence>
        {hasSearched && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <Search className="h-4 w-4 text-primary" />
                    Search Results
                    {searchResults.length > 0 && (
                      <Badge variant="secondary" className="ml-1">
                        {searchResults.length}
                      </Badge>
                    )}
                  </h2>
                </div>

                {isSearching && (
                  <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching across all materials...
                  </div>
                )}

                {!isSearching && searchResults.length === 0 && (
                  <div className="flex flex-col items-center py-6 text-muted-foreground">
                    <FileQuestion className="h-8 w-8 mb-2 opacity-50" />
                    <p className="text-sm">No results found. Try a different query.</p>
                  </div>
                )}

                {!isSearching && searchResults.length > 0 && (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {searchResults.map((chunk) => {
                      const isChunkVideo = isVideoFileType(chunk.metadata.file_type);
                      const isChunkPdf = isPdfFileType(chunk.metadata.file_type);
                      const relevancePercent = Math.round(chunk.score * 100);

                      return (
                        <motion.div
                          key={chunk.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={cn(
                            'rounded-lg border bg-background p-3 space-y-2',
                            'hover:border-primary/30 transition-colors',
                          )}
                        >
                          {/* Result header */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {isChunkVideo ? (
                                <Video className="h-4 w-4 shrink-0 text-indigo-500" />
                              ) : isChunkPdf ? (
                                <FileText className="h-4 w-4 shrink-0 text-red-500" />
                              ) : (
                                <BookOpen className="h-4 w-4 shrink-0 text-emerald-500" />
                              )}
                              <span className="text-xs font-medium truncate">
                                {chunk.metadata.file_name}
                              </span>
                            </div>
                            <Badge variant="outline" className="text-[10px] shrink-0">
                              {relevancePercent}% match
                            </Badge>
                          </div>

                          {/* Chunk text excerpt */}
                          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                            {chunk.chunk_text}
                          </p>

                          {/* Action chips */}
                          <div className="flex flex-wrap gap-1.5">
                            {isChunkVideo && chunk.metadata.start_time != null && (
                              <button
                                type="button"
                                onClick={() => handleSearchResultVideoClick(chunk)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium',
                                  'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
                                  'hover:bg-indigo-500/20 transition-colors cursor-pointer',
                                  'border border-indigo-500/20',
                                )}
                              >
                                <Play className="h-3 w-3" />
                                Watch at {formatTimestamp(chunk.metadata.start_time)}
                              </button>
                            )}

                            {isChunkPdf && chunk.metadata.page_number != null && (
                              <button
                                type="button"
                                onClick={() => handleSearchResultPdfClick(chunk)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium',
                                  'bg-red-500/10 text-red-700 dark:text-red-400',
                                  'hover:bg-red-500/20 transition-colors cursor-pointer',
                                  'border border-red-500/20',
                                )}
                              >
                                <FileText className="h-3 w-3" />
                                Page {chunk.metadata.page_number}
                              </button>
                            )}

                            {/* Fallback: if video but no timestamp, or pdf with no page */}
                            {isChunkVideo && chunk.metadata.start_time == null && (
                              <button
                                type="button"
                                onClick={() => handleSearchResultVideoClick(chunk)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium',
                                  'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
                                  'hover:bg-indigo-500/20 transition-colors cursor-pointer',
                                  'border border-indigo-500/20',
                                )}
                              >
                                <Play className="h-3 w-3" />
                                Open video
                              </button>
                            )}

                            {isChunkPdf && chunk.metadata.page_number == null && (
                              <button
                                type="button"
                                onClick={() => handleSearchResultPdfClick(chunk)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium',
                                  'bg-red-500/10 text-red-700 dark:text-red-400',
                                  'hover:bg-red-500/20 transition-colors cursor-pointer',
                                  'border border-red-500/20',
                                )}
                              >
                                <FileText className="h-3 w-3" />
                                Open PDF
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- Filter tabs ---- */}
      <div className="flex items-center gap-1 border-b pb-1">
        <Filter className="h-4 w-4 text-muted-foreground mr-2" />
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveFilter(tab.key)}
            className={cn(
              'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
              activeFilter === tab.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ---- Loading state ---- */}
      {loading && <SkeletonGrid />}

      {/* ---- Error state ---- */}
      {!loading && error && (
        <motion.div
          variants={fadeUpVariants}
          initial="hidden"
          animate="visible"
          transition={smoothTransition}
          className="flex flex-col items-center py-16 text-center"
        >
          <div className="rounded-full bg-destructive/10 p-4 mb-4">
            <FileQuestion className="h-8 w-8 text-destructive" />
          </div>
          <h3 className="text-lg font-semibold mb-1">Failed to load materials</h3>
          <p className="text-sm text-muted-foreground max-w-md">{error}</p>
        </motion.div>
      )}

      {/* ---- Empty state ---- */}
      {!loading && !error && filteredItems.length === 0 && (
        <motion.div
          variants={fadeUpVariants}
          initial="hidden"
          animate="visible"
          transition={smoothTransition}
          className="flex flex-col items-center py-16 text-center"
        >
          <div className="rounded-full bg-muted p-4 mb-4">
            <BookOpen className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold mb-1">No materials found</h3>
          <p className="text-sm text-muted-foreground max-w-md">
            {activeFilter !== 'all'
              ? `No ${activeFilter} have been uploaded yet. Try selecting a different filter.`
              : 'No course materials have been uploaded to the knowledge base yet. Check back later!'}
          </p>
        </motion.div>
      )}

      {/* ---- Material grid ---- */}
      {!loading && !error && filteredItems.length > 0 && (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {filteredItems.map((item) => {
            const Icon = getFileIcon(item);
            const status = normalizeProcessingStatus(item.processing_status, item.parse_status);
            const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);

            return (
              <motion.div key={item.id} variants={staggerItem}>
                <Card
                  className={cn(
                    'group overflow-hidden transition-shadow hover:shadow-md',
                    'border hover:border-primary/20',
                  )}
                >
                  <CardContent className="p-4 space-y-3">
                    {/* Icon + type badge */}
                    <div className="flex items-start justify-between">
                      <div
                        className={cn(
                          'flex items-center justify-center rounded-lg p-2.5',
                          isVideoItem(item)
                            ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                            : isPdfItem(item)
                              ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge
                        variant="outline"
                        className={cn('text-[10px] border', getStatusColor(status))}
                      >
                        {statusLabel}
                      </Badge>
                    </div>

                    {/* File name */}
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-semibold leading-tight line-clamp-2">
                        {item.title || item.file_name}
                      </h3>
                      {item.title && item.file_name && item.title !== item.file_name && (
                        <p className="text-[11px] text-muted-foreground truncate">
                          {item.file_name}
                        </p>
                      )}
                    </div>

                    {/* Meta row */}
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                      </span>
                      {item.file_size > 0 && (
                        <span>{formatFileSize(item.file_size)}</span>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="default"
                        className="flex-1 h-8 text-xs"
                        onClick={() => handleView(item)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1" />
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => handleDownload(item)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* ---- Video Player Modal ---- */}
      <VideoPlayerModal
        isOpen={videoModal.isOpen}
        onClose={() => setVideoModal((prev) => ({ ...prev, isOpen: false }))}
        videoUrl={videoModal.videoUrl}
        videoTitle={videoModal.videoTitle}
        transcript={videoModal.transcript}
        initialTimestamp={videoModal.initialTimestamp}
      />

      {/* ---- PDF Viewer Modal ---- */}
      <PDFViewerModal
        isOpen={pdfModal.isOpen}
        onClose={() => setPdfModal((prev) => ({ ...prev, isOpen: false }))}
        pdfUrl={pdfModal.pdfUrl}
        pdfTitle={pdfModal.pdfTitle}
        initialPage={pdfModal.initialPage}
      />
    </motion.div>
  );
};

export default StudentKnowledgeBase;
