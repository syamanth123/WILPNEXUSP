import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Bot, X, Send, Sparkles, Loader2, RefreshCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import MathMarkdown from "@/components/MathMarkdown";
import { getToken, api } from "@/lib/api";

interface AICopilotProps {
  role: "student" | "faculty" | "admin" | "ta";
  onNavigate?: (page: string) => void;
}

// ✅ Keep chat endpoint same (your backend already handles /api prefix via Nest global prefix)
const CHAT_URL = `/api/ai/chat`;

// ✅ IMPORTANT: use api() helper with "/doubts/context..." (NO /api here)
const DOUBTS_CONTEXT_PATH = `/doubts/context?limit=50`;
const DB_CONTEXT_PATH = `/ai/db-context`;

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface DoubtContext {
  id: string;
  title: string;
  subject: string;
  category: string;
  status: string;
  responseCount: number;
}

function getAuthToken() {
  return getToken() || "";
}

function normalizeUiStatus(raw: string) {
  const v = String(raw || "").toLowerCase().trim();
  if (v === "open" || v === "unanswered" || v === "pending") return "unanswered";
  if (v === "answered") return "answered";
  if (v === "resolved" || v === "closed") return "resolved";
  return v || "unanswered";
}

export default function AICopilot({ role }: AICopilotProps) {
  const [isOpen, setIsOpen] = useState(false);

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // doubts context
  const [doubtsContext, setDoubtsContext] = useState<DoubtContext[]>([]);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);
  const [platformStats, setPlatformStats] = useState<string>("");

  // UI helpers
  const isFaculty = role === "faculty" || role === "admin" || role === "ta";
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ✅ fetch on open with cleanup to prevent race conditions
  useEffect(() => {
    let cancelled = false;
    if (isOpen) {
      (async () => {
        try {
          setContextLoading(true);
          setContextError(null);
          const token = getAuthToken();
          const headers = token ? { Authorization: `Bearer ${token}` } : {};

          const [data, dbCtx] = await Promise.all([
            api<any>(DOUBTS_CONTEXT_PATH, { method: "GET", headers }),
            api<any>(DB_CONTEXT_PATH, { method: "GET", headers }).catch(() => null),
          ]);
          if (cancelled) return;

          if (dbCtx?.stats) setPlatformStats(dbCtx.stats);

          const list: any[] = Array.isArray(data)
            ? data
            : Array.isArray(data?.items)
              ? data.items
              : Array.isArray(data?.data)
                ? data.data
                : [];
          const mapped: DoubtContext[] = (list || []).map((d: any) => ({
            id: String(d.id),
            title: String(d.title || "Untitled doubt"),
            subject: String(d.subject || ""),
            category: String(d.category || ""),
            status: normalizeUiStatus(d.status),
            responseCount: Number(d.responseCount ?? d.response_count ?? 0),
          }));
          setDoubtsContext(mapped);
        } catch (error: any) {
          if (cancelled) return;
          console.error("Error fetching doubts context:", error);
          setDoubtsContext([]);
          setContextError(error?.message || "Failed to load doubts context");
        } finally {
          if (!cancelled) setContextLoading(false);
        }
      })();
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    // scroll to bottom on new messages
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen]);

  const fetchDoubtsContext = async () => {
    try {
      setContextLoading(true);
      setContextError(null);

      // ✅ Use api() so base URL + /api prefix behavior stays consistent across app
      // BUT also attach Authorization if token exists (api() may already do it; safe to include here)
      const token = getAuthToken();

      const data = await api<any>(DOUBTS_CONTEXT_PATH, {
        method: "GET",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      // ✅ backend may return:
      // - Array
      // - { items: Array }
      // - { data: Array }
      const list: any[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.data)
            ? data.data
            : [];

      const mapped: DoubtContext[] = (list || []).map((d: any) => ({
        id: String(d.id),
        title: String(d.title || "Untitled doubt"),
        subject: String(d.subject || ""),
        category: String(d.category || ""),
        status: normalizeUiStatus(d.status),
        responseCount: Number(d.responseCount ?? d.response_count ?? 0),
      }));

      setDoubtsContext(mapped);
    } catch (error: any) {
      console.error("Error fetching doubts context:", error);
      setDoubtsContext([]);
      setContextError(error?.message || "Failed to load doubts context");
    } finally {
      setContextLoading(false);
    }
  };

  const welcomeMessage = isFaculty
    ? "Ready to assist, Professor. I can help you find, summarize, or draft responses."
    : "Hi! I can help you search existing doubts, find similar questions, or refine your doubt before posting.";

  const suggestedChips = isFaculty
    ? [
        { label: "Pending Doubts Summary", prompt: "Summarize all pending/unanswered doubts that need my attention" },
        { label: "Draft Quick Reply", prompt: "Help me draft a quick reply for the most recent unanswered doubt" },
        { label: "Find Similar Questions", prompt: "Are there any similar or duplicate questions I should address together?" },
      ]
    : [
        { label: "Search similar doubts", prompt: "Search for doubts similar to my topic and show me what's already been asked" },
        { label: "Summarize topics", prompt: "What topics have the most doubts? Show me a summary of common questions" },
        { label: "Help me ask", prompt: "I want to ask a question - help me format it properly and check if it's already been asked" },
      ];

  const stats = useMemo(() => {
    const total = doubtsContext.length;
    const unanswered = doubtsContext.filter((d) => d.status === "unanswered").length;
    const answered = doubtsContext.filter((d) => d.status === "answered").length;
    const resolved = doubtsContext.filter((d) => d.status === "resolved").length;
    return { total, unanswered, answered, resolved };
  }, [doubtsContext]);

  const buildSystemPrompt = () => {
    const doubtsSummary =
      doubtsContext.length > 0
        ? `\n\nHere are the recent doubts in the system for context:\n${doubtsContext
            .map(
              (d, i) =>
                `${i + 1}. [${String(d.status || "").toUpperCase()}] "${d.title}" - Subject: ${d.subject}, Category: ${d.category}, Responses: ${d.responseCount}`,
            )
            .join("\n")}`
        : "";

    const statsInfo =
      doubtsContext.length > 0
        ? `\n\nCurrent Statistics: Total: ${stats.total}, Unanswered: ${stats.unanswered}, Answered: ${stats.answered}, Resolved: ${stats.resolved}`
        : "";

    const dbStats = platformStats ? `\n\n${platformStats}` : "";

    if (isFaculty) {
      return `You are an AI Copilot for faculty members at BITS Pilani WILP program, powered by Google Gemini.
You have LIVE access to the platform database — doubts, quiz results, knowledge base, and analytics.

Your role is to:
- Help faculty quickly understand and respond to student doubts
- Summarize pending questions and identify priorities
- Draft response templates for common questions
- Find similar or duplicate questions that can be addressed together
- Provide insights on which topics need more attention
- Analyze quiz performance trends and suggest areas needing reinforcement
- Reference knowledge base materials when drafting responses
${dbStats}${statsInfo}${doubtsSummary}

When summarizing doubts, group them by subject and priority. Highlight unanswered doubts first.
When drafting replies, be clear, educational, and encouraging.
Use markdown formatting for better readability.`;
    }

    return `You are an AI Study Companion for WILP students at BITS Pilani, powered by Google Gemini.
You have access to the platform's doubts, knowledge base, and community data.

Your role is to:
- Help students find existing answers to their questions
- Search through existing doubts to find similar questions
- Help students format their questions properly before posting
- Provide study tips and explain concepts using knowledge base materials
- Suggest related doubts they might find helpful
- Share quiz performance insights to guide study priorities
${dbStats}${statsInfo}${doubtsSummary}

When searching for similar doubts, show the most relevant matches.
When helping format questions, ensure they are clear and specific.
Use markdown formatting for better readability.`;
  };

  const handleSendMessage = async (messageText: string) => {
    if (!messageText.trim() || isLoading) return;

    const userMessage: Message = { role: "user", content: messageText };
    const nextMessages = [...messages, userMessage];

    setMessages(nextMessages);
    setInput("");
    setIsLoading(true);

    // placeholder assistant message - track its index
    const placeholderIdx = nextMessages.length;
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      const token = getAuthToken();

      const res = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          systemPrompt: buildSystemPrompt(),
          stream: true,
        }),
      });

      if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error(`AI error ${res.status}: ${t || res.statusText}`);
      }

      const contentType = res.headers.get("content-type") || "";

      // JSON response
      if (contentType.includes("application/json")) {
        const json = await res.json().catch(() => null);
        const text =
          json?.text ??
          json?.choices?.[0]?.message?.content ??
          json?.choices?.[0]?.text ??
          "";

        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "assistant", content: text || "..." };
          return updated;
        });
        return;
      }

      // SSE stream
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream available");

      const decoder = new TextDecoder();
      let assistantContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (!data || data === "[DONE]") continue;

          try {
            const parsed = JSON.parse(data);

            // Gemini SSE format (primary)
            let content = "";
            const parts = parsed?.candidates?.[0]?.content?.parts;
            if (Array.isArray(parts)) {
              content = parts.filter((p: any) => !p?.thought && p?.text).map((p: any) => p.text).join("");
            }
            // OpenAI-compat fallback
            if (!content) {
              content =
                parsed?.choices?.[0]?.delta?.content ??
                parsed?.delta?.content ??
                parsed?.content ??
                "";
            }

            if (!content) continue;

            assistantContent += content;

            setMessages((prev) => {
              const updated = [...prev];
              updated[updated.length - 1] = { role: "assistant", content: assistantContent };
              return updated;
            });
          } catch {
            // ignore invalid json lines
          }
        }
      }

      if (!assistantContent.trim()) {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "assistant", content: "..." };
          return updated;
        });
      }
    } catch (err) {
      console.error("Copilot error:", err);
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Sorry, I encountered an error. Please try again.",
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleChipClick = (prompt: string) => {
    handleSendMessage(prompt);
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg shadow-blue-200 flex items-center justify-center transition-all duration-300 hover:scale-105",
          "bg-gradient-to-br from-blue-500 to-blue-600 text-white",
          isOpen && "rotate-180",
        )}
      >
        {isOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
      </button>

      {/* Copilot Panel */}
      {isOpen && (
        <Card className="fixed bottom-24 right-6 z-50 w-[420px] max-h-[560px] shadow-2xl border-blue-100 animate-scale-in overflow-hidden bg-white">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-blue-50/50 border-b border-blue-100 py-4 px-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-black text-sm">AI Copilot</h3>
                  <p className="text-xs text-muted-foreground">
                    Google Gemini • {isFaculty ? "Faculty" : "Student"} •{" "}
                    {contextLoading ? "Loading…" : `${doubtsContext.length} doubts loaded`}
                  </p>
                  {contextError ? (
                    <p className="text-[11px] text-red-500 mt-0.5">Doubts failed to load</p>
                  ) : null}
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={fetchDoubtsContext}
                disabled={contextLoading}
              >
                {contextLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <RefreshCcw className="w-4 h-4 mr-2" />
                    Refresh
                  </>
                )}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0 flex flex-col h-[480px]">
            {/* ✅ Top: Doubts Context Preview (Correct UI layout) */}
            <div className="border-b border-border p-3">
              {contextLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading doubts…
                </div>
              ) : contextError ? (
                <div className="text-sm">
                  <div className="text-muted-foreground">
                    Could not load doubts. Check backend route: <b>/api/doubts/context</b>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">{contextError}</div>
                </div>
              ) : doubtsContext.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No doubts found. (If you expect doubts, verify your endpoint and auth.)
                </div>
              ) : (
                <div>
                  <div className="text-xs text-muted-foreground font-medium mb-2">
                    Recent Doubts (top {Math.min(5, doubtsContext.length)})
                  </div>
                  <div className="space-y-2 max-h-[120px] overflow-y-auto pr-1">
                    {doubtsContext.slice(0, 5).map((d) => (
                      <div key={d.id} className="rounded-lg border bg-background p-2.5">
                        <div className="text-sm font-medium text-foreground line-clamp-1">{d.title}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          <span className={cn(
                            "font-medium",
                            normalizeUiStatus(d.status) === "unanswered" && "text-amber-600 dark:text-amber-400",
                            normalizeUiStatus(d.status) === "answered" && "text-blue-600 dark:text-blue-400",
                            normalizeUiStatus(d.status) === "resolved" && "text-emerald-600 dark:text-emerald-400",
                          )}>{normalizeUiStatus(d.status)}</span>
                          {" "}&bull; {d.subject || "General"} &bull; {d.category || "Other"} &bull;{" "}
                          {d.responseCount} replies
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="space-y-4">
                    <div className="bg-blue-50 rounded-lg p-3">
                    <div className="flex items-start gap-2">
                      <Bot className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                      <p className="text-sm text-black">{welcomeMessage}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground font-medium">Quick Actions:</p>
                    <div className="flex flex-wrap gap-2">
                      {suggestedChips.map((chip, index) => (
                        <Button
                          key={index}
                          variant="outline"
                          size="sm"
                          onClick={() => handleChipClick(chip.prompt)}
                          className="text-xs h-8 bg-white hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-colors"
                        >
                          {chip.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((message, index) => (
                  <div
                    key={index}
                    className={cn(
                      "rounded-lg p-3 text-sm leading-relaxed",
                      message.role === "user"
                        ? "bg-blue-500 text-white ml-8"
                        : "bg-blue-50/80 text-black mr-8",
                    )}
                  >
                    {message.role === "assistant" ? (
                      <MathMarkdown>{message.content || "..."}</MathMarkdown>
                    ) : (
                      message.content
                    )}
                  </div>
                ))
              )}

              {isLoading && (
                <div className="bg-blue-50/80 rounded-lg p-3 mr-8 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                  <span className="text-sm text-muted-foreground">Thinking...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="border-t border-border p-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(input);
                }}
                className="flex gap-2"
              >
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={isFaculty ? "Ask about doubts..." : "Search doubts or ask..."}
                  className="flex-1 h-9 text-sm"
                  disabled={isLoading}
                />
                <Button type="submit" size="sm" disabled={!input.trim() || isLoading} className="h-9 w-9 p-0">
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
