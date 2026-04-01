// src/pages/FacultyResponseView.tsx
import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Send,
  ShieldCheck,
  ThumbsUp,
  Pin,
  Users,
  Edit3,
  Loader2,
} from "lucide-react";

import { Doubt } from "@/data/mockData";
import { useToast } from "@/hooks/use-toast";
import { useDoubts } from "@/hooks/useDoubts";
import { useResponses, toMockResponseFormat } from "@/hooks/useResponses";
import { useFacultyActivities } from "@/hooks/useFacultyActivities";
import { useNotifications } from "@/hooks/useNotifications";
import GenerativeAISummary from "@/components/GenerativeAISummary";
import MathMarkdown from "@/components/MathMarkdown";
import { useAuth } from "@/auth/AuthContext";
import { cn } from "@/lib/utils";
import { toPublicFileUrl } from "@/lib/fileUrl";

interface FacultyResponseViewProps {
  doubt: Doubt;
  onBack: () => void;
}

function relativeFromIso(iso?: string | null) {
  if (!iso) return "";
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - then.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);

  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min${mins > 1 ? "s" : ""} ago`;
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? "s" : ""} ago`;
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

function normStatus(s: string) {
  const v = String(s || "").toLowerCase().trim();
  if (v === "open" || v === "pending") return "unanswered";
  if (v === "closed") return "resolved";
  return v;
}

function getLocalEmail(): string {
  try {
    const raw = localStorage.getItem("wilp_user");
    if (!raw) return "";
    const u = JSON.parse(raw);
    return String(u?.email || u?.id || "").toLowerCase();
  } catch {
    return "";
  }
}

const FacultyResponseView = ({ doubt, onBack }: FacultyResponseViewProps) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const studentUserId = String((doubt as any)?.authorEmail || '').trim().toLowerCase();

  const { updateDoubt, refetch } = useDoubts();

  const {
    responses,
    loading: responsesLoading,
    addResponse,
    updateResponse,
    toggleHelpful,
    verifyResponse,
    resolveResponse,
  } = useResponses(doubt.id);

  const { addActivity } = useFacultyActivities();
  const { addNotification } = useNotifications("student", studentUserId || undefined, { autoFetch: false });

  const mockFormatResponses = useMemo(
    () => (responses || []).map(toMockResponseFormat),
    [responses],
  );

  const facultyResponses = useMemo(
    () => mockFormatResponses.filter((r: any) => r.responderType === "teacher"),
    [mockFormatResponses],
  );

  const studentResponses = useMemo(
    () => mockFormatResponses.filter((r: any) => r.responderType !== "teacher"),
    [mockFormatResponses],
  );

  const [newResponse, setNewResponse] = useState("");
  const [editingResponseId, setEditingResponseId] = useState<string | null>(null);

  const [isResolved, setIsResolved] = useState(normStatus(doubt.status) === "resolved");

  const myEmail = useMemo(() => {
    const a = String((user as any)?.email || (user as any)?.id || "").toLowerCase().trim();
    return a || getLocalEmail();
  }, [(user as any)?.email, (user as any)?.id]);

  // ✅ Helpful toggle stored per user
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
    const response = (responses || []).find((r: any) => r.id === responseId);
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
      await refetch();
    } catch (e: any) {
      persistHelpfulVotes(new Set(helpfulVotes));
      toast({
        title: "Failed",
        description: e?.message || "Could not update helpful count",
        variant: "destructive",
      });
    }
  };

  const dbCollab = useMemo(() => {
    const anyDoubt: any = doubt;

    const content =
      anyDoubt?.collaborative_answer_content ??
      anyDoubt?.collaborativeAnswer?.content ??
      null;

    if (!content) return null;

    const updatedBy =
      anyDoubt?.collaborative_answer_updated_by ??
      anyDoubt?.collaborativeAnswer?.lastUpdatedBy ??
      "Faculty";

    const updatedAtIso =
      anyDoubt?.collaborative_answer_updated_at ??
      anyDoubt?.collaborativeAnswer?.lastUpdatedAt ??
      null;

    return {
      content: String(content),
      lastUpdatedBy: String(updatedBy || "Faculty"),
      lastUpdatedAt: updatedAtIso ? relativeFromIso(String(updatedAtIso)) : "Just now",
      _iso: updatedAtIso ? String(updatedAtIso) : null,
    };
  }, [doubt]);

  const [collaborativeAnswer, setCollaborativeAnswer] = useState<any>(dbCollab);
  const [isEditingCollab, setIsEditingCollab] = useState(false);
  const [collabEditText, setCollabEditText] = useState(dbCollab?.content || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingAiSummary, setIsSavingAiSummary] = useState(false);

  useEffect(() => {
    setIsResolved(normStatus(doubt.status) === "resolved");
  }, [doubt.status]);

  useEffect(() => {
    setCollaborativeAnswer(dbCollab);
    if (!isEditingCollab) setCollabEditText(dbCollab?.content || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbCollab?.content, dbCollab?._iso, dbCollab?.lastUpdatedBy]);

  const studentRole = "student";

  const notifyStudent = async (payload: {
    title: string;
    message: string;
    type: string;
    related_doubt_id: string;
  }) => {
    if (!studentUserId) return;
    await addNotification({
      ...payload,
      user_id: studentUserId,
      user_role: studentRole,
    });
  };

  const handleVerify = async (responseId: string) => {
    try {
      await verifyResponse(responseId);
      await addActivity("verified", doubt.title, doubt.id);

      toast({
        title: "Answer Verified",
        description: "This response has been marked as faculty-verified.",
      });

      await refetch();
    } catch (e: any) {
      toast({
        title: "Error",
        description: e?.message || "Failed to verify response. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleSubmitResponse = async () => {
    const content = newResponse.trim();
    if (!content) return;

    setIsSubmitting(true);

    try {
      if (editingResponseId) {
        await updateResponse(editingResponseId, { content });
        setNewResponse("");
        setEditingResponseId(null);

        toast({ title: "Response Updated", description: "Your answer has been updated." });
        await refetch();
        return;
      }

      await addResponse({ content });

      if (normStatus(doubt.status) !== "answered" && normStatus(doubt.status) !== "resolved") {
        await updateDoubt(doubt.id, { status: "answered" });
      }

      await addActivity("answered", doubt.title, doubt.id);

      await notifyStudent({
        title: "New Faculty Response",
        message: `Faculty responded to your doubt: "${doubt.title}"`,
        type: "response",
        related_doubt_id: doubt.id,
      });

      setNewResponse("");

      toast({ title: "Response Submitted", description: "Your answer has been posted." });
      await refetch();
    } catch (error: any) {
      console.error("Error submitting response:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to submit response. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ✅ Toggle resolved/unresolved
  const handleMarkResolved = async () => {
    try {
      const hasAnyResponse = (responses?.length || 0) > 0;
      const currentlyResolved = isResolved;

      if (!currentlyResolved) {
        const raw = responses || [];

        const mine = raw
          .filter((r: any) => {
            const who = String(r?.author_email || r?.responder_email || r?.author_id || "").toLowerCase();
            return myEmail && who === myEmail;
          })
          .sort(
            (a: any, b: any) =>
              new Date(b.created_at || b.timestamp || 0).getTime() -
              new Date(a.created_at || a.timestamp || 0).getTime(),
          )[0];

        const latestFaculty = raw
          .filter(
            (r: any) =>
              String(r?.author_role || "").toLowerCase() === "faculty" ||
              String(r?.responder_type || "").toLowerCase() === "teacher",
          )
          .sort(
            (a: any, b: any) =>
              new Date(b.created_at || b.timestamp || 0).getTime() -
              new Date(a.created_at || a.timestamp || 0).getTime(),
          )[0];

        const target = mine?.id || latestFaculty?.id;
        if (target) await resolveResponse(target);

        await updateDoubt(doubt.id, { status: "resolved" });
        setIsResolved(true);

        await addActivity("resolved", doubt.title, doubt.id);

        await notifyStudent({
          title: "Doubt Resolved",
          message: `Your doubt "${doubt.title}" has been marked as resolved.`,
          type: "resolved",
          related_doubt_id: doubt.id,
        });

        toast({ title: "Doubt Resolved", description: "This doubt has been marked as resolved." });
        await refetch();
        return;
      }

      const nextStatus = hasAnyResponse ? "answered" : "unanswered";
      await updateDoubt(doubt.id, { status: nextStatus });
      setIsResolved(false);

      await addActivity("unresolved", doubt.title, doubt.id);

      await notifyStudent({
        title: "Resolved Removed",
        message: `Your doubt "${doubt.title}" was unmarked as resolved.`,
        type: "info",
        related_doubt_id: doubt.id,
      });

      toast({ title: "Resolved Removed", description: "This doubt is no longer marked as resolved." });
      await refetch();
    } catch (e: any) {
      toast({
        title: "Error",
        description: e?.message || "Failed to mark as resolved. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleRequestMoreInfo = async () => {
    try {
      await updateDoubt(doubt.id, { status: "unanswered" });
      setIsResolved(false);

      await notifyStudent({
        title: "More Information Requested",
        message: `Faculty needs more information on your doubt: "${doubt.title}"`,
        type: "info_request",
        related_doubt_id: doubt.id,
      });

      await addActivity("requested_info", doubt.title, doubt.id);

      toast({
        title: "Info Requested",
        description: "A notification has been sent to the student for clarification.",
      });

      await refetch();
    } catch (e: any) {
      toast({
        title: "Error",
        description: e?.message || "Failed to send request. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handlePinAnswer = async (_responseId: string) => {
    toast({ title: "Answer Pinned", description: "This response has been pinned as the best answer." });
  };

  const handleSaveCollabAnswer = async () => {
    const content = collabEditText.trim();
    if (!content) return;

    const by = (user as any)?.name || (user as any)?.email || "Faculty";
    const nowIso = new Date().toISOString();

    try {
      await updateDoubt(doubt.id, {
        collaborative_answer_content: content,
        collaborative_answer_updated_by: by,
        collaborative_answer_updated_at: nowIso,
      });

      setCollaborativeAnswer({
        content,
        lastUpdatedBy: by,
        lastUpdatedAt: "Just now",
        _iso: nowIso,
      });

      setIsEditingCollab(false);

      toast({ title: "Collaborative Answer Updated", description: "Your contribution has been saved." });
      await refetch();
    } catch (e: any) {
      toast({
        title: "Error",
        description: e?.message || "Failed to save answer. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleAiGeneratedSummary = async (aiSummary: string) => {
    const content = String(aiSummary || "").trim();
    if (!content) return;

    if (isSavingAiSummary) return;
    setIsSavingAiSummary(true);

    const by = (user as any)?.name || (user as any)?.email || "AI Copilot";
    const nowIso = new Date().toISOString();

    try {
      await updateDoubt(doubt.id, {
        collaborative_answer_content: content,
        collaborative_answer_updated_by: by,
        collaborative_answer_updated_at: nowIso,
      });

      setCollaborativeAnswer({
        content,
        lastUpdatedBy: by,
        lastUpdatedAt: "Just now",
        _iso: nowIso,
      });

      setCollabEditText(content);
      setIsEditingCollab(false);

      toast({
        title: "Saved as Collaborative Answer",
        description: "AI summary saved into database successfully.",
      });

      await refetch();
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

  // Resolve avatar URL using toPublicFileUrl for consistency
  const studentAvatarUrl = (() => {
    if (doubt.isAnonymous || !doubt.studentAvatar) return null;
    const a = doubt.studentAvatar;
    if (a.startsWith("/") || a.startsWith("http") || a.includes("uploads/")) {
      return toPublicFileUrl(a) || null;
    }
    return null;
  })();

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Header - Polished with animated background */}
      <div className="relative overflow-hidden border-b border-border/40 bg-gradient-to-br from-blue-50/90 via-indigo-50/40 to-background">
        {/* Animated background elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-16 -right-16 w-[300px] h-[300px] bg-gradient-to-br from-blue-200/20 via-indigo-100/10 to-transparent rounded-full blur-3xl animate-float" />
          <div className="absolute -bottom-20 -left-20 w-[250px] h-[250px] bg-gradient-to-tr from-blue-100/30 via-cyan-50/10 to-transparent rounded-full blur-3xl" style={{ animation: "float 8s ease-in-out infinite reverse" }} />
          <div className="absolute inset-0 opacity-[0.015]" style={{
            backgroundImage: 'radial-gradient(circle, #3b82f6 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }} />
        </div>

        <div className="relative p-6">
          <Button variant="ghost" onClick={onBack} className="mb-4 gap-2 hover:bg-card/60 hover:-translate-x-0.5 transition-all duration-300">
            <ArrowLeft className="w-4 h-4" />
            Back to Queue
          </Button>

          <div className="flex items-start justify-between animate-fade-in-up">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <Badge variant="outline" className="bg-blue-50/80 text-blue-700 border-blue-200/60 rounded-md px-2.5 py-0.5">
                  {doubt.subject}
                </Badge>
                <Badge variant="outline" className="rounded-md px-2.5 py-0.5 border-border/60">{doubt.category}</Badge>
                {isResolved && (
                  <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 rounded-md px-2.5 py-0.5">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Resolved
                  </Badge>
                )}
              </div>
              <h2 className="text-xl font-bold text-foreground mb-2 leading-snug break-words">{doubt.title}</h2>
              <p className="text-foreground/80 leading-relaxed text-sm break-words overflow-hidden">{doubt.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 mt-5 text-sm text-muted-foreground animate-fade-in-up" style={{ animationDelay: "100ms" }}>
            <div className="flex items-center gap-2.5 bg-card/60 backdrop-blur-sm rounded-xl px-3 py-2 border border-border/40 shadow-sm">
              <Avatar className="w-7 h-7 ring-2 ring-white shadow-sm">
                {studentAvatarUrl && (
                  <AvatarImage src={studentAvatarUrl} alt={doubt.studentName} className="object-cover" />
                )}
                <AvatarFallback
                  className={cn(
                    "text-xs font-semibold",
                    doubt.isAnonymous
                      ? "bg-zinc-100 text-zinc-500"
                      : "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600",
                  )}
                >
                  {doubt.isAnonymous ? "WP" : (doubt.studentName?.[0]?.toUpperCase() || "S")}
                </AvatarFallback>
              </Avatar>
              <span className="font-medium text-foreground truncate">{doubt.isAnonymous ? "Working Professional" : doubt.studentName}</span>
              {!doubt.isAnonymous && doubt.studentJobTitle && <span className="text-muted-foreground/70 truncate max-w-[150px]">• {doubt.studentJobTitle}</span>}
              {!doubt.isAnonymous && doubt.semester && <span className="text-muted-foreground/70">• {doubt.semester}</span>}
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground/70">
              <Clock className="w-3.5 h-3.5" />
              <span className="text-xs">{doubt.timestamp}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* FACULTY RESPONSES */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm font-semibold text-foreground">
              Responses ({mockFormatResponses.length})
            </span>
          </div>

          <div className="text-xs font-semibold tracking-wide text-primary mb-2">FACULTY RESPONSES</div>
          <div className="border-t border-border mb-3" />

          {responsesLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : facultyResponses.length === 0 ? (
            <div className="text-sm text-muted-foreground">No faculty responses yet.</div>
          ) : (
            <div className="space-y-4">
              {facultyResponses.map((response: any) => {
                const voted = helpfulVotes.has(response.id);

                return (
                  <Card key={response.id} className={response.isFacultyVerified ? "border-l-4 border-l-success" : ""}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarFallback className="bg-primary text-primary-foreground">
                              {response.responderAvatar}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">{response.responderName}</span>
                              <Badge variant="outline" className="text-xs bg-primary/10 text-primary">
                                Faculty
                              </Badge>
                              {response.isFacultyVerified && (
                                <Badge className="bg-success text-success-foreground text-xs">
                                  <ShieldCheck className="w-3 h-3 mr-1" />
                                  Verified
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {response.responderJobTitle} • {response.timestamp}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant={editingResponseId === response.id ? "default" : "outline"}
                            onClick={() => {
                              if (editingResponseId === response.id) {
                                setNewResponse("");
                                setEditingResponseId(null);
                              } else {
                                setNewResponse(response.content);
                                setEditingResponseId(response.id);
                              }
                            }}
                            className={
                              editingResponseId === response.id
                                ? "bg-primary text-primary-foreground"
                                : "text-primary border-primary hover:bg-primary hover:text-primary-foreground"
                            }
                          >
                            <Edit3 className="w-4 h-4 mr-1" />
                            {editingResponseId === response.id ? "Cancel Edit" : "Edit Answer"}
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handlePinAnswer(response.id)}
                            className="text-primary border-primary hover:bg-primary hover:text-primary-foreground"
                          >
                            <Pin className="w-4 h-4 mr-1" />
                            Pin
                          </Button>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent>
                      <MathMarkdown>{response.content}</MathMarkdown>

                      <div className="flex items-center gap-4 mt-4 pt-3 border-t border-border/50 text-sm text-muted-foreground">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleHelpful(response.id)}
                          className={cn("flex items-center gap-2 px-2", voted && "text-primary")}
                          title={voted ? "Click again to undo" : "Mark as helpful"}
                        >
                          <ThumbsUp className={cn("w-4 h-4", voted && "fill-current")} />
                          <span>{response.helpfulCount} found helpful</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* COMMUNITY ANSWER */}
        <div>
          <div className="text-xs font-semibold tracking-wide text-primary mb-2">COMMUNITY ANSWER</div>
          <div className="border-t border-border mb-3" />

          <Card className="bg-gradient-to-br from-primary/5 to-accent/10 border-primary/20">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Users className="w-5 h-5 text-primary" />
                  <h3 className="text-lg font-semibold text-foreground">Collaborative Community Answer</h3>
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
                    setCollabEditText(collaborativeAnswer?.content || "");
                    setIsEditingCollab(!isEditingCollab);
                  }}
                  className="flex items-center space-x-1"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>{isEditingCollab ? "Cancel" : "Edit Answer"}</span>
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              {isEditingCollab ? (
                <div className="space-y-3">
                  <Textarea
                    value={collabEditText}
                    onChange={(e) => setCollabEditText(e.target.value)}
                    placeholder="Contribute to the community answer..."
                    className="min-h-[120px] bg-background text-foreground"
                  />
                  <div className="flex justify-end">
                    <Button onClick={handleSaveCollabAnswer} size="sm">
                      Save Contribution
                    </Button>
                  </div>
                </div>
              ) : collaborativeAnswer ? (
                <div>
                  <MathMarkdown>{collaborativeAnswer.content}</MathMarkdown>
                  <p className="text-xs text-muted-foreground mt-3 mb-3">
                    Last updated by {collaborativeAnswer.lastUpdatedBy} • {collaborativeAnswer.lastUpdatedAt}
                  </p>

                  <GenerativeAISummary
                    title={doubt.title}
                    description={doubt.description}
                    subject={doubt.subject}
                    category={doubt.category}
                    doubtId={doubt.id}
                    responses={mockFormatResponses.map((r: any) => r.content)}
                    onGenerated={handleAiGeneratedSummary}
                  />

                  {isSavingAiSummary && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving AI summary as collaborative answer...
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <p className="text-muted-foreground italic mb-2">Be the first to summarize the solution...</p>

                  <GenerativeAISummary
                    title={doubt.title}
                    description={doubt.description}
                    subject={doubt.subject}
                    category={doubt.category}
                    doubtId={doubt.id}
                    responses={mockFormatResponses.map((r: any) => r.content)}
                    onGenerated={handleAiGeneratedSummary}
                  />

                  {isSavingAiSummary && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving AI summary as collaborative answer...
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* STUDENT RESPONSES */}
        <div>
          <div className="text-xs font-semibold tracking-wide text-primary mb-2">STUDENT RESPONSES</div>
          <div className="border-t border-border mb-3" />

          {responsesLoading ? null : studentResponses.length === 0 ? (
            <div className="text-sm text-muted-foreground">No student responses yet.</div>
          ) : (
            <div className="space-y-4">
              {studentResponses.map((response: any) => {
                const voted = helpfulVotes.has(response.id);

                return (
                  <Card key={response.id} className={response.isFacultyVerified ? "border-l-4 border-l-success" : ""}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarFallback className="bg-muted">{response.responderAvatar}</AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">{response.responderName}</span>
                              {response.isFacultyVerified && (
                                <Badge className="bg-success text-success-foreground text-xs">
                                  <ShieldCheck className="w-3 h-3 mr-1" />
                                  Verified
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {response.responderJobTitle} • {response.timestamp}
                            </p>
                          </div>
                        </div>

                        {!response.isFacultyVerified && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleVerify(response.id)}
                            className="text-success border-success hover:bg-success hover:text-success-foreground"
                          >
                            <ShieldCheck className="w-4 h-4 mr-1" />
                            Verify
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent>
                      <MathMarkdown>{response.content}</MathMarkdown>

                      <div className="flex items-center gap-4 mt-4 pt-3 border-t border-border/50 text-sm text-muted-foreground">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleHelpful(response.id)}
                          className={cn("flex items-center gap-2 px-2", voted && "text-primary")}
                          title={voted ? "Click again to undo" : "Mark as helpful"}
                        >
                          <ThumbsUp className={cn("w-4 h-4", voted && "fill-current")} />
                          <span>{response.helpfulCount} found helpful</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="p-4 border-t border-border/40 bg-card/80 backdrop-blur-sm">
        <Textarea
          placeholder={editingResponseId ? "Edit your answer..." : "Write your response..."}
          value={newResponse}
          onChange={(e) => setNewResponse(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (newResponse.trim() && !isSubmitting) {
                handleSubmitResponse();
              }
            }
          }}
          className="mb-3 min-h-[100px] bg-card border-border/60 rounded-xl focus:ring-2 focus:ring-blue-200/60 focus:border-blue-300 transition-all duration-300"
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button onClick={handleSubmitResponse} disabled={!newResponse.trim() || isSubmitting} className="gap-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 shadow-sm text-white transition-all duration-300">
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {editingResponseId ? "Save Changes" : "Submit Response"}
            </Button>

            {editingResponseId && (
              <Button
                variant="outline"
                onClick={() => {
                  setNewResponse("");
                  setEditingResponseId(null);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Floating actions */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-card/90 backdrop-blur-xl border border-border/60 rounded-2xl shadow-xl shadow-blue-100/40 px-6 py-3 flex items-center gap-3 z-40 animate-fade-in-up">
        <Button
          onClick={handleMarkResolved}
          className={cn(
            "gap-2 rounded-xl transition-all duration-300",
            isResolved
              ? "bg-card border border-emerald-200 text-emerald-600 hover:bg-emerald-50 shadow-sm"
              : "bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white shadow-sm"
          )}
        >
          <CheckCircle2 className="w-4 h-4" />
          {isResolved ? "Unmark Resolved" : "Mark Resolved"}
        </Button>

        <Button
          variant="outline"
          onClick={handleRequestMoreInfo}
          className="gap-2 rounded-xl border-amber-200 text-amber-600 hover:bg-amber-50 hover:border-amber-300 transition-all duration-300"
        >
          <AlertCircle className="w-4 h-4" />
          Request More Info
        </Button>
      </div>
    </div>
  );
};

export default FacultyResponseView;