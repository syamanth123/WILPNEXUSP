import { useMemo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { staggerContainer, staggerItem, fadeUpVariants, smoothTransition } from "@/lib/design-system/animations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  Clock,
  CheckCircle,
  Search,
  Loader2,
  MessageCircle,
  Sparkles,
  Filter,
  Upload,
  X,
  Send,
  EyeOff,
  MessageCircleQuestion,
} from "lucide-react";
import DoubtCard from "@/components/DoubtCard";
import FilterBar from "@/components/FilterBar";
import Responses from "@/pages/Responses";
import { Doubt, categories } from "@/data/mockData";
import { useDoubts } from "@/hooks/useDoubts";
import { useAuth } from "@/auth/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

interface HomeProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
  workspace?: 'mathematics' | 'communication' | null;
}

type ViewMode = "all" | "mine" | "faqs";

const STATUS_ALL = "Status";
const STATUS_FAQ = "faq";

const getStatusLabel = (status: string) => {
  if (status === STATUS_ALL) return "All";
  if (status === STATUS_FAQ) return "FAQ";
  return status.charAt(0).toUpperCase() + status.slice(1);
};

function getLocalUserEmail(): string {
  try {
    const raw = localStorage.getItem("wilp_user");
    if (!raw) return "";
    const u = JSON.parse(raw);
    return String(u?.email || u?.id || "").toLowerCase();
  } catch {
    return "";
  }
}

const Home = ({ onNavigate, workspace }: HomeProps) => {
  const { user, logout } = useAuth();
  const { toast } = useToast();

  // Map workspace to subject name for filtering
  const workspaceSubject = workspace === 'mathematics' ? 'Mathematics' : workspace === 'communication' ? 'Communications' : null;

  const [selectedSubject, setSelectedSubject] = useState(workspaceSubject || "Subjects");
  const [selectedCategory, setSelectedCategory] = useState("Categories");
  const [selectedStatus, setSelectedStatus] = useState(STATUS_ALL);
  const [viewMode, setViewMode] = useState<ViewMode>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [panelDoubt, setPanelDoubt] = useState<Doubt | null>(null);

  // ── Ask Doubt Dialog state ──
  const [askOpen, setAskOpen] = useState(false);
  const [dTitle, setDTitle] = useState("");
  const [dDescription, setDDescription] = useState("");
  const [dSubjectId, setDSubjectId] = useState("");
  const [dTopic, setDTopic] = useState("");
  const [dCategory, setDCategory] = useState("Categories");
  const [dAttachments, setDAttachments] = useState<File[]>([]);
  const [dIsAnonymous, setDIsAnonymous] = useState(false);
  const [dAnonLabel, setDAnonLabel] = useState("Working Professional");
  const [dSubmitting, setDSubmitting] = useState(false);
  const [dMySubjects, setDMySubjects] = useState<{ id: number; code?: string | null; name: string }[]>([]);
  const [dLoadingSubjects, setDLoadingSubjects] = useState(false);

  const cleanCategories = useMemo(
    () => (categories || []).filter((c) => c && c !== "Categories"),
    [],
  );

  // Fetch enrolled subjects when dialog opens
  useEffect(() => {
    if (!askOpen) return;
    (async () => {
      try {
        setDLoadingSubjects(true);
        const res = await api<{ role: string; subjects: { id: number; code?: string | null; name: string }[] }>("/subjects/me", { method: "GET" });
        const list = Array.isArray(res?.subjects) ? res.subjects : [];
        setDMySubjects(list);
        if (list.length === 1) setDSubjectId(String(list[0].id));
      } catch {
        setDMySubjects([]);
      } finally {
        setDLoadingSubjects(false);
      }
    })();
  }, [askOpen]);

  // Auto-open dialog if prefill from AI Tutor exists
  useEffect(() => {
    const prefill = localStorage.getItem("wilp_prefill_doubt");
    if (prefill) {
      localStorage.removeItem("wilp_prefill_doubt");
      try {
        const data = JSON.parse(prefill);
        if (data.title) setDTitle(data.title);
        if (data.description) setDDescription(data.description);
        setAskOpen(true);
      } catch { /* ignore */ }
    }
  }, []);

  const resetDoubtForm = () => {
    setDTitle(""); setDDescription(""); setDSubjectId(""); setDTopic("");
    setDCategory("Categories"); setDAttachments([]); setDIsAnonymous(false);
    setDAnonLabel("Working Professional");
  };

  const handleDoubtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) { toast({ title: "Not logged in", description: "Please login again.", variant: "destructive" }); logout(); return; }
    if (!dTitle.trim() || !dDescription.trim() || !dSubjectId || dCategory === "Categories") {
      toast({ title: "Missing information", description: "Please fill in all required fields.", variant: "destructive" }); return;
    }
    setDSubmitting(true);
    try {
      const form = new FormData();
      form.append("title", dTitle.trim());
      form.append("description", dDescription.trim());
      form.append("subjectId", dSubjectId);
      form.append("topic", dTopic.trim() || "General");
      form.append("category", dCategory);
      form.append("isAnonymous", String(dIsAnonymous));
      form.append("anonymousLabel", dIsAnonymous ? dAnonLabel.trim() : "");
      if (dAttachments.length > 0) form.append("image", dAttachments[0]);
      await api("/doubts", { method: "POST", body: form });
      toast({ title: "Doubt submitted!", description: "Your doubt has been posted." });
      resetDoubtForm();
      setAskOpen(false);
      refetch();
    } catch (error: any) {
      if (error?.statusCode === 401) { toast({ title: "Session expired", description: "Please login again.", variant: "destructive" }); logout(); return; }
      toast({ title: "Error submitting doubt", description: error?.message || "Please try again later.", variant: "destructive" });
    } finally { setDSubmitting(false); }
  };

  const handleDoubtFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const valid = files.filter((file) => {
      if (!file.type.startsWith("image/")) { toast({ title: "Invalid file type", description: "Only images are supported.", variant: "destructive" }); return false; }
      if (file.size > 10 * 1024 * 1024) { toast({ title: "File too large", description: "Max 10MB.", variant: "destructive" }); return false; }
      return true;
    });
    setDAttachments((prev) => [...prev, ...valid]);
    event.target.value = "";
  };

  // ── End Ask Doubt Dialog state ──

  const PAGE_SIZE = 12;

  const { getMockFormatDoubts, loading, refetch } = useDoubts();
  const mockFormatDoubts = useMemo(
    () => getMockFormatDoubts(),
    [getMockFormatDoubts],
  );

  useEffect(() => {
    const onFocus = () => refetch();
    const onVisibility = () => {
      if (!document.hidden) refetch();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refetch]);

  const clearFilters = () => {
    setSelectedSubject("Subjects");
    setSelectedCategory("Categories");
    setSelectedStatus(STATUS_ALL);
    setSearchQuery("");
    setViewMode("all");
    setPage(1);
  };

  const baseFilteredDoubts = useMemo(() => {
    return mockFormatDoubts.filter((doubt: any) => {
      const subjectMatch =
        selectedSubject === "Subjects" || doubt.subject === selectedSubject;
      const categoryMatch =
        selectedCategory === "Categories" || doubt.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const searchMatch =
        q === "" ||
        String(doubt.title || "").toLowerCase().includes(q) ||
        String(doubt.description || "").toLowerCase().includes(q);
      return subjectMatch && categoryMatch && searchMatch;
    });
  }, [mockFormatDoubts, selectedSubject, selectedCategory, searchQuery]);

  const filteredDoubts = useMemo(() => {
    return baseFilteredDoubts.filter((doubt: any) => {
      if (selectedStatus === STATUS_ALL) return true;
      if (selectedStatus === STATUS_FAQ) return Boolean(doubt.isFaq);
      return doubt.status === selectedStatus;
    });
  }, [baseFilteredDoubts, selectedStatus]);

  const myEmail = useMemo(() => {
    const authEmail = String((user as any)?.email || (user as any)?.id || "")
      .toLowerCase()
      .trim();
    const localEmail = getLocalUserEmail();
    return authEmail || localEmail;
  }, [(user as any)?.email, (user as any)?.id]);

  const sortedDoubts = useMemo(() => {
    const base = (() => {
      if (viewMode === "faqs") return filteredDoubts.filter((d: any) => Boolean(d.isFaq));
      if (viewMode === "mine") {
        if (!myEmail) return [];
        return filteredDoubts.filter((d: any) => {
          const authorEmail = String(
            (d as any)?.authorEmail || (d as any)?.author_id || (d as any)?.author_email || "",
          ).toLowerCase().trim();
          return authorEmail === myEmail;
        });
      }
      return filteredDoubts;
    })();
    return [...base].sort((a: any, b: any) => {
      const aT = new Date(a.createdAtIso || a.updatedAtIso || a.created_at || a.updated_at || 0).getTime();
      const bT = new Date(b.createdAtIso || b.updatedAtIso || b.created_at || b.updated_at || 0).getTime();
      return bT - aT;
    });
  }, [filteredDoubts, viewMode, myEmail]);

  useEffect(() => {
    setPage(1);
  }, [selectedSubject, selectedCategory, selectedStatus, searchQuery, viewMode]);

  const pageCount = Math.max(1, Math.ceil(sortedDoubts.length / PAGE_SIZE));
  const pagedDoubts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return sortedDoubts.slice(start, start + PAGE_SIZE);
  }, [sortedDoubts, page]);

  const stats = useMemo(() => {
    return {
      total: mockFormatDoubts.length,
      unanswered: mockFormatDoubts.filter((d: any) => d.status === "unanswered").length,
      answered: mockFormatDoubts.filter((d: any) => d.status === "answered").length,
      resolved: mockFormatDoubts.filter((d: any) => d.status === "resolved").length,
      faqs: mockFormatDoubts.filter((d: any) => Boolean((d as any)?.isFaq)).length,
    };
  }, [mockFormatDoubts]);

  // Dynamic stats that change based on the active view tab
  const activeStats = useMemo(() => {
    const base = (() => {
      if (viewMode === "faqs") return filteredDoubts.filter((d: any) => Boolean(d.isFaq));
      if (viewMode === "mine") {
        if (!myEmail) return [];
        return filteredDoubts.filter((d: any) => {
          const authorEmail = String(
            (d as any)?.authorEmail || (d as any)?.author_id || (d as any)?.author_email || "",
          ).toLowerCase().trim();
          return authorEmail === myEmail;
        });
      }
      return filteredDoubts;
    })();
    return {
      total: base.length,
      unanswered: base.filter((d: any) => d.status === "unanswered").length,
      answered: base.filter((d: any) => d.status === "answered").length,
      resolved: base.filter((d: any) => d.status === "resolved").length,
      faqs: base.filter((d: any) => Boolean((d as any)?.isFaq)).length,
    };
  }, [filteredDoubts, viewMode, myEmail]);

  const userName = (user as any)?.name || "Student";
  const firstName = (user as any)?.name?.split(' ')[0] || 'Student';

  return (
    <div className="min-h-screen app-canvas bg-gradient-to-b from-slate-50/50 via-background to-background">
      {/* Modern Hero Section */}
      <div className="relative overflow-hidden bg-gradient-to-br from-blue-50/65 via-background to-background">
        <div className="relative max-w-7xl mx-auto px-6 pt-8 pb-2">

          {/* Animated Greeting */}
          <motion.div
            initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="mb-8"
          >
            <h1 className="text-3xl font-light text-foreground">
              Hello, <span className="text-gradient-blue font-semibold">{firstName}</span>
            </h1>
            <p className="text-muted-foreground mt-1">
              Where should we start today?
            </p>
          </motion.div>

          {/* Quick stats row */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.3 }}
            className="perspective-container grid grid-cols-3 gap-4 max-w-2xl mx-auto mb-10"
          >
            <div className="card-3d stat-glow bg-card rounded-xl border border-border p-4 text-center shadow-sm">
              <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/30">
                <MessageCircleQuestion className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="text-lg font-semibold text-foreground">{mockFormatDoubts.length}</div>
              <div className="text-xs text-muted-foreground">Doubts Asked</div>
            </div>
            <div className="card-3d stat-glow bg-card rounded-xl border border-border p-4 text-center shadow-sm">
              <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
                <CheckCircle className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-lg font-semibold text-foreground">{mockFormatDoubts.filter((d: any) => d.status === 'resolved').length}</div>
              <div className="text-xs text-muted-foreground">Resolved</div>
            </div>
            <div className="card-3d stat-glow bg-card rounded-xl border border-border p-4 text-center shadow-sm">
              <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/30">
                <Sparkles className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-lg font-semibold text-foreground">{mockFormatDoubts.filter((d: any) => Boolean(d.isFaq)).length}</div>
              <div className="text-xs text-muted-foreground">FAQs</div>
            </div>
          </motion.div>

          {/* Ask a Doubt button row */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.3 }}
            className="flex justify-center mb-4"
          >
            <Button
              onClick={() => setAskOpen(true)}
              className="gap-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 shadow-lg shadow-blue-200/60 hover-lift text-white transition-all duration-300"
            >
              <Plus className="w-4 h-4" />
              Ask a Doubt
            </Button>
          </motion.div>

        </div>
      </div>

      {/* Section divider + heading */}
      <div className="page-shell max-w-7xl pt-6">
        <div className="border-t border-border pt-6 mb-4">
          <h2 className="text-lg font-semibold text-foreground">Recent Doubts</h2>
          <p className="text-sm text-muted-foreground">Browse and manage your questions</p>
        </div>
      </div>

      {/* Search + Filter + Content */}
      <div className="page-shell max-w-7xl py-6">
        {/* Search Bar */}
        <div className="flex gap-3 mb-6 animate-fade-in-up" style={{ animationDelay: "200ms" }}>
          <div className="relative flex-1 group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within:text-blue-500 transition-colors duration-300" />
            <Input
              type="text"
              placeholder="Search questions, topics, or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 h-12 text-base bg-card/80 backdrop-blur-sm border-border/60 rounded-xl shadow-sm focus:ring-2 focus:ring-primary/20 focus:border-primary/40 focus:shadow-md transition-all duration-300"
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className={`h-12 px-4 gap-2 rounded-xl ${showFilters ? "bg-primary/10 border-primary/30 text-primary" : ""}`}
          >
            <Filter className="w-4 h-4" />
            <span className="hidden sm:inline">Filters</span>
          </Button>
        </div>

        {/* Expandable Filter Bar */}
        {showFilters && (
          <div className="mb-6 animate-fade-in-up">
            <FilterBar
              selectedSubject={selectedSubject}
              selectedCategory={selectedCategory}
              selectedStatus={selectedStatus}
              onSubjectChange={setSelectedSubject}
              onCategoryChange={setSelectedCategory}
              onStatusChange={setSelectedStatus}
              onClearFilters={clearFilters}
            />
          </div>
        )}

        {/* View Mode Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 animate-fade-in-up" style={{ animationDelay: "250ms" }}>
          <div className="flex items-center gap-1 bg-muted/60 rounded-xl p-1 backdrop-blur-sm border border-border/40">
            {[
              { id: "all" as ViewMode, label: "All Doubts", count: stats.total },
              { id: "mine" as ViewMode, label: "My Doubts" },
              { id: "faqs" as ViewMode, label: "FAQs", count: stats.faqs },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-300 ${
                  viewMode === tab.id
                    ? "bg-card text-foreground shadow-sm border border-border/60"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className={`ml-1.5 text-xs ${viewMode === tab.id ? "text-primary" : "text-muted-foreground"}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <p className="text-sm text-muted-foreground hidden sm:block">
            {sortedDoubts.length} {sortedDoubts.length === 1 ? "result" : "results"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 mb-6 animate-fade-in-up" style={{ animationDelay: "260ms" }}>
          {[
            { value: STATUS_ALL, count: activeStats.total },
            { value: "unanswered", count: activeStats.unanswered },
            { value: "answered", count: activeStats.answered },
            { value: "resolved", count: activeStats.resolved },
            { value: STATUS_FAQ, count: activeStats.faqs },
          ].map((segment) => (
            <button
              key={segment.value}
              onClick={() => setSelectedStatus(segment.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                selectedStatus === segment.value
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-card text-muted-foreground border-border hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              {getStatusLabel(segment.value)}
              <span className={`ml-1.5 ${selectedStatus === segment.value ? "text-blue-100" : "text-muted-foreground"}`}>
                {segment.count}
              </span>
            </button>
          ))}
        </div>

        {/* Split layout: grid left + detail panel right */}
        <div className="flex gap-4 items-start">

          {/* ── Doubts list (left) ── */}
          <div className={panelDoubt ? "hidden lg:block lg:w-[46%] lg:flex-shrink-0" : "flex-1 min-w-0"}>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="rounded-2xl border border-border/40 bg-card/70 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Skeleton className="w-9 h-9 rounded-full" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-3 w-20 rounded" />
                          <Skeleton className="h-2.5 w-16 rounded" />
                        </div>
                      </div>
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-3/4 rounded" />
                    <Skeleton className="h-3 w-full rounded" />
                    <Skeleton className="h-3 w-5/6 rounded" />
                    <Skeleton className="h-7 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : pagedDoubts.length > 0 ? (
              <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="visible"
                className={`grid gap-3 ${panelDoubt ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3"}`}
              >
                {pagedDoubts.map((doubt: any) => (
                  <motion.div
                    key={doubt.id}
                    variants={staggerItem}
                    className={`rounded-2xl transition-shadow ${panelDoubt?.id === doubt.id ? "ring-2 ring-primary/40 shadow-md" : ""}`}
                  >
                    <DoubtCard
                      doubt={doubt}
                      onClick={() => setPanelDoubt(doubt)}
                    />
                  </motion.div>
                ))}
              </motion.div>
            ) : (
              <div className="text-center py-20 animate-fade-in-up">
                <div className="empty-state-shell p-10 max-w-md mx-auto shadow-sm">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-blue-50 flex items-center justify-center animate-bounce-in">
                    <Search className="w-8 h-8 text-blue-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">No doubts found</h3>
                  <p className="text-muted-foreground mb-6">
                    {searchQuery ? "Try a different search term" : "Be the first to ask a question!"}
                  </p>
                  <Button onClick={() => setAskOpen(true)} className="gap-2">
                    <Plus className="w-4 h-4" />
                    Ask a Doubt
                  </Button>
                </div>
              </div>
            )}

            {/* Pagination */}
            {!loading && sortedDoubts.length > 0 && pageCount > 1 && (
              <div className="flex items-center justify-center gap-2 py-10">
                <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="rounded-lg">
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(pageCount, 7) }).map((_, i) => {
                    const p = i + 1;
                    return (
                      <Button key={p} variant={page === p ? "default" : "ghost"} size="sm" onClick={() => setPage(p)} className="w-9 h-9 rounded-lg">
                        {p}
                      </Button>
                    );
                  })}
                </div>
                <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page >= pageCount} className="rounded-lg">
                  Next
                </Button>
              </div>
            )}
          </div>

          {/* ── Detail panel (right) ── */}
          {panelDoubt && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-w-0 border border-border/50 rounded-2xl overflow-hidden shadow-sm bg-background"
            >
              <Responses
                doubt={panelDoubt}
                onNavigate={onNavigate}
                isPanel
                onClose={() => setPanelDoubt(null)}
              />
            </motion.div>
          )}
        </div>
      </div>

      {/* ── Ask Doubt Dialog ── */}
      <Dialog open={askOpen} onOpenChange={(open) => { if (!open) resetDoubtForm(); setAskOpen(open); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200">
                <MessageCircleQuestion className="w-4 h-4 text-white" />
              </div>
              New Doubt
            </DialogTitle>
            <DialogDescription>
              Share your question with enough detail so faculty can help quickly.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDoubtSubmit} className="space-y-5 mt-2">
            <div className="space-y-1.5">
              <Label htmlFor="d-title" className="text-sm font-medium">Title <span className="text-red-500">*</span></Label>
              <Input id="d-title" value={dTitle} onChange={(e) => setDTitle(e.target.value)} placeholder="What's your question about?" className="h-10" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d-desc" className="text-sm font-medium">Description <span className="text-red-500">*</span></Label>
              <Textarea id="d-desc" value={dDescription} onChange={(e) => setDDescription(e.target.value)} placeholder="Provide details about what you're stuck on..." className="min-h-[90px] resize-none" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Subject <span className="text-red-500">*</span></Label>
                <Select value={dSubjectId} onValueChange={setDSubjectId} disabled={dLoadingSubjects || dMySubjects.length === 0}>
                  <SelectTrigger className="h-10"><SelectValue placeholder={dLoadingSubjects ? "Loading..." : dMySubjects.length ? "Select subject" : "No subjects"} /></SelectTrigger>
                  <SelectContent>{dMySubjects.map((s) => (<SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>))}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Category <span className="text-red-500">*</span></Label>
                <Select value={dCategory} onValueChange={setDCategory}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>{cleanCategories.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d-topic" className="text-sm font-medium">Topic (optional)</Label>
              <Input id="d-topic" value={dTopic} onChange={(e) => setDTopic(e.target.value)} placeholder="e.g., SCD Type 2, TCP" className="h-10" />
            </div>
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-blue-50/50 border border-blue-100">
              <div className="flex items-center gap-2"><EyeOff className="w-4 h-4 text-blue-600" /><span className="text-sm font-medium">Anonymous</span></div>
              <Switch checked={dIsAnonymous} onCheckedChange={setDIsAnonymous} />
            </div>
            {dIsAnonymous && (
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Anonymous label</Label>
                <Input value={dAnonLabel} onChange={(e) => setDAnonLabel(e.target.value)} placeholder="Working Professional" className="h-10" maxLength={60} />
              </div>
            )}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Attachment (optional)</Label>
              <div className="border border-dashed border-blue-200 rounded-lg p-4 text-center hover:border-blue-400 hover:bg-blue-50/30 transition-colors">
                <input type="file" accept="image/*" onChange={handleDoubtFileUpload} className="hidden" id="d-file-upload" disabled={dSubmitting} />
                <Label htmlFor="d-file-upload" className={`cursor-pointer flex flex-col items-center gap-1 ${dSubmitting ? "opacity-60 cursor-not-allowed" : ""}`}>
                  <Upload className="w-5 h-5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Upload image (PNG, JPG up to 10MB)</span>
                </Label>
              </div>
              {dAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {dAttachments.map((file, idx) => (
                    <Badge key={idx} variant="secondary" className="flex items-center gap-2 px-3 py-1">
                      <span className="text-xs truncate max-w-[180px]">{file.name}</span>
                      <button type="button" onClick={() => setDAttachments((p) => p.filter((_, i) => i !== idx))} className="opacity-70 hover:opacity-100"><X className="w-3 h-3" /></button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            <Button type="submit" className="w-full h-11 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200" disabled={dSubmitting || dLoadingSubjects || dMySubjects.length === 0}>
              {dSubmitting ? (<><Loader2 className="w-4 h-4 mr-2 animate-spin" />Submitting...</>) : (<><Send className="w-4 h-4 mr-2" />Submit Doubt</>)}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default Home;
