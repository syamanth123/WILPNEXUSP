import { useMemo, useState, type MouseEvent } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MessageCircle, CheckCircle2, Clock, Star, Paperclip, Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { Doubt } from "@/data/mockData";
import { cn } from "@/lib/utils";
import ImagePreviewModal from "./ImagePreviewModal";
import { toPublicFileUrl } from "@/lib/fileUrl";
import { api } from "@/lib/api";

interface DoubtCardProps {
  doubt: Doubt;
  onClick: () => void;
}

function getStatusConfig(status: string) {
  const s = String(status || "").toLowerCase().trim();
  if (s === "resolved") {
    return {
      bg: "bg-success/10",
      text: "text-success",
      border: "border-success/20",
      icon: <CheckCircle2 className="w-3 h-3" />,
      label: "Resolved",
    };
  }
  if (s === "answered") {
    return {
      bg: "bg-primary/10",
      text: "text-primary",
      border: "border-primary/20",
      icon: <MessageCircle className="w-3 h-3" />,
      label: "Answered",
    };
  }
  return {
    bg: "bg-warning/10",
    text: "text-warning",
    border: "border-warning/20",
    icon: <Clock className="w-3 h-3" />,
    label: "Unanswered",
  };
}

const DoubtCard = ({ doubt, onClick }: DoubtCardProps) => {
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);

  const handleBookmark = async (e: MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await api<{ bookmarked: boolean }>('/bookmarks/toggle', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'doubt', target_id: doubt.id }),
      });
      setIsBookmarked(res.bookmarked);
    } catch {
      // silently fail
    }
  };

  const handleImageClick = (e: MouseEvent) => {
    e.stopPropagation();
    setIsImageModalOpen(true);
  };

  const displayName = doubt.isAnonymous ? "Working Professional" : doubt.studentName;
  const displayAvatar = doubt.isAnonymous ? "WP" : doubt.studentAvatar;
  const displayJobTitle = doubt.isAnonymous ? "" : doubt.studentJobTitle;

  // Detect if avatar is a URL (profile image uploaded) vs initials
  const avatarImageUrl = useMemo(() => {
    if (doubt.isAnonymous || !displayAvatar) return null;
    // If it looks like a path or URL, convert to public URL
    if (displayAvatar.startsWith("/") || displayAvatar.startsWith("http") || displayAvatar.includes("uploads/")) {
      return toPublicFileUrl(displayAvatar) || null;
    }
    return null;
  }, [doubt.isAnonymous, displayAvatar]);

  const attachmentUrl = useMemo(() => {
    const raw = (doubt as any)?.imageUrl;
    return toPublicFileUrl(raw) || null;
  }, [doubt]);

  const isFaq = Boolean((doubt as any)?.isFaq);
  const status = getStatusConfig(doubt.status);

  return (
    <Card
      className="group cursor-pointer bg-card border border-border/30 rounded-2xl overflow-hidden transition-all duration-500 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-1 relative"
      onClick={onClick}
    >
      {/* Subtle gradient accent on top */}
      <div className={cn(
        "absolute top-0 left-0 right-0 h-0.5 transition-all duration-500 opacity-0 group-hover:opacity-100",
        doubt.status === "resolved"
          ? "bg-gradient-to-r from-emerald-400 to-emerald-500"
          : doubt.status === "answered"
          ? "bg-gradient-to-r from-blue-400 to-indigo-500"
          : "bg-gradient-to-r from-amber-400 to-orange-400"
      )} />

      <CardContent className="p-4 sm:p-5">
        {/* Header: Author + Status */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar className="w-9 h-9 shrink-0 ring-2 ring-white shadow-sm transition-transform duration-300 group-hover:scale-105">
              {avatarImageUrl && (
                <AvatarImage src={avatarImageUrl} alt={displayName} className="object-cover" />
              )}
              <AvatarFallback
                className={cn(
                  "text-xs font-semibold",
                  doubt.isAnonymous
                    ? "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                    : "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400",
                )}
              >
                {doubt.isAnonymous ? "WP" : (doubt.studentName?.[0]?.toUpperCase() || "S")}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{displayName}</p>
              <p className="text-xs text-muted-foreground/70">{doubt.timestamp}</p>
            </div>
          </div>

          <div className={cn("flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-300", status.bg, status.text, status.border)}>
            {status.icon}
            <span>{status.label}</span>
          </div>
        </div>

        {/* Title */}
        <h3 className="font-semibold text-foreground mb-1.5 line-clamp-2 group-hover:text-blue-600 transition-colors duration-300 leading-snug break-words overflow-hidden">
          {doubt.title}
        </h3>

        {/* Description */}
        <p className="text-sm text-muted-foreground mb-3 line-clamp-2 leading-relaxed break-words overflow-hidden">
          {doubt.description}
        </p>

        {attachmentUrl && (
          <button
            type="button"
            onClick={handleImageClick}
            className="w-full mb-3 rounded-lg border border-blue-100/80 bg-blue-50/50 hover:bg-blue-50 px-3 py-2.5 flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2">
              <Paperclip className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-xs font-medium text-blue-700">Preview Attachment</span>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
          </button>
        )}

        {/* Meta Tags */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <Badge variant="secondary" className="text-xs px-2 py-0.5 font-normal rounded-md bg-blue-50/80 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300 border-0 transition-colors duration-300 group-hover:bg-blue-100">
            {doubt.subject}
          </Badge>
          <Badge variant="outline" className="text-xs px-2 py-0.5 font-normal rounded-md border-border/60">
            {doubt.category}
          </Badge>
          {isFaq && (
            <Badge className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 border-amber-200 rounded-md animate-pulse-subtle">
              <Star className="w-3 h-3 mr-0.5" />
              FAQ
            </Badge>
          )}
          {attachmentUrl && <Badge variant="outline" className="text-xs px-2 py-0.5 rounded-md gap-1"><Paperclip className="w-3 h-3" />Attached</Badge>}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-border/30">
          <div className="flex items-center gap-1.5 text-muted-foreground group-hover:text-blue-500 transition-colors duration-300">
            <MessageCircle className="w-3.5 h-3.5" />
            <span className="text-xs font-medium">
              {doubt.responseCount} {doubt.responseCount === 1 ? "response" : "responses"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {displayJobTitle && (
              <span className="text-xs text-muted-foreground/70 truncate max-w-[120px]">{displayJobTitle}</span>
            )}
            <button
              onClick={handleBookmark}
              className="p-1 rounded hover:bg-muted transition-colors"
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark this doubt'}
            >
              {isBookmarked ? (
                <BookmarkCheck className="w-4 h-4 text-primary" />
              ) : (
                <Bookmark className="w-4 h-4 text-muted-foreground hover:text-primary" />
              )}
            </button>
          </div>
        </div>
      </CardContent>

      {attachmentUrl && (
        <div onClick={(e) => e.stopPropagation()}>
          <ImagePreviewModal
            imageUrl={attachmentUrl}
            isOpen={isImageModalOpen}
            onClose={() => setIsImageModalOpen(false)}
            alt="Doubt attachment"
          />
        </div>
      )}
    </Card>
  );
};

export default DoubtCard;
