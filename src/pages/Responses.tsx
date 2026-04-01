// src/pages/Responses.tsx
import { useMemo, useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  ThumbsUp,
  CheckCircle2,
  MessageCircle,
  Send,
  Award,
  ShieldCheck,
  Edit3,
  Users,
  Loader2,
  Image as ImageIcon,
  ExternalLink,
} from "lucide-react";

import MathMarkdown from "@/components/MathMarkdown";
import { Doubt } from "@/data/mockData";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import GenerativeAISummary from "@/components/GenerativeAISummary";
import { useResponses, toMockResponseFormat } from "@/hooks/useResponses";
import { useDoubts } from "@/hooks/useDoubts";
import { toPublicFileUrl } from "@/lib/fileUrl";
import { useAuth } from "@/auth/AuthContext";
import ImagePreviewModal from "@/components/ImagePreviewModal";
import { api } from "@/lib/api";
import {
  appendCollaborativeMessage,
  formatTimeAgo,
  parseCollaborativeThread,
  serializeCollaborativeThread,
  type CollabMessage,
} from "@/lib/collabThread";

interface ResponsesProps {
  doubt: Doubt | null;
  onNavigate: (page: string) => void;
  isPanel?: boolean;
  onClose?: () => void;
}

const isFacultyResponderType = (type: string) =>
  type === "teacher" || type === "faculty";

const mdComponents = {
  h1: (props: any) => <h1 className="text-base font-semibold mb-2" {...props} />,
  h2: (props: any) => <h2 className="text-sm font-semibold mb-2" {...props} />,
  h3: (props: any) => <h3 className="text-sm font-semibold mb-1" {...props} />,
  p: (props: any) => <p className="whitespace-pre-wrap break-words overflow-hidden" {...props} />,
  ul: (props: any) => <ul className="list-disc pl-5 space-y-1" {...props} />,
  ol: (props: any) => <ol className="list-decimal pl-5 space-y-1" {...props} />,
  li: (props: any) => <li className="leading-relaxed" {...props} />,
  code: (props: any) => (
    <code className="rounded bg-muted px-1 py-0.5 text-[0.85em]" {...props} />
  ),
  blockquote: (props: any) => (
    <blockquote className="border-l-2 border-border pl-3 text-muted-foreground" {...props} />
  ),
  a: (props: any) => <a className="underline" target="_blank" rel="noreferrer" {...props} />,
};

const Responses = ({ doubt, onNavigate, isPanel = false, onClose }: ResponsesProps) => {
  const [newResponse, setNewResponse] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [responseSection, setResponseSection] = useState<"faculty" | "community" | "student">("faculty");

  const [collaborativeAnswer, setCollaborativeAnswer] = useState(
    doubt?.collaborativeAnswer || null,
  );
  const [isEditingCollab, setIsEditingCollab] = useState(false);
  const [collabEditText, setCollabEditText] = useState("");
  const [isAttachmentPreviewOpen, setIsAttachmentPreviewOpen] = useState(false);

  const collabScrollRef = useRef<HTMLDivElement | null>(null);
  const [isSavingAiSummary, setIsSavingAiSummary] = useState(false);

  const { toast } = useToast();
  const { user } = useAuth();

  const {
    responses: dbResponses,
    loading: responsesLoading,
    addResponse,
    toggleHelpful,
    verifyResponse,
    resolveResponse,
  } = useResponses(doubt?.id);

  const { updateDoubt } = useDoubts();

  const responses = useMemo(() => (dbResponses || []).map(toMockResponseFormat), [dbResponses]);

  useEffect(() => {
    setNewResponse("");
    setIsSubmitting(false);
    setCollaborativeAnswer(doubt?.collaborativeAnswer || null);
    setIsEditingCollab(false);
    setCollabEditText("");
    setIsSavingAiSummary(false);
  }, [doubt?.id]);

  if (!doubt) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">No doubt selected</p>
          <Button onClick={() => onNavigate("home")}>Go to Home</Button>
        </div>
      </div>
    );
  }

  const imgSrc = toPublicFileUrl(doubt.imageUrl);

  const sortedResponses = useMemo(() => {
    const rolePriority = (t: string) => (isFacultyResponderType(t) ? 0 : 1);

    return [...responses].sort((a: any, b: any) => {
      const p = rolePriority(a.responderType) - rolePriority(b.responderType);
      if (p !== 0) return p;

      const r = Number(!!b.isResolved) - Number(!!a.isResolved);
      if (r !== 0) return r;

      return Number(b.helpfulCount || 0) - Number(a.helpfulCount || 0);
    });
  }, [responses]);

  const facultyResponses = useMemo(
    () => sortedResponses.filter((r: any) => isFacultyResponderType(r.responderType)),
    [sortedResponses],
  );

  const studentResponses = useMemo(
    () =>
      sortedResponses.filter(
        (r: any) => !isFacultyResponderType(r.responderType) && r.responderType !== "ai",
      ),
    [sortedResponses],
  );

  const getAvatarClass = (type: string) => {
    if (isFacultyResponderType(type)) {
      return "bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300";
    }
    if (type === "ai") return "bg-primary text-primary-foreground";
    return "bg-secondary text-secondary-foreground";
  };

  const role = String((user as any)?.role || "").toLowerCase();
  const canModerate = ["faculty", "admin", "ta", "mentor", "moderator"].includes(role);

  // ✅ Helpful toggle stored per-user in localStorage
  const myEmail = useMemo(() => {
    const fromCtx = String((user as any)?.email || (user as any)?.id || "")
      .toLowerCase()
      .trim();
    if (fromCtx) return fromCtx;
    try {
      const raw = localStorage.getItem("wilp_user");
      const parsed = raw ? JSON.parse(raw) : null;
      return String(parsed?.email || "").toLowerCase().trim();
    } catch {
      return "";
    }
  }, [user]);

  const helpfulStorageKey = useMemo(
    () => `wilp_helpful_votes_${myEmail || "anon"}`,
    [myEmail],
  );

  const [helpfulVotes, setHelpfulVotes] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(helpfulStorageKey);
      const arr = raw ? (JSON.parse(raw) as string[]) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(helpfulStorageKey);
      const arr = raw ? (JSON.parse(raw) as string[]) : [];
      setHelpfulVotes(new Set(Array.isArray(arr) ? arr : []));
    } catch {
      setHelpfulVotes(new Set());
    }
  }, [helpfulStorageKey]);

  const persistHelpfulVotes = (next: Set<string>) => {
    setHelpfulVotes(next);
    try {
      localStorage.setItem(helpfulStorageKey, JSON.stringify(Array.from(next)));
    } catch {
      // ignore
    }
  };

  const handleHelpful = async (responseId: string) => {
    const response = (dbResponses || []).find((r: any) => r.id === responseId);
    if (!response) return;

    const current = Number((response as any).helpful_count || 0);
    const hasVoted = helpfulVotes.has(responseId);
    const nextCount = hasVoted ? Math.max(0, current - 1) : current + 1;

    const nextVotes = new Set(helpfulVotes);
    if (hasVoted) nextVotes.delete(responseId);
    else nextVotes.add(responseId);
    persistHelpfulVotes(nextVotes);

    try {
      await toggleHelpful(responseId, nextCount);
    } catch (e: any) {
      persistHelpfulVotes(new Set(helpfulVotes));
      toast({
        title: "Failed",
        description: e?.message || "Could not update helpful count",
        variant: "destructive",
      });
    }
  };

  const handleVerify = async (responseId: string) => {
    try {
      await verifyResponse(responseId);
      toast({ title: "Response Verified", description: "Verified as faculty/TA/admin." });
    } catch (e: any) {
      toast({
        title: "Verify failed",
        description: e?.message || "Only faculty/TA/admin can verify.",
        variant: "destructive",
      });
    }
  };

  const handleMarkResolved = async (responseId: string) => {
    try {
      await resolveResponse(responseId);

      const safeId = encodeURIComponent(doubt.id);
      const freshResponses = await api<any[]>(`/doubts/${safeId}/responses`, {
        method: "GET",
      });
      const anyResolved = Array.isArray(freshResponses)
        ? freshResponses.some((r) => Boolean(r?.is_resolved))
        : false;
      const nextDoubtStatus = anyResolved
        ? "resolved"
        : Array.isArray(freshResponses) && freshResponses.length > 0
        ? "answered"
        : "unanswered";

      await updateDoubt(doubt.id, { status: nextDoubtStatus });
      toast({ title: "Updated", description: "Resolve status updated successfully." });
    } catch (e: any) {
      toast({
        title: "Resolve failed",
        description: e?.message || "Only faculty/TA/admin can resolve.",
        variant: "destructive",
      });
    }
  };

  const handleSubmitResponse = async () => {
    if (!newResponse.trim()) return;

    setIsSubmitting(true);
    try {
      await addResponse({ content: newResponse.trim() });

      if (doubt.status === "unanswered") {
        await updateDoubt(doubt.id, { status: "answered" });
      }

      setNewResponse("");
      toast({ title: "Response submitted", description: "Your response has been added." });
    } catch (error: any) {
      console.error("Error submitting response:", error);
      toast({
        title: "Error submitting response",
        description: error?.message || "Unauthorized / backend rejected the request.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveCollabAnswer = async () => {
    const text = collabEditText.trim();
    if (!text) return;

    const by = (user as any)?.name || (user as any)?.email || "Community";
    const urole = String((user as any)?.role || "student");
    const avatar = (user as any)?.avatar || null;

    const existingThread = parseCollaborativeThread({
      content: String(collaborativeAnswer?.content || ""),
      lastUpdatedBy: collaborativeAnswer?.lastUpdatedBy,
      lastUpdatedAt: collaborativeAnswer?.lastUpdatedAt,
    });

    const nextThread = appendCollaborativeMessage(existingThread, {
      authorName: by,
      authorRole: urole,
      authorAvatar: avatar,
      content: text,
    });

    const serialized = serializeCollaborativeThread(nextThread);

    try {
      await updateDoubt(doubt.id, {
        collaborative_answer_content: serialized,
        collaborative_answer_updated_by: by,
        collaborative_answer_updated_at: new Date().toISOString(),
      });

      setCollaborativeAnswer({
        content: serialized,
        lastUpdatedBy: by,
        lastUpdatedAt: "Just now",
      });

      setCollabEditText("");
      setIsEditingCollab(false);

      setTimeout(() => {
        collabScrollRef.current?.scrollTo({
          top: collabScrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      }, 50);

      toast({ title: "Collaborative Answer Updated", description: "Saved successfully." });
    } catch (error: any) {
      console.error("Error saving collaborative answer:", error);
      toast({
        title: "Error saving answer",
        description: error?.message || "Please try again later.",
        variant: "destructive",
      });
    }
  };

  const handleAiGeneratedSummary = async (summaryMarkdown: string) => {
    const text = String(summaryMarkdown || "").trim();
    if (!text) return;
    if (isSavingAiSummary) return;

    setIsSavingAiSummary(true);

    const by = (user as any)?.name || (user as any)?.email || "AI Copilot";

    const existingThread = parseCollaborativeThread({
      content: String(collaborativeAnswer?.content || ""),
      lastUpdatedBy: collaborativeAnswer?.lastUpdatedBy,
      lastUpdatedAt: collaborativeAnswer?.lastUpdatedAt,
    });

    const nextThread = appendCollaborativeMessage(existingThread, {
      authorName: "AI Copilot",
      authorRole: "assistant",
      authorAvatar: null,
      content: text,
    });

    const serialized = serializeCollaborativeThread(nextThread);

    try {
      await updateDoubt(doubt.id, {
        collaborative_answer_content: serialized,
        collaborative_answer_updated_by: by,
        collaborative_answer_updated_at: new Date().toISOString(),
      });

      setCollaborativeAnswer({
        content: serialized,
        lastUpdatedBy: by,
        lastUpdatedAt: "Just now",
      });

      setIsEditingCollab(false);

      toast({
        title: "Saved as Collaborative Answer",
        description: "AI summary saved into database successfully.",
      });
    } catch (e: any) {
      console.error("AI summary save error:", e);
      toast({
        title: "Save failed",
        description: e?.message || "Could not save AI summary to DB.",
        variant: "destructive",
      });
    } finally {
      setIsSavingAiSummary(false);
    }
  };

  return (
    <>
    <div className={isPanel ? "h-full overflow-y-auto" : "min-h-screen app-canvas bg-background"}>
      <div className={isPanel ? "px-4 py-4 max-w-full" : "page-shell max-w-5xl"}>
        {!isPanel && (
          <div className="flex items-center space-x-4 mb-6">
            <Button variant="ghost" size="sm" onClick={() => onNavigate("home")}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </div>
        )}
        {isPanel && onClose && (
          <div className="flex items-center justify-between mb-4">
            <Button variant="ghost" size="sm" onClick={onClose} className="gap-1.5 text-muted-foreground hover:text-foreground px-2">
              <ArrowLeft className="w-4 h-4" />
              Back to doubts
            </Button>
          </div>
        )}

        <Card className="surface-card mb-6 bg-card border-border">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <Avatar className="w-10 h-10">
                  {!doubt.isAnonymous && doubt.studentAvatar && (doubt.studentAvatar.startsWith("/") || doubt.studentAvatar.startsWith("http") || doubt.studentAvatar.includes("uploads/")) && (
                    <AvatarImage src={toPublicFileUrl(doubt.studentAvatar) || ""} alt={doubt.studentName} className="object-cover" />
                  )}
                  <AvatarFallback
                    className={cn(
                      doubt.isAnonymous
                        ? "bg-muted text-muted-foreground"
                        : "bg-primary text-primary-foreground",
                    )}
                  >
                    {doubt.isAnonymous ? "WP" : (doubt.studentName?.[0]?.toUpperCase() || "S")}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="flex items-center flex-wrap gap-x-1">
                    <p className="font-medium text-foreground truncate">
                      {doubt.isAnonymous ? "Working Professional" : doubt.studentName}
                    </p>
                    {!doubt.isAnonymous && doubt.studentJobTitle && (
                      <span className="text-sm text-muted-foreground truncate max-w-[150px]">• {doubt.studentJobTitle}</span>
                    )}
                    {!doubt.isAnonymous && doubt.semester && (
                      <span className="text-sm text-muted-foreground">• {doubt.semester}</span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{doubt.timestamp}</p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Badge variant="outline">{doubt.subject}</Badge>
                <Badge variant="outline">{doubt.category}</Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <h1 className="text-xl font-bold text-foreground mb-3 break-words">{doubt.title}</h1>
            <p className="text-foreground leading-relaxed break-words overflow-hidden">{doubt.description}</p>

            {imgSrc && (
              <div className="space-y-2.5 mt-4 p-3 rounded-xl border border-blue-100/70 bg-blue-50/30">
                <button
                  type="button"
                  onClick={() => setIsAttachmentPreviewOpen(true)}
                  className="w-full rounded-lg overflow-hidden border border-border bg-background hover:border-blue-300 transition-colors"
                >
                  <img
                    src={imgSrc}
                    alt="Doubt attachment"
                    className="w-full max-w-2xl max-h-80 object-contain mx-auto"
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => setIsAttachmentPreviewOpen(true)}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Preview
                  </Button>
                  <a
                    href={imgSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-primary underline break-all"
                    title={imgSrc}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open original
                  </a>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="surface-card mb-6 border-border/80">
          <CardContent className="p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-amber-100 bg-amber-50 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-amber-700">Faculty</p>
                <p className="text-lg font-semibold text-amber-900">{facultyResponses.length}</p>
              </div>
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-blue-700">Community</p>
                <p className="text-lg font-semibold text-blue-900">{studentResponses.length}</p>
              </div>
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-emerald-700">Total Responses</p>
                <p className="text-lg font-semibold text-emerald-900">{sortedResponses.length}</p>
              </div>
            </div>

            <Tabs value={responseSection} onValueChange={(value) => setResponseSection(value as "faculty" | "community" | "student")} className="mt-4">
              <TabsList className="grid h-auto w-full grid-cols-3 rounded-xl border border-border bg-background p-1">
                <TabsTrigger value="faculty" className="text-xs sm:text-sm">Faculty</TabsTrigger>
                <TabsTrigger value="community" className="text-xs sm:text-sm">Community Answer</TabsTrigger>
                <TabsTrigger value="student" className="text-xs sm:text-sm">Student Replies</TabsTrigger>
              </TabsList>

              <TabsContent value="faculty" className="mt-4">
                {responsesLoading ? (
                  <div className="flex items-center justify-center py-10">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  </div>
                ) : facultyResponses.length === 0 ? (
                  <Card className="empty-state-shell bg-card border-border">
                    <CardContent className="text-center py-8">
                      <ShieldCheck className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                      <p className="text-muted-foreground mb-1">No faculty responses yet</p>
                      <p className="text-sm text-muted-foreground">Post your response to get expert verification.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {facultyResponses.map((response: any) => {
                      const isTopAnswer = response.helpfulCount >= 5;
                      const voted = helpfulVotes.has(response.id);

                      return (
                        <Card
                          key={response.id}
                          className={cn(
                            "border-border transition-all relative",
                            "border-l-4 border-l-yellow-400 bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200 dark:border-yellow-800",
                            isTopAnswer &&
                              "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800",
                          )}
                        >
                          {response.isResolved && (
                            <div className="absolute top-3 right-3">
                              <Badge className="bg-success text-success-foreground">
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Resolved
                              </Badge>
                            </div>
                          )}

                          <CardHeader className="pb-3">
                            <div className="flex items-start">
                              <div className="flex items-center space-x-3">
                                <Avatar className="w-8 h-8">
                                  <AvatarFallback className={cn("text-xs", getAvatarClass(response.responderType))}>
                                    {response.responderAvatar}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                                    <div className="flex items-center gap-x-1">
                                      <p className="font-medium text-foreground">{response.responderName}</p>
                                      <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                                      <span className="text-xs text-muted-foreground">• {response.responderJobTitle}</span>
                                    </div>

                                    {isTopAnswer && (
                                      <Badge className="bg-amber-500 text-white hover:bg-amber-600 text-[10px] px-2 py-0.5 h-5">
                                        <Award className="w-2.5 h-2.5 mr-1" />
                                        Top Answer
                                      </Badge>
                                    )}
                                  </div>

                                  <p className="text-sm text-muted-foreground">{response.timestamp}</p>
                                </div>
                              </div>
                            </div>
                          </CardHeader>

                          <CardContent className="pt-0">
                            <MathMarkdown>{response.content}</MathMarkdown>

                            <div className="flex items-center justify-between flex-wrap gap-2 mt-4 pt-3 border-t border-border/50">
                              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleHelpful(response.id)}
                                  className={cn("flex items-center space-x-1", voted && "text-primary")}
                                  title={voted ? "Click again to undo" : "Mark as helpful"}
                                >
                                  <ThumbsUp className={cn("w-4 h-4", voted && "fill-current")} />
                                  <span>Helpful ({response.helpfulCount})</span>
                                </Button>

                                {canModerate && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleMarkResolved(response.id)}
                                    className={cn("flex items-center space-x-1", response.isResolved && "text-success")}
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>{response.isResolved ? "Resolved" : "Mark as Resolved"}</span>
                                  </Button>
                                )}

                                {canModerate && !response.isFacultyVerified && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleVerify(response.id)}
                                    className="flex items-center space-x-1 border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30"
                                  >
                                    <ShieldCheck className="w-4 h-4" />
                                    <span>Verify</span>
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="community" className="mt-4">
                <Card className="bg-gradient-to-br from-primary/5 to-accent/10 border-primary/20">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Users className="w-5 h-5 text-primary" />
                        <h2 className="text-lg font-semibold text-foreground">Collaborative Community Answer</h2>

                        {collaborativeAnswer && (
                          <Badge className="bg-green-500 text-white hover:bg-green-600">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Verified by Faculty
                          </Badge>
                        )}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsEditingCollab((v) => !v);
                          setCollabEditText("");
                        }}
                        className="flex items-center space-x-1"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>{isEditingCollab ? "Close" : "Contribute"}</span>
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent>
                    {(() => {
                      const thread: CollabMessage[] = parseCollaborativeThread({
                        content: String(collaborativeAnswer?.content || ""),
                        lastUpdatedBy: collaborativeAnswer?.lastUpdatedBy,
                        lastUpdatedAt: collaborativeAnswer?.lastUpdatedAt,
                      });

                      const me = (user?.name || user?.email || "").toLowerCase();

                      return (
                        <div className="space-y-4">
                          <div
                            ref={collabScrollRef}
                            className="max-h-72 overflow-y-auto rounded-xl border border-border bg-background/60 p-4"
                          >
                            {thread.length === 0 ? (
                              <p className="text-muted-foreground italic">Be the first to summarize the solution...</p>
                            ) : (
                              <div className="space-y-3">
                                {thread.map((m) => {
                                  const mine = me && String(m.authorName || "").toLowerCase() === me;

                                  return (
                                    <div key={m.id} className={cn("flex gap-3", mine && "justify-end")}>
                                      <div className={cn("max-w-[80%]", mine && "text-right")}>
                                        <div className={cn("text-xs text-muted-foreground mb-1", mine && "text-right")}>
                                          {m.authorName}
                                          {m.authorRole ? ` • ${m.authorRole}` : ""} • {formatTimeAgo(m.createdAt)}
                                        </div>

                                        <div
                                          className={cn(
                                            "inline-block rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm",
                                            mine
                                              ? "collab-bubble-mine"
                                              : "collab-bubble-other",
                                          )}
                                        >
                                          <MathMarkdown>
                                            {String(m.content || "")}
                                          </MathMarkdown>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {isEditingCollab && (
                            <div className="space-y-3">
                              <Textarea
                                value={collabEditText}
                                onChange={(e) => setCollabEditText(e.target.value)}
                                placeholder="Write a contribution to the community answer..."
                                className="min-h-[100px] bg-background"
                              />
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setIsEditingCollab(false);
                                    setCollabEditText("");
                                  }}
                                >
                                  Cancel
                                </Button>
                                <Button onClick={handleSaveCollabAnswer} size="sm">
                                  Save Contribution
                                </Button>
                              </div>
                            </div>
                          )}

                          <GenerativeAISummary
                            title={doubt.title}
                            description={doubt.description}
                            subject={doubt.subject}
                            category={doubt.category}
                            responses={sortedResponses.map((r: any) => r.content)}
                            onGenerated={handleAiGeneratedSummary}
                          />

                          {isSavingAiSummary && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Saving AI summary as collaborative answer...
                            </div>
                          )}

                          {collaborativeAnswer && (
                            <p className="text-xs text-muted-foreground">
                              Last updated by {collaborativeAnswer.lastUpdatedBy} • {collaborativeAnswer.lastUpdatedAt}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="student" className="mt-4">
                <div className="space-y-4">
                  {studentResponses.map((response: any) => {
                    const voted = helpfulVotes.has(response.id);

                    return (
                      <Card key={response.id} className="border-border transition-all relative">
                        {response.isResolved && (
                          <div className="absolute top-3 right-3">
                            <Badge className="bg-success text-success-foreground">
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                              Resolved
                            </Badge>
                          </div>
                        )}

                        <CardHeader className="pb-3">
                          <div className="flex items-start">
                            <div className="flex items-center space-x-3">
                              <Avatar className="w-8 h-8">
                                <AvatarFallback className={cn("text-xs", getAvatarClass(response.responderType))}>
                                  {response.responderAvatar}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                                  <div className="flex items-center gap-x-1">
                                    <p className="font-medium text-foreground">{response.responderName}</p>
                                    <span className="text-xs text-muted-foreground">• {response.responderJobTitle}</span>
                                  </div>
                                </div>
                                <p className="text-sm text-muted-foreground">{response.timestamp}</p>
                              </div>
                            </div>
                          </div>
                        </CardHeader>

                        <CardContent className="pt-0">
                          <MathMarkdown>{response.content}</MathMarkdown>

                          <div className="flex items-center justify-between flex-wrap gap-2 mt-4 pt-3 border-t border-border/50">
                            <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleHelpful(response.id)}
                                className={cn("flex items-center space-x-1", voted && "text-primary")}
                                title={voted ? "Click again to undo" : "Mark as helpful"}
                              >
                                <ThumbsUp className={cn("w-4 h-4", voted && "fill-current")} />
                                <span>Helpful ({response.helpfulCount})</span>
                              </Button>

                              {canModerate && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleMarkResolved(response.id)}
                                  className={cn("flex items-center space-x-1", response.isResolved && "text-success")}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>{response.isResolved ? "Resolved" : "Mark as Resolved"}</span>
                                </Button>
                              )}
                            </div>

                            {canModerate && !response.isFacultyVerified && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleVerify(response.id)}
                                className="flex items-center space-x-1 border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30"
                              >
                                <ShieldCheck className="w-4 h-4" />
                                <span>Verify</span>
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}

                  {studentResponses.length === 0 && (
                    <Card className="empty-state-shell bg-card border-border">
                      <CardContent className="text-center py-8">
                        <MessageCircle className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                        <p className="text-muted-foreground mb-2">No student responses yet</p>
                        <p className="text-sm text-muted-foreground">Be the first to help solve this doubt!</p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Add Response */}
        <Card className="surface-card bg-card border-border">
          <CardHeader>
            <h3 className="font-semibold text-foreground">Add Your Response</h3>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Textarea
                placeholder="Write your response to help solve this doubt..."
                value={newResponse}
                onChange={(e) => setNewResponse(e.target.value)}
                className="min-h-[100px] bg-background border-border"
              />
              <div className="flex justify-between items-center">
                <p className="text-xs text-muted-foreground">
                  Help your fellow students by providing clear, helpful explanations.
                </p>
                <Button
                  onClick={handleSubmitResponse}
                  disabled={!newResponse.trim() || isSubmitting}
                  className="bg-primary hover:bg-primary-hover"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  {isSubmitting ? "Submitting..." : "Submit Response"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
    {imgSrc && (
      <ImagePreviewModal
        imageUrl={imgSrc}
        isOpen={isAttachmentPreviewOpen}
        onClose={() => setIsAttachmentPreviewOpen(false)}
        alt="Doubt attachment"
      />
    )}
    </>
  );
};

export default Responses;