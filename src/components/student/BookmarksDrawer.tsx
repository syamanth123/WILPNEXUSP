import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Bookmark,
  BookOpen,
  MessageSquare,
  FileText,
  Trash2,
  ExternalLink,
} from "lucide-react";
import { useBookmarks, type Bookmark as BookmarkType } from "@/hooks/useBookmarks";
import { useToast } from "@/hooks/use-toast";

interface BookmarksDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
  onOpenDoubt?: (doubtId: string) => void;
}

const typeIcons: Record<string, typeof MessageSquare> = {
  doubt: MessageSquare,
  discussion: BookOpen,
  knowledge_base: FileText,
};

const typeLabels: Record<string, string> = {
  doubt: "Doubt",
  discussion: "Discussion",
  knowledge_base: "Resource",
};

const statusColors: Record<string, string> = {
  unanswered: "bg-yellow-100 text-yellow-700",
  answered: "bg-blue-100 text-blue-700",
  resolved: "bg-green-100 text-green-700",
  faq: "bg-amber-100 text-amber-700",
};

const statusLabel = (status: string) => {
  const s = String(status || "").toLowerCase();
  if (s === "faq") return "FAQ";
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export default function BookmarksDrawer({
  open,
  onClose,
  onNavigate,
  onOpenDoubt,
}: BookmarksDrawerProps) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const { bookmarks, counts, loading, removeBookmark } = useBookmarks(activeTab);

  const total = counts.doubt + counts.discussion + counts.knowledge_base;

  const handleRemove = async (id: string) => {
    try {
      await removeBookmark(id);
      toast({ title: "Bookmark removed" });
    } catch {
      toast({ title: "Error removing bookmark", variant: "destructive" });
    }
  };

  const handleOpen = (bm: BookmarkType) => {
    if (bm.target_type === "doubt" && onOpenDoubt) {
      onOpenDoubt(bm.target_id);
      onClose();
    } else if (bm.target_type === "discussion") {
      onNavigate("discussions");
      onClose();
    } else if (bm.target_type === "knowledge_base") {
      onNavigate("faculty-knowledge-base");
      onClose();
    }
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col gap-0">
        {/* Header */}
        <SheetHeader className="flex-shrink-0 px-4 pt-4 pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600">
              <Bookmark className="h-4 w-4" />
            </span>
            <div>
              <SheetTitle className="text-base leading-none">My Bookmarks</SheetTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">{total} saved items</p>
            </div>
          </div>
        </SheetHeader>

        {/* Tabs + Content */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <Tabs
            value={activeTab || "all"}
            onValueChange={(v) => setActiveTab(v === "all" ? undefined : v)}
            className="flex-1 flex flex-col overflow-hidden"
          >
            <TabsList className="flex-shrink-0 mx-3 mt-3 mb-0 grid grid-cols-4 h-8 bg-muted/50 rounded-lg p-0.5">
              <TabsTrigger value="all" className="text-[11px] rounded-md">
                All <span className="ml-1 text-muted-foreground">({total})</span>
              </TabsTrigger>
              <TabsTrigger value="doubt" className="text-[11px] rounded-md">
                Doubts <span className="ml-1 text-muted-foreground">({counts.doubt})</span>
              </TabsTrigger>
              <TabsTrigger value="discussion" className="text-[11px] rounded-md">
                Discuss <span className="ml-1 text-muted-foreground">({counts.discussion})</span>
              </TabsTrigger>
              <TabsTrigger value="knowledge_base" className="text-[11px] rounded-md">
                Resources <span className="ml-1 text-muted-foreground">({counts.knowledge_base})</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value={activeTab || "all"}
              className="flex-1 overflow-y-auto mt-2 px-3 pb-4"
            >
              {loading ? (
                <div className="space-y-2 pt-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="rounded-xl border border-border/40 bg-white/70 p-3 animate-pulse">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-muted flex-shrink-0" />
                        <div className="flex-1">
                          <div className="h-3 bg-muted rounded w-2/3 mb-2" />
                          <div className="h-2.5 bg-muted rounded w-1/2" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : bookmarks.length === 0 ? (
                <div className="text-center py-12">
                  <Bookmark className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                  <p className="text-sm font-medium">No bookmarks yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Save doubts, discussions, and resources for quick access.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {bookmarks.map((bm) => {
                    const Icon = typeIcons[bm.target_type] || FileText;
                    return (
                      <div
                        key={bm.id}
                        className="rounded-xl border border-border/50 bg-background p-3 flex items-center gap-3 hover:shadow-sm transition-shadow"
                      >
                        <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                          <Icon className="w-4 h-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {bm.target_title || bm.target_id}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                              {typeLabels[bm.target_type]}
                            </Badge>
                            {bm.target_status && (
                              <Badge
                                className={`text-[10px] h-4 px-1.5 ${statusColors[bm.target_status] || ""}`}
                              >
                                {statusLabel(bm.target_status)}
                              </Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground">
                              {new Date(bm.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          {bm.note && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                              {bm.note}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-0.5 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            onClick={() => handleOpen(bm)}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-red-400 hover:text-red-600 hover:bg-red-50"
                            onClick={() => handleRemove(bm.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  );
}
