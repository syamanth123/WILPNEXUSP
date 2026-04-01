import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, RefreshCw, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ImagePreviewModalProps {
  imageUrl: string;
  isOpen: boolean;
  onClose: () => void;
  alt?: string;
}

export default function ImagePreviewModal({
  imageUrl,
  isOpen,
  onClose,
  alt = "Image preview",
}: ImagePreviewModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // reset state whenever modal opens or image changes
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
  }, [isOpen, imageUrl]);

  const retry = () => {
    setLoading(true);
    setError(null);
    // Force reload by re-setting src through a cache-buster query param
    // This component doesn't directly store src, so we just rely on img key change below.
  };

  // cache buster only used when retrying or opening (to avoid stale cached broken responses)
  const src = error
    ? imageUrl
    : `${imageUrl}${imageUrl.includes("?") ? "&" : "?"}t=${Date.now()}`;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden bg-background border-border">
        <DialogHeader className="sr-only">
          <DialogTitle>Image Preview</DialogTitle>
          <DialogDescription>
            Full size preview for the selected image.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          {/* Loading overlay */}
          {loading && !error && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/70">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-sm">Loading image…</span>
              </div>
            </div>
          )}

          {/* Error overlay */}
          {error && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/90 p-6 text-center">
              <div className="text-sm text-destructive font-medium">
                Failed to load image
              </div>
              <div className="text-xs text-muted-foreground break-all">
                {imageUrl}
              </div>

              <div className="flex flex-wrap gap-2 justify-center">
                <Button variant="outline" onClick={retry}>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Retry
                </Button>

                <Button
                  variant="default"
                  onClick={() => window.open(imageUrl, "_blank")}
                >
                  <ExternalLink className="w-4 h-4 mr-2" />
                  Open image
                </Button>
              </div>
            </div>
          )}

          {/* Image */}
          <img
            key={src} // forces reload on retry/open because src changes
            src={src}
            alt={alt}
            className="w-full h-auto max-h-[80vh] object-contain"
            onLoad={() => {
              setLoading(false);
              setError(null);
            }}
            onError={() => {
              setLoading(false);
              setError("Failed to load");
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
