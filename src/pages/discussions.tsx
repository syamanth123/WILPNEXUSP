import { useState, useRef, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition, staggerContainer, staggerItem } from '@/lib/design-system/animations';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  FileText, ArrowLeft, Calendar, User, Tag, MessageSquare, Search, Plus, Loader2,
  Upload, Image, Video, X, Paperclip, ThumbsUp, Pin, Send, ExternalLink, Users,
  Trash2, Bookmark, BookmarkCheck,
} from 'lucide-react';
import { useDiscussions, DiscussionReply } from '@/hooks/useDiscussions';
import { useBookmarks } from '@/hooks/useBookmarks';
import { useProfile } from '@/hooks/useProfile';
import { useAuth } from '@/auth/AuthContext';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface DiscussionsProps {
  onNavigate: (page: string) => void;
  workspace?: 'mathematics' | 'communication' | null;
  role?: 'student' | 'faculty' | 'admin' | 'ta';
}

interface UploadedAttachment {
  name: string;
  type: 'image' | 'pdf' | 'video' | 'document';
  file: File;
  preview?: string;
}

const getRelativeTime = (timestamp: string) => {
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
};

const getFileType = (file: File): UploadedAttachment['type'] => {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type.startsWith('video/')) return 'video';
  return 'document';
};

const getFileIcon = (type: UploadedAttachment['type']) => {
  switch (type) {
    case 'image': return <Image className="w-4 h-4 text-blue-500" />;
    case 'pdf': return <FileText className="w-4 h-4 text-red-500" />;
    case 'video': return <Video className="w-4 h-4 text-purple-500" />;
    default: return <FileText className="w-4 h-4 text-amber-500" />;
  }
};

const Discussions = ({ onNavigate, workspace, role = 'student' }: DiscussionsProps) => {
  const { discussions, loading, addDiscussion, addDiscussionWithFiles, toggleHelpful, togglePin, deleteDiscussion, fetchReplies, addReply, addReplyWithFiles } = useDiscussions(workspace);
  const { toggleBookmark, checkBookmarked } = useBookmarks('discussion');
  const { profile } = useProfile();
  const { user } = useAuth();
  const isFaculty = role === 'faculty' || role === 'admin' || role === 'ta';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newType, setNewType] = useState('Discussion');
  const [creating, setCreating] = useState(false);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replyAttachments, setReplyAttachments] = useState<UploadedAttachment[]>([]);
  const [replies, setReplies] = useState<DiscussionReply[]>([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [postingReply, setPostingReply] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replyFileRef = useRef<HTMLInputElement>(null);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());

  // Fetch replies when a discussion is selected
  useEffect(() => {
    if (!selectedId) {
      setReplies([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setRepliesLoading(true);
      const data = await fetchReplies(selectedId);
      if (!cancelled) {
        setReplies(data);
        setRepliesLoading(false);
      }
    };
    load();
    const interval = setInterval(load, 10000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [selectedId]);

  // ─── Helpful vote tracking (per-user in localStorage) ───
  const myEmail = useMemo(() => {
    const fromCtx = String((user as any)?.email || (user as any)?.id || '').toLowerCase().trim();
    if (fromCtx) return fromCtx;
    try {
      const raw = localStorage.getItem('wilp_user');
      const parsed = raw ? JSON.parse(raw) : null;
      return String(parsed?.email || '').toLowerCase().trim();
    } catch { return ''; }
  }, [user]);

  const helpfulStorageKey = useMemo(
    () => `wilp_disc_helpful_${myEmail || 'anon'}`,
    [myEmail],
  );

  const [helpfulVotes, setHelpfulVotes] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(helpfulStorageKey);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch { return new Set(); }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(helpfulStorageKey);
      setHelpfulVotes(new Set(raw ? JSON.parse(raw) : []));
    } catch { setHelpfulVotes(new Set()); }
  }, [helpfulStorageKey]);

  const persistHelpfulVotes = (next: Set<string>) => {
    setHelpfulVotes(next);
    try { localStorage.setItem(helpfulStorageKey, JSON.stringify(Array.from(next))); } catch {}
  };

  const handleDiscussionHelpful = async (discussionId: string) => {
    const disc = discussions.find(d => d.id === discussionId);
    if (!disc) return;
    const current = Number(disc.helpful_count || 0);
    const hasVoted = helpfulVotes.has(discussionId);
    const nextCount = hasVoted ? Math.max(0, current - 1) : current + 1;
    const nextVotes = new Set(helpfulVotes);
    if (hasVoted) nextVotes.delete(discussionId); else nextVotes.add(discussionId);
    persistHelpfulVotes(nextVotes);
    try {
      await toggleHelpful(discussionId, nextCount);
    } catch {
      persistHelpfulVotes(new Set(helpfulVotes));
      toast({ title: 'Failed to update', variant: 'destructive' });
    }
  };

  const selectedDiscussion = discussions.find((d) => d.id === selectedId);

  // Check bookmark status for visible discussions
  useEffect(() => {
    const checkAll = async () => {
      const ids = new Set<string>();
      for (const d of discussions) {
        try {
          const isBookmarked = await checkBookmarked('discussion', d.id);
          if (isBookmarked) ids.add(d.id);
        } catch { /* ignore */ }
      }
      setBookmarkedIds(ids);
    };
    if (discussions.length > 0) checkAll();
  }, [discussions]);

  const handleToggleBookmark = async (e: React.MouseEvent, discussionId: string) => {
    e.stopPropagation();
    try {
      const result = await toggleBookmark('discussion', discussionId);
      setBookmarkedIds(prev => {
        const next = new Set(prev);
        if (result.bookmarked) next.add(discussionId); else next.delete(discussionId);
        return next;
      });
      toast({ title: result.bookmarked ? 'Bookmarked!' : 'Bookmark removed' });
    } catch {
      toast({ title: 'Failed to toggle bookmark', variant: 'destructive' });
    }
  };

  const handleTogglePin = async (e: React.MouseEvent, discussionId: string) => {
    e.stopPropagation();
    try {
      await togglePin(discussionId);
      toast({ title: 'Pin status updated!' });
    } catch {
      toast({ title: 'Failed to update pin', variant: 'destructive' });
    }
  };

  const handleDelete = async (e: React.MouseEvent, discussionId: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this discussion? This cannot be undone.')) return;
    try {
      await deleteDiscussion(discussionId);
      if (selectedId === discussionId) setSelectedId(null);
      toast({ title: 'Discussion deleted' });
    } catch {
      toast({ title: 'Failed to delete', variant: 'destructive' });
    }
  };

  const filtered = useMemo(() => {
    return discussions.filter((d) => {
      const matchesSearch = !searchQuery ||
        d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = filterType === 'all' || d.type === filterType;
      return matchesSearch && matchesType;
    });
  }, [discussions, searchQuery, filterType]);

  const typeBadgeColor = (type: string) => {
    switch (type) {
      case 'Announcement': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'Resource': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'Study Material': return 'bg-amber-100 text-amber-700 border-amber-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, target: 'create' | 'reply') => {
    const files = e.target.files;
    if (!files) return;

    const newAttachments: UploadedAttachment[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 25 * 1024 * 1024) {
        toast({ title: 'File too large', description: `${file.name} exceeds 25MB limit`, variant: 'destructive' });
        continue;
      }
      const type = getFileType(file);
      const attachment: UploadedAttachment = { name: file.name, type, file };

      if (type === 'image') {
        const reader = new FileReader();
        reader.onload = () => {
          attachment.preview = reader.result as string;
          if (target === 'create') setAttachments(prev => [...prev]);
          else setReplyAttachments(prev => [...prev]);
        };
        reader.readAsDataURL(file);
      }
      newAttachments.push(attachment);
    }

    if (target === 'create') setAttachments(prev => [...prev, ...newAttachments]);
    else setReplyAttachments(prev => [...prev, ...newAttachments]);
    e.target.value = '';
  };

  const removeAttachment = (index: number, target: 'create' | 'reply') => {
    if (target === 'create') setAttachments(prev => prev.filter((_, i) => i !== index));
    else setReplyAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleCreate = async () => {
    if (!newTitle.trim() || !newDescription.trim()) {
      toast({ title: 'Please fill in title and description', variant: 'destructive' });
      return;
    }
    try {
      setCreating(true);
      const base = {
        title: newTitle.trim(),
        description: newDescription.trim(),
        posted_by: profile?.name || user?.name || 'Anonymous',
        workspace: workspace || 'mathematics',
        type: newType,
      };

      if (attachments.length > 0) {
        await addDiscussionWithFiles(base, attachments.map(a => a.file));
      } else {
        await addDiscussion(base);
      }

      toast({ title: 'Discussion created successfully!' });
      setNewTitle('');
      setNewDescription('');
      setNewType('Discussion');
      setAttachments([]);
      setCreateOpen(false);
    } catch {
      toast({ title: 'Failed to create discussion', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const handlePostReply = async () => {
    if (!replyText.trim() || !selectedId) {
      toast({ title: 'Please write a reply', variant: 'destructive' });
      return;
    }
    try {
      setPostingReply(true);
      const postedBy = profile?.name || user?.name || 'Anonymous';

      if (replyAttachments.length > 0) {
        await addReplyWithFiles(
          selectedId,
          { posted_by: postedBy, content: replyText.trim() },
          replyAttachments.map(a => a.file),
        );
      } else {
        await addReply(selectedId, { posted_by: postedBy, content: replyText.trim() });
      }

      toast({ title: 'Reply posted!', description: 'Your reply has been added to the thread.' });
      setReplyText('');
      setReplyAttachments([]);
      // Refresh replies
      const updated = await fetchReplies(selectedId);
      setReplies(updated);
    } catch {
      toast({ title: 'Failed to post reply', variant: 'destructive' });
    } finally {
      setPostingReply(false);
    }
  };

  const hiddenInputs = (
    <>
      <input ref={fileInputRef} type="file" className="hidden" multiple
        accept="image/*,.pdf,.doc,.docx,.txt,.md,.ppt,.pptx,video/*"
        onChange={(e) => handleFileSelect(e, 'create')} />
      <input ref={replyFileRef} type="file" className="hidden" multiple
        accept="image/*,.pdf,.doc,.docx,.txt,.md,video/*"
        onChange={(e) => handleFileSelect(e, 'reply')} />
    </>
  );

  // ─── DETAIL VIEW ───
  if (selectedDiscussion) {
    return (
      <div className="min-h-screen bg-background">
        {hiddenInputs}
        <div className="max-w-3xl mx-auto px-4 py-8">
          <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}
            className="mb-4 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to Discussions
          </Button>

          <Card className="mb-6 border-2">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Badge className={cn('text-xs', typeBadgeColor(selectedDiscussion.type))}>
                    {selectedDiscussion.type}
                  </Badge>
                  {selectedDiscussion.is_pinned && <Pin className="w-4 h-4 text-blue-500" />}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn('h-8 w-8', bookmarkedIds.has(selectedDiscussion.id) ? 'text-amber-500' : 'text-muted-foreground')}
                    onClick={(e) => handleToggleBookmark(e, selectedDiscussion.id)}
                  >
                    {bookmarkedIds.has(selectedDiscussion.id) ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </Button>
                  {isFaculty && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={cn('h-8 w-8', selectedDiscussion.is_pinned ? 'text-blue-500' : 'text-muted-foreground')}
                        onClick={(e) => handleTogglePin(e, selectedDiscussion.id)}
                        title={selectedDiscussion.is_pinned ? 'Unpin' : 'Pin to top'}
                      >
                        <Pin className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={(e) => handleDelete(e, selectedDiscussion.id)}
                        title="Delete discussion"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <CardTitle className="text-xl font-semibold text-foreground break-words">
                {selectedDiscussion.title}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mt-2">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
                    <User className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <span className="font-medium text-foreground">{selectedDiscussion.posted_by}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  <span>{getRelativeTime(selectedDiscussion.created_at)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4" />
                  <span>{selectedDiscussion.reply_count} replies</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="prose prose-sm max-w-none">
                <p className="text-foreground leading-relaxed whitespace-pre-wrap break-words overflow-hidden">{selectedDiscussion.description}</p>
                {selectedDiscussion.topics && selectedDiscussion.topics.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {selectedDiscussion.topics.map((t) => (
                      <Badge key={t} variant="outline" className="text-xs">
                        <Tag className="w-3 h-3 mr-1" />{t}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              {selectedDiscussion.attachment && (
                <div className="border border-border rounded-xl p-4 bg-muted/20">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Attachments</h3>
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const names = selectedDiscussion.attachment!.split(', ');
                      const urls = selectedDiscussion.file_urls ? selectedDiscussion.file_urls.split(', ') : [];
                      return names.map((name, i) => {
                        const url = urls[i];
                        if (url) {
                          return (
                            <a
                              key={i}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-card hover:bg-primary/5 hover:border-primary/30 transition-all cursor-pointer"
                            >
                              {name.match(/\.(pdf)$/i)
                                ? <FileText className="w-4 h-4 text-red-500" />
                                : name.match(/\.(png|jpg|jpeg|gif|webp|svg)$/i)
                                  ? <Image className="w-4 h-4 text-blue-500" />
                                  : name.match(/\.(mp4|webm|mov|avi)$/i)
                                    ? <Video className="w-4 h-4 text-purple-500" />
                                    : <Paperclip className="w-4 h-4 text-primary" />
                              }
                              <span className="text-sm font-medium text-foreground">{name}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                            </a>
                          );
                        }
                        return (
                          <div key={i} className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-card">
                            <Paperclip className="w-4 h-4 text-primary" />
                            <span className="text-sm font-medium text-foreground">{name}</span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3 pt-2 border-t border-border">
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    'transition-all',
                    helpfulVotes.has(selectedDiscussion.id)
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-primary',
                  )}
                  onClick={() => handleDiscussionHelpful(selectedDiscussion.id)}
                >
                  <ThumbsUp className="w-4 h-4 mr-1" />
                  Helpful{(selectedDiscussion.helpful_count || 0) > 0 && ` (${selectedDiscussion.helpful_count})`}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Replies List */}
          {repliesLoading && replies.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : replies.length > 0 ? (
            <div className="space-y-3 mb-6">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                {replies.length} {replies.length === 1 ? 'Reply' : 'Replies'}
              </h3>
              {replies.map((reply) => (
                <Card key={reply.id} className="border">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                        <User className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <span className="text-sm font-medium text-foreground">{reply.posted_by}</span>
                      <span className="text-xs text-muted-foreground">{getRelativeTime(reply.created_at)}</span>
                    </div>
                    <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{reply.content}</p>
                    {reply.attachment && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {(() => {
                          const names = reply.attachment.split(', ');
                          const urls = reply.file_urls ? reply.file_urls.split(', ') : [];
                          return names.map((name, i) => {
                            const url = urls[i];
                            if (url) {
                              return (
                                <a key={i} href={url} target="_blank" rel="noopener noreferrer"
                                  className="flex items-center gap-1.5 px-2 py-1 rounded border border-border bg-muted/20 hover:bg-primary/5 text-xs">
                                  <Paperclip className="w-3 h-3 text-primary" />
                                  <span className="font-medium">{name}</span>
                                  <ExternalLink className="w-3 h-3 text-muted-foreground" />
                                </a>
                              );
                            }
                            return (
                              <span key={i} className="flex items-center gap-1.5 px-2 py-1 rounded border border-border bg-muted/20 text-xs">
                                <Paperclip className="w-3 h-3" />
                                <span className="font-medium">{name}</span>
                              </span>
                            );
                          });
                        })()}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4 mb-2">No replies yet. Be the first to respond!</p>
          )}

          {/* Reply Section */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-semibold text-foreground flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" /> Post a Reply
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                placeholder="Share your thoughts, add context, or ask follow-up questions..."
                className="min-h-[120px] resize-none"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
              />
              {replyAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {replyAttachments.map((a, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/30">
                      {getFileIcon(a.type)}
                      <span className="text-xs font-medium truncate max-w-[120px]">{a.name}</span>
                      <button onClick={() => removeAttachment(i, 'reply')} className="text-muted-foreground hover:text-destructive">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between">
                <Button variant="outline" size="sm" onClick={() => replyFileRef.current?.click()}>
                  <Paperclip className="w-4 h-4 mr-1" /> Attach Files
                </Button>
                <Button onClick={handlePostReply} disabled={!replyText.trim() || postingReply}>
                  {postingReply ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />}
                  Post Reply
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // ─── LIST VIEW ───
  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen bg-background">
      {hiddenInputs}
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center shadow-md">
                <MessageSquare className="w-4 h-4 text-white" />
              </div>
              Discussions
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {isFaculty ? 'Create threads, share resources, and manage discussions' : 'Join discussions, share ideas, and collaborate with peers'}
              {workspace && ` — ${workspace === 'mathematics' ? 'Mathematics & Analytics' : 'Professional Communication'}`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              className="gap-1.5 border-primary/30 text-primary hover:bg-primary/5"
              onClick={() => onNavigate('peer-groups')}
            >
              <Users className="w-4 h-4" />
              Study Groups
            </Button>
            <Badge variant="outline" className="text-sm px-3 py-1">
              {filtered.length} {filtered.length === 1 ? 'thread' : 'threads'}
            </Badge>
            {isFaculty && (
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-primary hover:bg-primary/90">
                    <Plus className="w-4 h-4 mr-1" /> New Thread
                  </Button>
                </DialogTrigger>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-primary" />
                    Create Discussion Thread
                  </DialogTitle>
                  <DialogDescription>
                    Start a new discussion for your class with optional supporting files.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  <div>
                    <label className="text-sm font-medium text-foreground mb-1 block">Title</label>
                    <Input placeholder="Give your discussion a clear title..."
                      value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground mb-1 block">Type</label>
                    <Select value={newType} onValueChange={setNewType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Discussion">Discussion</SelectItem>
                        <SelectItem value="Announcement">Announcement</SelectItem>
                        <SelectItem value="Resource">Resource</SelectItem>
                        <SelectItem value="Study Material">Study Material</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground mb-1 block">Description</label>
                    <Textarea
                      placeholder="Write your discussion content, share ideas, resources, or questions..."
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      className="min-h-[120px] resize-none"
                    />
                  </div>

                  {/* File Upload */}
                  <div>
                    <label className="text-sm font-medium text-foreground mb-2 block">Attachments (Optional)</label>
                    <div
                      className="border-2 border-dashed border-border rounded-xl p-4 text-center cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-all"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">Drop files here or click to upload</p>
                      <p className="text-xs text-muted-foreground mt-1">PDF, Images, Videos, Documents — Max 25MB each</p>
                    </div>
                    {attachments.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {attachments.map((a, i) => (
                          <div key={i} className="flex items-center gap-3 p-2 rounded-lg border border-border bg-muted/20">
                            {a.preview ? (
                              <img src={a.preview} alt={a.name} className="w-10 h-10 rounded-lg object-cover" />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                                {getFileIcon(a.type)}
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{a.name}</p>
                              <p className="text-xs text-muted-foreground capitalize">{a.type} · {(a.file.size / 1024).toFixed(0)} KB</p>
                            </div>
                            <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => removeAttachment(i, 'create')}>
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={() => { setCreateOpen(false); setAttachments([]); }}>Cancel</Button>
                    <Button onClick={handleCreate} disabled={creating}>
                      {creating && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                      Create Thread
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            )}
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search discussions..." value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
          </div>
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="Discussion">Discussion</SelectItem>
              <SelectItem value="Announcement">Announcement</SelectItem>
              <SelectItem value="Resource">Resource</SelectItem>
              <SelectItem value="Study Material">Study Material</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Thread Stats Summary */}
        {isFaculty && discussions.length > 0 && (
          <div className="flex items-center gap-3 mb-6 px-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{discussions.length} total threads</span>
            <span className="text-border">|</span>
            <span>{discussions.filter(d => d.is_pinned).length} pinned</span>
            <span className="text-border">|</span>
            <span>{discussions.reduce((sum, d) => sum + (d.reply_count || 0), 0)} total replies</span>
            <span className="text-border">|</span>
            <span>{discussions.filter(d => d.type === 'Announcement').length} announcements</span>
            <span className="text-border">|</span>
            <span>{discussions.filter(d => d.type === 'Discussion').length} discussions</span>
          </div>
        )}

        {/* Thread List */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <div className="bg-card border border-border rounded-2xl p-8 max-w-md mx-auto">
              <MessageSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No discussions found</h3>
              <p className="text-muted-foreground mb-4">
                {searchQuery ? 'Try a different search query' : isFaculty ? 'Be the first to start a discussion!' : 'No discussions yet. Check back later!'}
              </p>
              {isFaculty && (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4 mr-1" /> New Thread
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Pinned threads first */}
            {filtered.filter(d => d.is_pinned).map((discussion) => (
              <Card key={discussion.id}
                className="cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5 border-l-4 border-l-blue-500"
                onClick={() => setSelectedId(discussion.id)}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Pin className="w-3.5 h-3.5 text-blue-500" />
                        <Badge className={cn('text-[10px] shrink-0', typeBadgeColor(discussion.type))}>{discussion.type}</Badge>
                        <h3 className="font-semibold text-foreground truncate">{discussion.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-1 mb-2 ml-6">{discussion.description}</p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground ml-6">
                        <span className="flex items-center gap-1"><User className="w-3 h-3" />{discussion.posted_by}</span>
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{getRelativeTime(discussion.created_at)}</span>
                        <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" />{discussion.reply_count} replies</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {discussion.attachment && <Paperclip className="w-4 h-4 text-muted-foreground" />}
                      <Button variant="ghost" size="icon" className={cn('h-7 w-7', bookmarkedIds.has(discussion.id) ? 'text-amber-500' : 'text-muted-foreground')}
                        onClick={(e) => handleToggleBookmark(e, discussion.id)}>
                        {bookmarkedIds.has(discussion.id) ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      </Button>
                      {isFaculty && (
                        <>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-blue-500"
                            onClick={(e) => handleTogglePin(e, discussion.id)} title="Unpin">
                            <Pin className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={(e) => handleDelete(e, discussion.id)} title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {/* Regular threads */}
            {filtered.filter(d => !d.is_pinned).map((discussion) => (
              <Card key={discussion.id}
                className="cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5"
                onClick={() => setSelectedId(discussion.id)}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge className={cn('text-[10px] shrink-0', typeBadgeColor(discussion.type))}>{discussion.type}</Badge>
                        <h3 className="font-semibold text-foreground truncate">{discussion.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-1 mb-2">{discussion.description}</p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><User className="w-3 h-3" />{discussion.posted_by}</span>
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{getRelativeTime(discussion.created_at)}</span>
                        <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" />{discussion.reply_count} replies</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {discussion.attachment && <Paperclip className="w-4 h-4 text-muted-foreground" />}
                      <Button variant="ghost" size="icon" className={cn('h-7 w-7', bookmarkedIds.has(discussion.id) ? 'text-amber-500' : 'text-muted-foreground')}
                        onClick={(e) => handleToggleBookmark(e, discussion.id)}>
                        {bookmarkedIds.has(discussion.id) ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      </Button>
                      {isFaculty && (
                        <>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground"
                            onClick={(e) => handleTogglePin(e, discussion.id)} title="Pin to top">
                            <Pin className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={(e) => handleDelete(e, discussion.id)} title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default Discussions;
