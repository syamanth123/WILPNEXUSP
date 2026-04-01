import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Upload, X, Send, EyeOff, Loader2, MessageCircleQuestion } from "lucide-react";
import { categories } from "@/data/mockData";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { useAuth } from "@/auth/AuthContext";

interface AskDoubtProps {
  onNavigate: (page: string) => void;
}

type SubjectRow = { id: number; code?: string | null; name: string };

type MySubjectsResponse = {
  role: string;
  subjects: SubjectRow[];
};

const AskDoubt = ({ onNavigate }: AskDoubtProps) => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [mySubjects, setMySubjects] = useState<SubjectRow[]>([]);
  const [subjectId, setSubjectId] = useState<string>("");

  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState("Categories");

  const [attachments, setAttachments] = useState<File[]>([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [anonymousLabel, setAnonymousLabel] = useState("Working Professional");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(true);

  const { toast } = useToast();
  const { user, logout } = useAuth();

  const cleanCategories = useMemo(
    () => (categories || []).filter((c) => c && c !== "Categories"),
    [],
  );

  useEffect(() => {
    (async () => {
      try {
        setLoadingSubjects(true);
        const res = await api<MySubjectsResponse>("/subjects/me", { method: "GET" });
        const list = Array.isArray(res?.subjects) ? res.subjects : [];
        setMySubjects(list);

        // If only one subject, auto-select
        if (list.length === 1) setSubjectId(String(list[0].id));

        // Pick up prefilled doubt from AI Tutor
        const prefill = localStorage.getItem("wilp_prefill_doubt");
        if (prefill) {
          localStorage.removeItem("wilp_prefill_doubt");
          try {
            const data = JSON.parse(prefill);
            if (data.title) setTitle(data.title);
            if (data.description) setDescription(data.description);
            if (data.subject && list.length > 0) {
              const match = list.find((s: SubjectRow) => s.name.toLowerCase() === String(data.subject).toLowerCase());
              if (match) setSubjectId(String(match.id));
            }
          } catch { /* ignore */ }
        }
      } catch (e) {
        // If backend not reachable, keep empty list (form will block)
        setMySubjects([]);
      } finally {
        setLoadingSubjects(false);
      }
    })();
  }, []);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);

    const validFiles = files.filter((file) => {
      const isImage = file.type.startsWith("image/");
      const isValidSize = file.size <= 10 * 1024 * 1024;

      if (!isImage) {
        toast({
          title: "Invalid file type",
          description: "Only image files are supported right now (Phase 1).",
          variant: "destructive",
        });
        return false;
      }

      if (!isValidSize) {
        toast({
          title: "File too large",
          description: "Please upload files smaller than 10MB.",
          variant: "destructive",
        });
        return false;
      }

      return true;
    });

    setAttachments((prev) => [...prev, ...validFiles]);
    event.target.value = "";
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user?.email) {
      toast({
        title: "Not logged in",
        description: "Please login again.",
        variant: "destructive",
      });
      logout();
      return;
    }

    if (!title.trim() || !description.trim() || !subjectId || category === "Categories") {
      toast({
        title: "Missing information",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const form = new FormData();

      form.append("title", title.trim());
      form.append("description", description.trim());
      form.append("subjectId", subjectId);
      form.append("topic", topic.trim() || "General");
      form.append("category", category);

      form.append("isAnonymous", String(isAnonymous));
      form.append("anonymousLabel", isAnonymous ? anonymousLabel.trim() : "");

      if (attachments.length > 0) {
        form.append("image", attachments[0]);
      }

      await api("/doubts", {
        method: "POST",
        body: form,
      });

      toast({
        title: "Doubt submitted successfully!",
        description: "Your doubt has been posted and will be visible to your course faculty.",
      });

      setTitle("");
      setDescription("");
      setSubjectId("");
      setTopic("");
      setCategory("Categories");
      setAttachments([]);
      setIsAnonymous(false);
      setAnonymousLabel("Working Professional");

      setTimeout(() => onNavigate("home"), 600);
    } catch (error: any) {
      console.error("Error submitting doubt:", error);

      if (error?.statusCode === 401) {
        toast({
          title: "Session expired",
          description: "Please login again.",
          variant: "destructive",
        });
        logout();
        return;
      }

      toast({
        title: "Error submitting doubt",
        description: error?.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const subjectPlaceholder = loadingSubjects
    ? "Loading subjects..."
    : mySubjects.length
      ? "Select subject"
      : "No enrolled subjects";

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-background p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        <Card className="shadow-sm border border-border/60 bg-card">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200">
                <MessageCircleQuestion className="w-5 h-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-lg font-semibold text-foreground">New Doubt</CardTitle>
                <p className="text-xs text-muted-foreground">Ask your enrolled course faculty</p>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="title" className="text-sm font-medium">
                  Title <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="What's your question about?"
                  className="h-10"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-sm font-medium">
                  Description <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide details about what you're stuck on..."
                  className="min-h-[100px] resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium">
                    Subject <span className="text-red-500">*</span>
                  </Label>
                  <Select value={subjectId} onValueChange={setSubjectId} disabled={loadingSubjects || mySubjects.length === 0}>
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder={subjectPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      {mySubjects.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!loadingSubjects && mySubjects.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No enrolled subjects found.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium">Category <span className="text-red-500">*</span></Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {cleanCategories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="topic" className="text-sm font-medium">
                  Topic (optional)
                </Label>
                <Input
                  id="topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., SCD Type 2, TCP, Inheritance"
                  className="h-10"
                />
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/50 border border-border">
                <div className="flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium">Anonymous</span>
                </div>
                <Switch checked={isAnonymous} onCheckedChange={setIsAnonymous} />
              </div>

              {isAnonymous && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Anonymous label</Label>
                  <Input
                    value={anonymousLabel}
                    onChange={(e) => setAnonymousLabel(e.target.value)}
                    placeholder="Working Professional"
                    className="h-10"
                    maxLength={60}
                  />
                </div>
              )}

              <div className="space-y-3">
                <Label className="text-sm font-medium">Attachment (optional)</Label>

                <div className="border border-dashed border-border rounded-lg p-5 text-center hover:border-primary/40 hover:bg-muted/30 transition-colors">
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="file-upload"
                    disabled={isSubmitting}
                  />
                  <Label
                    htmlFor="file-upload"
                    className={`cursor-pointer flex flex-col items-center gap-2 ${isSubmitting ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <Upload className="w-6 h-6 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Upload image</span>
                    <span className="text-xs text-muted-foreground/60">PNG, JPG up to 10MB</span>
                  </Label>
                </div>

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((file, index) => (
                        <Badge
                          key={index}
                          variant="secondary"
                          className="flex items-center gap-2 px-3 py-1"
                        >
                          <span className="text-xs truncate max-w-[200px]">{file.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-auto p-0 hover:bg-transparent"
                            onClick={() => removeAttachment(index)}
                            disabled={isSubmitting}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </Badge>
                      ))}
                  </div>
                )}
              </div>

              <Button
                type="submit"
                className="w-full h-11 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200"
                disabled={isSubmitting || loadingSubjects || mySubjects.length === 0}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Submit Doubt
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AskDoubt;
