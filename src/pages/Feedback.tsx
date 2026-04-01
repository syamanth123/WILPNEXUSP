import { PageWrapper } from '@/components/shared/PageWrapper';
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MessageCircle,
  Star,
  Send,
  CheckCircle,
  Clock,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

interface FeedbackProps {
  onNavigate: (page: string) => void;
  /** When provided, renders as a controlled Sheet overlay instead of a full page */
  asSheet?: boolean;
  onClose?: () => void;
}

type FeedbackRow = {
  id: string;
  user_email: string | null;
  category: string;
  content: string;
  rating: number;
  created_at: string;
};

function getSessionEmail(): string {
  try {
    const raw = localStorage.getItem("wilp_user");
    if (!raw) return "";
    const u = JSON.parse(raw);
    return String(u?.email || "");
  } catch {
    return "";
  }
}

function relativeTime(ts: string) {
  const now = new Date();
  const then = new Date(ts);
  const diffMs = now.getTime() - then.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);

  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (hrs < 24) return `${hrs} hr ago`;
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

// Optional status UI (since backend doesn’t store status now)
function getStatusIcon(status: string) {
  switch (status) {
    case "Resolved":
      return <CheckCircle className="w-4 h-4 text-success" />;
    case "Under Review":
      return <Clock className="w-4 h-4 text-warning" />;
    case "Acknowledged":
      return <AlertCircle className="w-4 h-4 text-primary" />;
    default:
      return <Clock className="w-4 h-4 text-muted-foreground" />;
  }
}

function getStatusColor(status: string) {
  switch (status) {
    case "Resolved":
      return "bg-success/10 text-success border-success/20";
    case "Under Review":
      return "bg-warning/10 text-warning border-warning/20";
    case "Acknowledged":
      return "bg-primary/10 text-primary border-primary/20";
    default:
      return "bg-muted/10 text-muted-foreground border-muted/20";
  }
}

const Feedback = ({ onNavigate, asSheet = false, onClose }: FeedbackProps) => {
  const { toast } = useToast();

  const [content, setContent] = useState("");
  const [category, setCategory] = useState("");
  const [rating, setRating] = useState<number>(0);
  const [email, setEmail] = useState<string>(getSessionEmail());

  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [rows, setRows] = useState<FeedbackRow[]>([]);

  const canSubmit = useMemo(() => {
    return content.trim().length > 0 && category && rating >= 1 && rating <= 5;
  }, [content, category, rating]);

  const fetchMyFeedback = async () => {
    try {
      setLoadingList(true);

      // If user enters email, filter by it; else fetch all (public)
      const q = email?.trim() ? `?userEmail=${encodeURIComponent(email.trim())}` : "";
      const data = await api<FeedbackRow[]>(`/feedback${q}`, { method: "GET" });

      setRows(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error(e);
      toast({
        title: "Failed to load feedback",
        description: e?.message || "Try again",
        variant: "destructive",
      });
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchMyFeedback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async () => {
    if (!canSubmit) {
      toast({
        title: "Please fill all fields",
        description: "Add feedback, choose a category, and select a rating.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      await api(`/feedback`, {
        method: "POST",
        body: JSON.stringify({
          userEmail: email?.trim() || null,
          category,
          content: content.trim(),
          rating,
        }),
      });

      toast({
        title: "Feedback submitted!",
        description: "Thank you — we’ll review it soon.",
      });

      setContent("");
      setCategory("");
      setRating(0);

      await fetchMyFeedback();
    } catch (e: any) {
      console.error(e);
      toast({
        title: "Failed to submit",
        description: e?.message || "Backend rejected the request",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const body = (
    <div className={asSheet ? "p-0" : "min-h-screen bg-gradient-to-br from-background via-accent/5 to-secondary/10"}>
      <div className={asSheet ? "p-0" : "max-w-4xl mx-auto p-6"}>
        {/* Header — only show in full-page mode */}
        {!asSheet && (
          <div className="mb-6">
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-12 h-12 bg-gradient-to-br from-primary to-secondary rounded-xl flex items-center justify-center">
                <MessageCircle className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">Feedback & Support</h1>
                <p className="text-muted-foreground">Help us improve WILP — your voice matters!</p>
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Feedback Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Send className="w-5 h-5 text-primary" />
                <span>Submit Feedback</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">
                  Category
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select feedback category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bug">Bug Report</SelectItem>
                    <SelectItem value="feature">Feature Request</SelectItem>
                    <SelectItem value="improvement">Improvement Suggestion</SelectItem>
                    <SelectItem value="general">General Feedback</SelectItem>
                    <SelectItem value="support">Technical Support</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">
                  Your Feedback
                </label>
                <Textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Share your thoughts, suggestions, or report issues..."
                  className="min-h-[120px]"
                />
              </div>

              {/* Rating */}
              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">
                  Overall Rating
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className="p-1 rounded hover:bg-accent"
                      aria-label={`Rate ${n}`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          rating >= n ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-sm text-muted-foreground ml-2">
                    {rating ? `${rating}/5` : "Select"}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">
                  Email (Optional)
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your.email@example.com"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  We’ll use this only to follow up.
                </p>

                <Button
                  type="button"
                  variant="outline"
                  className="mt-2"
                  onClick={fetchMyFeedback}
                  disabled={loadingList}
                >
                  {loadingList ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : null}
                  Refresh My Feedback
                </Button>
              </div>

              <Button
                onClick={handleSubmit}
                disabled={!canSubmit || submitting}
                className="w-full bg-primary hover:bg-primary/90"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                {submitting ? "Submitting..." : "Submit Feedback"}
              </Button>

              {!asSheet && (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => onNavigate("home")}
                >
                  Back to Home
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Previous Feedback */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Your Previous Feedback</span>
                <Badge variant="outline">{rows.length}</Badge>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3">
              {loadingList ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
              ) : rows.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No feedback submitted yet.
                </div>
              ) : (
                rows.map((r) => {
                  // fake status for UI only (optional)
                  const status = "Acknowledged";
                  return (
                    <div
                      key={r.id}
                      className="border border-border rounded-lg p-3 bg-background"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{r.category}</Badge>
                            <span
                              className={`text-xs border rounded px-2 py-0.5 flex items-center gap-1 ${getStatusColor(
                                status
                              )}`}
                            >
                              {getStatusIcon(status)}
                              {status}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-foreground whitespace-pre-wrap">
                            {r.content}
                          </p>
                          <p className="mt-2 text-xs text-muted-foreground">
                            {relativeTime(r.created_at)}
                          </p>
                        </div>

                        <div className="flex flex-col items-end">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-4 h-4 ${
                                  r.rating >= n
                                    ? "fill-yellow-400 text-yellow-400"
                                    : "text-muted-foreground"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );

  if (asSheet) {
    return (
      <Sheet open onOpenChange={(v) => !v && onClose?.()}>
        <SheetContent side="right" className="w-full sm:max-w-lg p-0 flex flex-col gap-0 overflow-y-auto">
          <SheetHeader className="flex-shrink-0 px-5 pt-4 pb-3 border-b border-border/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <SheetTitle className="text-base">Feedback & Support</SheetTitle>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/60 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </SheetHeader>
          <div className="px-5 py-4 flex-1">
            {body}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return <PageWrapper>{body}</PageWrapper>;
};

export default Feedback;
