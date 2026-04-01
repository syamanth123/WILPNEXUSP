import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/auth/AuthContext";
import MathMarkdown from "@/components/MathMarkdown";
import ChatMessage from "@/components/ai-chat/ChatMessage";
import TypingIndicator from "@/components/ai-chat/TypingIndicator";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
// animations used by child components
import {
  askGeneralTutor,
  searchKnowledgeBase,
  SearchKnowledgeBaseTutorFileMetadata,
  SearchKnowledgeBaseTutorReference,
  summarizeTutorDoubtDraft,
} from "@/services/aiTutorApi";
import type { ChatSource, TutorUiMessage } from "@/types/ai-chat";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  HelpCircle,
  Loader2,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import VideoPlayerModal, { type TranscriptSegment } from "@/components/shared/VideoPlayerModal";
import PDFViewerModal from "@/components/shared/PDFViewerModal";
import { toPublicFileUrl } from "@/lib/fileUrl";

interface AIChatProps {
  onNavigate?: (page: string) => void;
}

interface AIChatBoundaryState {
  hasError: boolean;
}

class AIChatBoundary extends React.Component<
  { children: React.ReactNode },
  AIChatBoundaryState
> {
  state: AIChatBoundaryState = { hasError: false };
  static getDerivedStateFromError(): AIChatBoundaryState {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.error("AI Tutor render error", error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center px-4">
          <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
              <AlertCircle className="h-6 w-6 text-destructive" />
            </div>
            <h2 className="text-base font-semibold text-foreground">AI Tutor ran into an issue</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Please refresh this page. Your previous question is still safe.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type TutorViewMessage = TutorUiMessage & { isLoading?: boolean };

const GENERAL_TIMEOUT_MS = 7000;
const KB_TIMEOUT_MS = 12000;
const FALLBACK_TEXT = "I could not generate a response right now. Please try again.";

const nowIso = () => new Date().toISOString();
const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const sourceToCard = (
  source: SearchKnowledgeBaseTutorReference,
  fileMetadata: SearchKnowledgeBaseTutorFileMetadata[],
): ChatSource => {
  const fromMetadata = fileMetadata.find((item) => item.fileName === source.fileName);
  return {
    fileName: source.fileName,
    snippet: source.snippet,
    summary: source.summary,
    page: source.page,
    section: source.section,
    workspace: fromMetadata?.workspace,
    kbId: fromMetadata?.kbId,
    fileType: fromMetadata?.fileType,
    sourceLabel: source.sourceLabel,
    confidenceLabel: source.confidenceLabel,
  };
};

const extractQuestionForMessage = (
  message: TutorViewMessage,
  allMessages: TutorViewMessage[],
) => {
  if (message.originQuestion?.trim()) return message.originQuestion.trim();
  const index = allMessages.findIndex((row) => row.id === message.id);
  if (index <= 0) return "";
  for (let i = index - 1; i >= 0; i--) {
    const prev = allMessages[i];
    if (prev.sender === "user" && prev.content.trim()) return prev.content.trim();
  }
  return "";
};

// ── Mode types ──────────────────────────────────────────────────────────────────

type ChatMode = "learn" | "practice" | "seek";

const MODES: { id: ChatMode; label: string; icon: React.ElementType; description: string }[] = [
  { id: "learn", label: "Learn", icon: BookOpen, description: "Explain concepts step by step" },
  { id: "practice", label: "Practice", icon: ClipboardList, description: "Generate practice questions" },
  { id: "seek", label: "Seek", icon: HelpCircle, description: "Search knowledge base" },
];

// ── Welcome screen suggestion chips ────────────────────────────────────────────

const SUGGESTION_CHIPS: Record<ChatMode, { label: string; prompt: string }[]> = {
  learn: [
    { label: "Explain a concept", prompt: "Explain the concept of Fourier Transform in simple terms." },
    { label: "Step-by-step guide", prompt: "Walk me through the key ideas of this topic step by step." },
    { label: "Real-world example", prompt: "Give me a real-world example of how this concept is applied." },
    { label: "Simplify this", prompt: "Can you explain this in plain language I can understand easily?" },
  ],
  practice: [
    { label: "Practice question", prompt: "Give me one practice question from this chapter and explain the answer." },
    { label: "Exam prep tips", prompt: "What are the most important topics I should prepare for my exam?" },
    { label: "Quiz me", prompt: "Ask me 3 questions to test my understanding of this topic." },
    { label: "Common mistakes", prompt: "What are common mistakes students make on this topic in exams?" },
  ],
  seek: [
    { label: "Search course materials", prompt: "Search my course materials for information about digital filters." },
    { label: "Find a topic", prompt: "Find all references to Fourier Transform in the course handout." },
    { label: "Summarize unit", prompt: "Summarize Unit 2 in bullet points and include key formulas." },
    { label: "Resolve a doubt", prompt: "I am stuck on this concept. Explain it step by step in plain language." },
  ],
};

export default function AIChat(props: AIChatProps) {
  return (
    <AIChatBoundary>
      <AIChatContent onNavigate={props.onNavigate} />
    </AIChatBoundary>
  );
}

function AIChatContent({ onNavigate }: AIChatProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const firstName = useMemo(() => {
    const fullName = String((user as Record<string, unknown>)?.name ?? "Learner").trim();
    return fullName.split(" ")[0] || "Learner";
  }, [user]);

  const [messages, setMessages] = useState<TutorViewMessage[]>([]);
  const [input, setInput] = useState("");
  const [hasStartedChat, setHasStartedChat] = useState(false);
  const [isSendingGeneral, setIsSendingGeneral] = useState(false);
  const [activeMode, setActiveMode] = useState<ChatMode>("learn");
  const [activeKbMessageId, setActiveKbMessageId] = useState<string | null>(null);
  const [postingDoubtMessageId, setPostingDoubtMessageId] = useState<string | null>(null);

  // Video/PDF modal state
  const [videoModal, setVideoModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
    transcript: TranscriptSegment[];
    initialTimestamp: number;
  }>({ isOpen: false, url: "", title: "", transcript: [], initialTimestamp: 0 });

  const [pdfModal, setPdfModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
    initialPage: number;
  }>({ isOpen: false, url: "", title: "", initialPage: 1 });

  const handleOpenVideo = useCallback((source: ChatSource) => {
    const fileUrl = toPublicFileUrl(source.kbId ? `/uploads/knowledge-base/${source.fileName}` : source.fileName) || "";
    setVideoModal({
      isOpen: true,
      url: fileUrl,
      title: source.fileName || "Video",
      transcript: [],
      initialTimestamp: typeof source.page === "number" ? source.page : 0,
    });
  }, []);

  const handleOpenPdf = useCallback((source: ChatSource) => {
    const fileUrl = toPublicFileUrl(source.kbId ? `/uploads/knowledge-base/${source.fileName}` : source.fileName) || "";
    setPdfModal({
      isOpen: true,
      url: fileUrl,
      title: source.fileName || "Document",
      initialPage: typeof source.page === "number" ? source.page : 1,
    });
  }, []);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const sendLockRef = useRef(false);
  const kbLockRef = useRef(false);
  const mountedRef = useRef(true);
  const activeAbortRef = useRef<AbortController | null>(null);

  const isSearchingKb = activeKbMessageId !== null;
  const isBusy = isSendingGeneral || isSearchingKb;

  const cancelActiveRequest = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
  }, []);

  const resetConversation = useCallback(() => {
    cancelActiveRequest();
    sendLockRef.current = false;
    kbLockRef.current = false;
    setMessages([]);
    setInput("");
    setHasStartedChat(false);
    setIsSendingGeneral(false);
    setActiveKbMessageId(null);
    setPostingDoubtMessageId(null);
  }, [cancelActiveRequest]);

  useEffect(() => {
    mountedRef.current = true;
    resetConversation();
    return () => {
      mountedRef.current = false;
      cancelActiveRequest();
    };
  }, [cancelActiveRequest, resetConversation]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !shouldAutoScrollRef.current) return;
    requestAnimationFrame(() => {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    });
  }, [messages, isSendingGeneral, isSearchingKb]);

  const handleMessagesScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldAutoScrollRef.current = distance < 120;
  }, []);

  const updateMessage = useCallback(
    (id: string, updater: (row: TutorViewMessage) => TutorViewMessage) => {
      setMessages((prev) => prev.map((row) => (row.id === id ? updater(row) : row)));
    },
    [],
  );

  const sendGeneralQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = String(rawQuestion || "").trim();
      if (!question || sendLockRef.current || kbLockRef.current) return;

      sendLockRef.current = true;
      setIsSendingGeneral(true);
      setHasStartedChat(true);
      setInput("");

      cancelActiveRequest();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      const userMessageId = makeId("user");
      const assistantMessageId = makeId("assistant-general");
      const createdAt = nowIso();

      setMessages((prev) => [
        ...prev,
        { id: userMessageId, sender: "user", messageType: "user", content: question, createdAt },
        {
          id: assistantMessageId,
          sender: "assistant",
          messageType: "assistant_general",
          content: "",
          createdAt: nowIso(),
          isLoading: true,
          originQuestion: question,
        },
      ]);

      try {
        const response = await askGeneralTutor(question, {
          signal: controller.signal,
          timeoutMs: GENERAL_TIMEOUT_MS,
        });
        updateMessage(assistantMessageId, (row) => ({
          ...row,
          content: response.answer?.trim() || FALLBACK_TEXT,
          answerMode: "general",
          provider: "internal",
          isError: false,
          isLoading: false,
        }));
      } catch (error: unknown) {
        const errName = String((error as { name?: string })?.name ?? "");
        const errMsg = String((error as { message?: string })?.message ?? "");
        const isAbort =
          errName.toLowerCase() === "aborterror" ||
          /aborted|cancelled|canceled/i.test(errMsg);
        if (!isAbort) {
          updateMessage(assistantMessageId, (row) => ({
            ...row,
            content: FALLBACK_TEXT,
            isError: true,
            isLoading: false,
            answerMode: "general",
            provider: "fallback",
          }));
          toast({ variant: "destructive", title: "Could not fetch answer", description: "Please try again." });
        }
      } finally {
        sendLockRef.current = false;
        setIsSendingGeneral(false);
        if (activeAbortRef.current === controller) activeAbortRef.current = null;
      }
    },
    [cancelActiveRequest, toast, updateMessage],
  );

  const searchKnowledgeBaseForMessage = useCallback(
    async (message: TutorViewMessage, options: { autoExpand?: boolean; silent?: boolean } = {}) => {
      if (kbLockRef.current || sendLockRef.current) return;

      const question = extractQuestionForMessage(message, messages);
      if (!question) {
        if (!options.silent) {
          toast({ variant: "destructive", title: "Question not found", description: "Please send the question again first." });
        }
        return;
      }

      kbLockRef.current = true;
      const kbMessageId = makeId("assistant-kb");
      setActiveKbMessageId(kbMessageId);

      setMessages((prev) => [
        ...prev,
        {
          id: kbMessageId,
          sender: "assistant",
          messageType: "assistant_kb",
          content: "",
          createdAt: nowIso(),
          isLoading: true,
          originQuestion: question,
        },
      ]);

      cancelActiveRequest();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      try {
        const kbResponse = await searchKnowledgeBase(
          question,
          {},
          { signal: controller.signal, timeoutMs: KB_TIMEOUT_MS },
        );

        let fallbackGeneral = "";
        if (kbResponse.status !== "success") {
          try {
            const fallback = await askGeneralTutor(question, { signal: controller.signal, timeoutMs: 5500 });
            fallbackGeneral = fallback.answer?.trim() || "";
          } catch { /* ignore */ }
        }

        const kbText = kbResponse.answer?.trim() || "";
        const finalText =
          kbResponse.status === "success"
            ? kbText || "I found supporting information in the knowledge base."
            : [
                kbText || "No reliable evidence was found in the current knowledge base.",
                fallbackGeneral,
              ]
                .filter(Boolean)
                .join("\n\n");

        updateMessage(kbMessageId, (row) => ({
          ...row,
          content: finalText || FALLBACK_TEXT,
          isLoading: false,
          isError: kbResponse.status === "unavailable",
          noMatch: kbResponse.status === "no_match",
          provider: kbResponse.provider,
          answerMode: kbResponse.status === "success" ? "grounded" : "hybrid",
          references: kbResponse.references.map((ref) => ref.fileName),
          referenceDetails: kbResponse.references.map((ref) => sourceToCard(ref, kbResponse.fileMetadata)),
          fileMetadata: kbResponse.fileMetadata,
          sourceLabel: kbResponse.sourceLabel,
          confidenceLabel: kbResponse.confidenceLabel,
          fallbackUsed: kbResponse.fallbackUsed,
        }));
      } catch (error: unknown) {
        const errName = String((error as { name?: string })?.name ?? "");
        const errMsg = String((error as { message?: string })?.message ?? "");
        const isAbort =
          errName.toLowerCase() === "aborterror" ||
          /aborted|cancelled|canceled/i.test(errMsg);
        if (!isAbort) {
          updateMessage(kbMessageId, (row) => ({
            ...row,
            content: "Knowledge base search failed. You can try again in a few seconds.",
            isLoading: false,
            isError: true,
            provider: "fallback",
          }));
          if (!options.silent) {
            toast({ variant: "destructive", title: "Knowledge base search failed", description: "Please retry." });
          }
        }
      } finally {
        kbLockRef.current = false;
        setActiveKbMessageId(null);
        if (activeAbortRef.current === controller) activeAbortRef.current = null;
      }
    },
    [cancelActiveRequest, messages, toast, updateMessage],
  );

  const toggleOrLoadSources = useCallback(
    async (message: TutorViewMessage) => {
      if ((message.referenceDetails?.length ?? 0) > 0) return;
      const question = extractQuestionForMessage(message, messages);
      if (!question) {
        toast({ variant: "destructive", title: "Sources unavailable", description: "Please run Search Knowledge Base first." });
        return;
      }
      const existingKb = [...messages]
        .reverse()
        .find(
          (row) =>
            row.messageType === "assistant_kb" &&
            row.originQuestion === question &&
            (row.referenceDetails?.length ?? 0) > 0,
        );
      if (existingKb) return;
      await searchKnowledgeBaseForMessage(message, { autoExpand: true, silent: true });
    },
    [messages, searchKnowledgeBaseForMessage, toast],
  );

  const postMessageAsDoubt = useCallback(
    async (message: TutorViewMessage) => {
      if (postingDoubtMessageId) return;
      const question = extractQuestionForMessage(message, messages);
      const answer = message.content.trim();
      if (!question || !answer) {
        toast({ variant: "destructive", title: "Unable to create draft", description: "Question or answer is missing." });
        return;
      }

      setPostingDoubtMessageId(message.id);
      try {
        const refTexts = (message.referenceDetails || [])
          .slice(0, 4)
          .map((ref) => {
            const details = [ref.fileName, ref.section, ref.page ? `p.${ref.page}` : ""]
              .filter(Boolean)
              .join(" - ");
            return [details, ref.summary || ref.snippet || ""].filter(Boolean).join(": ");
          })
          .filter(Boolean);

        const aiSummary = await summarizeTutorDoubtDraft({
          title: question,
          description: answer,
          category: "ai-tutor",
          responses: refTexts,
        });

        const draftBody = [
          `Question: ${question}`,
          "",
          "AI Tutor Answer:",
          answer,
          aiSummary ? `\nAI Summary:\n${aiSummary}` : "",
        ]
          .join("\n")
          .trim();

        try {
          localStorage.setItem(
            "nexus_doubt_draft",
            JSON.stringify({ title: question.slice(0, 140), description: draftBody, source: "ai-tutor", createdAt: nowIso() }),
          );
        } catch { /* ignore */ }

        onNavigate?.("home");
        toast({ title: "Draft prepared", description: "Moved to Doubts with your AI context attached." });
      } catch {
        toast({ variant: "destructive", title: "Failed to prepare draft", description: "Please retry Post as Doubt." });
      } finally {
        if (mountedRef.current) setPostingDoubtMessageId(null);
      }
    },
    [messages, onNavigate, postingDoubtMessageId, toast],
  );

  const handleSendWithMode = useCallback(
    (rawQuestion: string, mode: ChatMode = activeMode) => {
      const question = rawQuestion.trim();
      if (!question) return;
      if (mode === "seek") {
        // Route to KB search — send general first then auto-search
        void sendGeneralQuestion(question);
      } else if (mode === "practice") {
        const practicePrompt = /^(give me|quiz|ask me|what are)/i.test(question)
          ? question
          : `Practice question: ${question}`;
        void sendGeneralQuestion(practicePrompt);
      } else {
        void sendGeneralQuestion(question);
      }
    },
    [activeMode, sendGeneralQuestion],
  );

  const canSend = input.trim().length > 0 && !isBusy;

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="ai-chat-shell-container ai-chat-dark-theme">
      {/* ── Welcome screen ─────────────────────────────────────────── */}
      {!hasStartedChat && (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl mx-auto text-center"
          >
            {/* Greeting */}
            <div className="mb-8">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 mb-4 shadow-lg shadow-blue-200/50 animate-float-3d">
                <Sparkles className="h-7 w-7 text-white" />
              </div>
              <h1 className="text-3xl font-semibold tracking-tight">
                Hello, <span className="text-gradient-blue">{firstName}</span>
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Where should we start today?
              </p>
            </div>

            {/* Input */}
            <div className="rounded-2xl border border-blue-100 bg-white shadow-lg shadow-blue-100/30 p-3 mb-4 card-3d">
              <Textarea
                ref={textareaRef}
                value={input}
                placeholder="Ask anything..."
                onChange={(e) => setInput(e.target.value)}
                className="min-h-[52px] max-h-[140px] resize-none border-0 bg-transparent px-1 py-1 text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/50"
                disabled={isBusy}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (canSend) handleSendWithMode(input);
                  }
                }}
              />
              <div className="flex items-center justify-between pt-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
                  title="Attach file (coming soon)"
                  onClick={() => toast({ title: "File attachment", description: "Upload files via the Knowledge Base section." })}
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  disabled={!canSend}
                  onClick={() => { if (canSend) handleSendWithMode(input); }}
                  className="h-8 w-8 rounded-lg"
                >
                  {isSendingGeneral ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            {/* Mode selector */}
            <div className="flex items-center justify-center gap-2 mb-5">
              {MODES.map((mode) => {
                const Icon = mode.icon;
                const isActive = activeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setActiveMode(mode.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border transition-all",
                      isActive
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "border-border/70 bg-card text-muted-foreground hover:border-primary/30 hover:bg-primary/5 hover:text-foreground",
                    )}
                    title={mode.description}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {/* Suggestion chips */}
            <motion.div
              key={activeMode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="flex flex-wrap justify-center gap-2"
            >
              {SUGGESTION_CHIPS[activeMode].map((chip) => (
                <button
                  key={chip.prompt}
                  type="button"
                  className="rounded-full border border-border/70 bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary/30 hover:bg-primary/5 hover:text-foreground transition-all"
                  onClick={() => handleSendWithMode(chip.prompt)}
                >
                  {chip.label}
                </button>
              ))}
            </motion.div>
          </motion.div>
        </div>
      )}

      {/* ── Chat thread ────────────────────────────────────────────── */}
      {hasStartedChat && (
        <div
          ref={scrollContainerRef}
          onScroll={handleMessagesScroll}
          className="flex-1 overflow-y-auto px-3 pb-4 pt-4 sm:px-6 scrollbar-thin"
        >
          <div className="mx-auto w-full max-w-3xl space-y-4">
            {messages.map((message) => {
              const isUser = message.sender === "user";
              const showActions =
                message.messageType === "assistant_general" && !message.isLoading;

              if (isUser) {
                return (
                  <div key={message.id} className="flex justify-end ai-message-enter">
                    <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-[14px] text-primary-foreground shadow-sm">
                      <p className="leading-relaxed whitespace-pre-wrap">{message.content}</p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={message.id} className="flex justify-start ai-message-enter">
                  <div className="w-full max-w-full">
                    {/* Source badge */}
                    {message.messageType !== "user" && !message.isLoading && (
                      <div className="flex items-center gap-1.5 mb-1.5">
                        {message.messageType === "assistant_kb" ? (
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-5 text-[10px] font-medium px-2",
                              message.noMatch
                                ? "border-amber-200 bg-amber-50 text-amber-700"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700",
                            )}
                          >
                            {message.noMatch ? "KB: No match" : "Knowledge Base"}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="h-5 text-[10px] font-medium px-2 border-sky-200 bg-sky-50 text-sky-700">
                            General AI
                          </Badge>
                        )}
                        {message.fallbackUsed && (
                          <Badge variant="outline" className="h-5 text-[10px] px-2 text-muted-foreground">
                            Fallback
                          </Badge>
                        )}
                      </div>
                    )}

                    <ChatMessage
                      id={message.id}
                      text={message.content || FALLBACK_TEXT}
                      sender={isUser ? "user" : "ai"}
                      timestamp={new Date(message.createdAt)}
                      sources={message.referenceDetails}
                      sourceLabel={message.sourceLabel}
                      confidenceLabel={message.confidenceLabel}
                      fallbackUsed={message.fallbackUsed}
                      isError={message.isError}
                      isLoading={message.isLoading}
                      isSearchingKnowledgeBase={activeKbMessageId === message.id}
                      isPostingDoubt={postingDoubtMessageId === message.id}
                      showActions={showActions}
                      onSearchKnowledgeBase={
                        showActions ? () => searchKnowledgeBaseForMessage(message) : undefined
                      }
                      onViewReferences={
                        showActions ? () => void toggleOrLoadSources(message) : undefined
                      }
                      onPostAsDoubt={
                        showActions ? () => void postMessageAsDoubt(message) : undefined
                      }
                      onRetry={
                        message.messageType === "assistant_general"
                          ? () =>
                              void sendGeneralQuestion(
                                extractQuestionForMessage(message, messages),
                              )
                          : undefined
                      }
                      userName={firstName}
                      onOpenVideo={handleOpenVideo}
                      onOpenPdf={handleOpenPdf}
                    />
                  </div>
                </div>
              );
            })}

            {isBusy && (
              <div className="flex justify-start">
                <TypingIndicator />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Input bar (chat mode) ───────────────────────────────────── */}
      {hasStartedChat && (
        <div className="flex-shrink-0 border-t border-border/50 bg-background/95 backdrop-blur-sm px-4 py-3 sm:px-6">
          <div className="mx-auto w-full max-w-3xl">
            <div className="flex items-center rounded-xl border border-border bg-card shadow-sm">
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0 rounded-l-xl text-muted-foreground hover:text-foreground"
                onClick={resetConversation}
                disabled={isBusy}
                title="New chat"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
              <input
                value={input}
                placeholder="Ask a follow-up..."
                onChange={(e) => setInput(e.target.value)}
                className="flex-1 bg-transparent px-2 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none"
                disabled={isBusy}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (canSend) handleSendWithMode(input);
                  }
                }}
              />
              <Button
                size="icon"
                disabled={!canSend}
                onClick={() => { if (canSend) handleSendWithMode(input); }}
                className="h-8 w-8 rounded-lg mr-1.5 shrink-0"
              >
                {isSendingGeneral ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Video Player Modal */}
      <VideoPlayerModal
        isOpen={videoModal.isOpen}
        onClose={() => setVideoModal((prev) => ({ ...prev, isOpen: false }))}
        videoUrl={videoModal.url}
        videoTitle={videoModal.title}
        transcript={videoModal.transcript}
        initialTimestamp={videoModal.initialTimestamp}
      />

      {/* PDF Viewer Modal */}
      <PDFViewerModal
        isOpen={pdfModal.isOpen}
        onClose={() => setPdfModal((prev) => ({ ...prev, isOpen: false }))}
        pdfUrl={pdfModal.url}
        pdfTitle={pdfModal.title}
        initialPage={pdfModal.initialPage}
      />
    </div>
  );
}
