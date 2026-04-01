import { useCallback, useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Minus,
  Maximize2,
  Plus,
  Star,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'react-pdf/node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface PDFViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string;
  pdfTitle: string;
  initialPage?: number;
  highlightedPages?: number[];
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 3.0;
const SCALE_STEP = 0.25;

export default function PDFViewerModal({
  isOpen,
  onClose,
  pdfUrl,
  pdfTitle,
  initialPage = 1,
  highlightedPages = [],
}: PDFViewerModalProps) {
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [scale, setScale] = useState<number>(1.0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [pageInputValue, setPageInputValue] = useState<string>(String(initialPage));
  const containerRef = useRef<HTMLDivElement>(null);

  const highlightedSet = useRef(new Set(highlightedPages));

  useEffect(() => {
    highlightedSet.current = new Set(highlightedPages);
  }, [highlightedPages]);

  // Reset state when the modal opens or the PDF URL changes
  useEffect(() => {
    if (isOpen) {
      const startPage = Math.max(1, initialPage);
      setCurrentPage(startPage);
      setPageInputValue(String(startPage));
      setScale(1.0);
      setIsLoading(true);
    }
  }, [isOpen, pdfUrl, initialPage]);

  // Keep the input field in sync with the current page
  useEffect(() => {
    setPageInputValue(String(currentPage));
  }, [currentPage]);

  const onDocumentLoadSuccess = useCallback(({ numPages: total }: { numPages: number }) => {
    setNumPages(total);
    setIsLoading(false);
    // Clamp initialPage within bounds
    if (currentPage > total) {
      setCurrentPage(total);
    }
  }, [currentPage]);

  const onDocumentLoadError = useCallback(() => {
    setIsLoading(false);
  }, []);

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.min(Math.max(1, page), numPages || 1);
      setCurrentPage(clamped);
    },
    [numPages],
  );

  const handlePrevPage = useCallback(() => {
    goToPage(currentPage - 1);
  }, [currentPage, goToPage]);

  const handleNextPage = useCallback(() => {
    goToPage(currentPage + 1);
  }, [currentPage, goToPage]);

  const handlePageInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setPageInputValue(e.target.value);
    },
    [],
  );

  const handlePageInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        const parsed = parseInt(pageInputValue, 10);
        if (!Number.isNaN(parsed)) {
          goToPage(parsed);
        } else {
          setPageInputValue(String(currentPage));
        }
      }
    },
    [pageInputValue, goToPage, currentPage],
  );

  const handlePageInputBlur = useCallback(() => {
    const parsed = parseInt(pageInputValue, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    } else {
      setPageInputValue(String(currentPage));
    }
  }, [pageInputValue, goToPage, currentPage]);

  const handleZoomIn = useCallback(() => {
    setScale((prev) => Math.min(prev + SCALE_STEP, MAX_SCALE));
  }, []);

  const handleZoomOut = useCallback(() => {
    setScale((prev) => Math.max(prev - SCALE_STEP, MIN_SCALE));
  }, []);

  const handleFitWidth = useCallback(() => {
    if (!containerRef.current) return;
    // Reset to 1.0 as "fit width" baseline; the react-pdf width prop handles actual fitting
    setScale(1.0);
  }, []);

  const handleDownload = useCallback(() => {
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = pdfTitle || 'document.pdf';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [pdfUrl, pdfTitle]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // Skip if user is typing in the page input
      if (target.tagName === 'INPUT') return;

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          goToPage(currentPage - 1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          goToPage(currentPage + 1);
          break;
        case '+':
        case '=':
          e.preventDefault();
          setScale((prev) => Math.min(prev + SCALE_STEP, MAX_SCALE));
          break;
        case '-':
          e.preventDefault();
          setScale((prev) => Math.max(prev - SCALE_STEP, MIN_SCALE));
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentPage, goToPage]);

  const isHighlighted = highlightedSet.current.has(currentPage);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          'max-w-[95vw] h-[95vh] w-full p-0 gap-0 flex flex-col',
          'sm:max-w-[95vw] sm:rounded-xl',
        )}
      >
        {/* Header / Toolbar */}
        <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2 rounded-t-xl">
          <div className="flex items-center gap-2 min-w-0 max-w-[40%]">
            <DialogTitle className="text-sm font-semibold truncate">
              {pdfTitle}
            </DialogTitle>
            <DialogDescription className="sr-only">PDF viewer for {pdfTitle}</DialogDescription>
          </div>

          <div className="flex items-center gap-1">
            {/* Page Navigation */}
            <div className="flex items-center gap-1 mr-2">
              <button
                type="button"
                onClick={handlePrevPage}
                disabled={currentPage <= 1}
                className={cn(
                  'inline-flex items-center justify-center rounded-md p-1.5 text-sm',
                  'hover:bg-accent hover:text-accent-foreground transition-colors',
                  'disabled:opacity-50 disabled:pointer-events-none',
                )}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1 text-sm">
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInputValue}
                  onChange={handlePageInputChange}
                  onKeyDown={handlePageInputKeyDown}
                  onBlur={handlePageInputBlur}
                  className={cn(
                    'w-12 rounded-md border bg-background px-2 py-1 text-center text-sm',
                    'focus:outline-none focus:ring-2 focus:ring-ring',
                    isHighlighted && 'ring-2 ring-yellow-400 border-yellow-400',
                  )}
                  aria-label="Page number"
                />
                <span className="text-muted-foreground whitespace-nowrap">
                  / {numPages || '--'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleNextPage}
                disabled={currentPage >= numPages}
                className={cn(
                  'inline-flex items-center justify-center rounded-md p-1.5 text-sm',
                  'hover:bg-accent hover:text-accent-foreground transition-colors',
                  'disabled:opacity-50 disabled:pointer-events-none',
                )}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Highlighted page indicator */}
            {highlightedPages.length > 0 && (
              <div className="flex items-center gap-1 mr-2 text-xs text-muted-foreground">
                <Star
                  className={cn(
                    'h-3.5 w-3.5',
                    isHighlighted ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground',
                  )}
                />
                <span className="hidden sm:inline whitespace-nowrap">
                  {highlightedPages.length} highlighted
                </span>
              </div>
            )}

            {/* Separator */}
            <div className="h-5 w-px bg-border mx-1" />

            {/* Zoom Controls */}
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={scale <= MIN_SCALE}
              className={cn(
                'inline-flex items-center justify-center rounded-md p-1.5 text-sm',
                'hover:bg-accent hover:text-accent-foreground transition-colors',
                'disabled:opacity-50 disabled:pointer-events-none',
              )}
              aria-label="Zoom out"
            >
              <Minus className="h-4 w-4" />
            </button>

            <span className="text-xs text-muted-foreground w-12 text-center tabular-nums">
              {Math.round(scale * 100)}%
            </span>

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={scale >= MAX_SCALE}
              className={cn(
                'inline-flex items-center justify-center rounded-md p-1.5 text-sm',
                'hover:bg-accent hover:text-accent-foreground transition-colors',
                'disabled:opacity-50 disabled:pointer-events-none',
              )}
              aria-label="Zoom in"
            >
              <Plus className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleFitWidth}
              className={cn(
                'inline-flex items-center justify-center rounded-md p-1.5 text-sm',
                'hover:bg-accent hover:text-accent-foreground transition-colors',
              )}
              aria-label="Fit to width"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            {/* Separator */}
            <div className="h-5 w-px bg-border mx-1" />

            {/* Download */}
            <button
              type="button"
              onClick={handleDownload}
              className={cn(
                'inline-flex items-center justify-center rounded-md p-1.5 text-sm',
                'hover:bg-accent hover:text-accent-foreground transition-colors',
              )}
              aria-label="Download PDF"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* PDF Viewport */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto bg-muted/30 flex justify-center"
        >
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="text-sm text-muted-foreground">Loading PDF...</span>
              </div>
            </div>
          )}

          <Document
            file={pdfUrl}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={onDocumentLoadError}
            loading={null}
            className="py-4"
          >
            <Page
              pageNumber={currentPage}
              scale={scale}
              className={cn(
                'shadow-lg',
                isHighlighted && 'ring-4 ring-yellow-400/50 rounded',
              )}
              renderTextLayer
              renderAnnotationLayer
            />
          </Document>
        </div>

        {/* Bottom bar - highlighted pages quick nav */}
        {highlightedPages.length > 0 && (
          <div className="border-t bg-muted/50 px-4 py-2 flex items-center gap-2 overflow-x-auto">
            <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">
              Highlighted:
            </span>
            <div className="flex items-center gap-1">
              {highlightedPages.map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => goToPage(page)}
                  className={cn(
                    'inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors',
                    page === currentPage
                      ? 'bg-yellow-400/20 text-yellow-700 dark:text-yellow-300 ring-1 ring-yellow-400'
                      : 'bg-background hover:bg-accent text-muted-foreground hover:text-accent-foreground',
                  )}
                >
                  {page}
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
