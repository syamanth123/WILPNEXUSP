import { useState } from 'react';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Bookmark,
  BookOpen,
  MessageSquare,
  FileText,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { useBookmarks, type Bookmark as BookmarkType } from '@/hooks/useBookmarks';
import { useToast } from '@/hooks/use-toast';

interface BookmarksPageProps {
  onNavigate: (page: string) => void;
  onOpenDoubt?: (doubtId: string) => void;
}

const typeIcons: Record<string, typeof MessageSquare> = {
  doubt: MessageSquare,
  discussion: BookOpen,
  knowledge_base: FileText,
};

const typeLabels: Record<string, string> = {
  doubt: 'Doubt',
  discussion: 'Discussion',
  knowledge_base: 'Resource',
};

const statusColors: Record<string, string> = {
  unanswered: 'bg-yellow-100 text-yellow-700',
  answered: 'bg-blue-100 text-blue-700',
  resolved: 'bg-green-100 text-green-700',
  faq: 'bg-amber-100 text-amber-700',
};

const statusLabel = (status: string) => {
  const s = String(status || '').toLowerCase();
  if (s === 'faq') return 'FAQ';
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const BookmarksPage = ({ onNavigate, onOpenDoubt }: BookmarksPageProps) => {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const { bookmarks, counts, loading, removeBookmark, refresh } = useBookmarks(activeTab);

  const handleRemove = async (id: string) => {
    try {
      await removeBookmark(id);
      toast({ title: 'Bookmark removed' });
    } catch {
      toast({ title: 'Error removing bookmark', variant: 'destructive' });
    }
  };

  const handleOpen = (bm: BookmarkType) => {
    if (bm.target_type === 'doubt' && onOpenDoubt) {
      onOpenDoubt(bm.target_id);
    } else if (bm.target_type === 'discussion') {
      onNavigate('discussions');
    } else if (bm.target_type === 'knowledge_base') {
      onNavigate('faculty-knowledge-base');
    }
  };

  const total = counts.doubt + counts.discussion + counts.knowledge_base;

  return (
    <motion.div className="min-h-screen" initial="initial" animate="animate" exit="exit" variants={pageVariants} transition={pageTransition}>
      <div className="page-shell max-w-4xl py-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center space-x-3 mb-6"
        >
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200/40">
            <Bookmark className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">My Bookmarks</h1>
            <p className="text-muted-foreground">{total} saved items</p>
          </div>
        </motion.div>

        <Tabs value={activeTab || 'all'} onValueChange={(v) => setActiveTab(v === 'all' ? undefined : v)}>
          <TabsList className="mb-4 flex flex-wrap h-auto gap-1 bg-blue-50/60 border border-blue-100/40 p-1">
            <TabsTrigger value="all">All ({total})</TabsTrigger>
            <TabsTrigger value="doubt">
              <MessageSquare className="w-3 h-3 mr-1" /> Doubts ({counts.doubt})
            </TabsTrigger>
            <TabsTrigger value="discussion">
              <BookOpen className="w-3 h-3 mr-1" /> Discussions ({counts.discussion})
            </TabsTrigger>
            <TabsTrigger value="knowledge_base">
              <FileText className="w-3 h-3 mr-1" /> Resources ({counts.knowledge_base})
            </TabsTrigger>
          </TabsList>

          <TabsContent value={activeTab || 'all'}>
            {loading ? (
              <div className="space-y-2 py-2">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="rounded-xl border border-border/40 bg-white/70 p-4">
                    <div className="flex items-center gap-4">
                      <Skeleton className="w-10 h-10 rounded-lg" />
                      <div className="flex-1">
                        <Skeleton className="h-3.5 rounded w-2/3 mb-2" />
                        <Skeleton className="h-3 rounded w-1/2" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : bookmarks.length === 0 ? (
              <div className="text-center py-16">
                <Bookmark className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-40" />
                <h3 className="text-lg font-medium">No bookmarks yet</h3>
                <p className="text-muted-foreground">
                  Save doubts, discussions, and resources for quick access later.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((bm) => {
                  const Icon = typeIcons[bm.target_type] || FileText;
                  return (
                    <Card key={bm.id} className="hover:shadow-sm transition-shadow">
                      <CardContent className="p-4 flex items-center gap-4">
                        <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                          <Icon className="w-5 h-5 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{bm.target_title || bm.target_id}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <Badge variant="outline" className="text-xs">{typeLabels[bm.target_type]}</Badge>
                            {bm.target_status && (
                              <Badge className={`text-xs ${statusColors[bm.target_status] || ''}`}>
                                {statusLabel(bm.target_status)}
                              </Badge>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {new Date(bm.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          {bm.note && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{bm.note}</p>}
                        </div>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => handleOpen(bm)}>
                            <ExternalLink className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-700" onClick={() => handleRemove(bm.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </motion.div>
  );
};

export default BookmarksPage;
