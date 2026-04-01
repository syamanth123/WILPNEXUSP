import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { motion } from "framer-motion";
import { pageVariants, pageTransition } from "@/lib/design-system/animations";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  Calendar,
  BookOpen,
  MessageCircleQuestion,
  CheckCircle2,
  TrendingUp,
  Camera,
  LogOut,
  Pencil,
  Save,
  ArrowRight,
  GraduationCap,
  Briefcase,
  Mail,
  User as UserIcon,
  Award,
  ThumbsUp,
  ExternalLink,
  Bookmark,
} from "lucide-react";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/auth/AuthContext";
import { Doubt } from "@/data/mockData";
import { useQuizHistory } from "@/hooks/useQuizHistory";
import QuizHistorySection from "@/components/QuizHistorySection";

interface ProfileProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
  onLogout?: () => void;
}

type Me = {
  id: string;
  email: string;
  name: string;
  avatar: string;
  jobTitle?: string | null;
  industry?: string | null;
  role: string;
};

type MyStats = {
  doubtsAsked: number;
  resolved: number;
  responses: number;
  resolvedByMe?: number;
  responsesGiven?: number;
};

type MyDoubtRow = {
  id: string;
  title: string;
  description: string;
  subject: string;
  topic: string | null;
  category: string;
  status: string;
  responseCount: number;
  timestamp: string;
  imageUrl?: string | null;
  author?: {
    name: string;
    avatar: string;
    jobTitle?: string | null;
    industry?: string | null;
  };
};

type MyResponseRow = {
  id: string;
  doubtId: string;
  content: string;
  timestamp: string;
  likes: number;
  helpfulCount: number;
  isResolved: boolean;
  isFacultyVerified: boolean;
  author_id?: string;
  responder_email?: string;
  author_email?: string;
};

type SubjectRow = {
  id: number;
  code?: string | null;
  name: string;
};

type MySubjectsResponse = {
  role: string;
  subjects: SubjectRow[];
};

function toUiStatus(status: string): "unanswered" | "answered" | "resolved" {
  const s = String(status || "").toLowerCase().trim();
  if (s === "open" || s === "unanswered" || s === "pending") return "unanswered";
  if (s === "answered") return "answered";
  if (s === "resolved" || s === "closed") return "resolved";
  return "unanswered";
}

function relativeTimeFromIso(iso: string) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - then.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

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

export default function Profile({ onNavigate, onSelectDoubt, onLogout }: ProfileProps) {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("my-doubts");

  const [me, setMe] = useState<Me | null>(null);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [myDoubts, setMyDoubts] = useState<MyDoubtRow[]>([]);
  const [myResponses, setMyResponses] = useState<MyResponseRow[]>([]);
  const [resolvedDoubtsForFaculty, setResolvedDoubtsForFaculty] = useState<MyDoubtRow[]>([]);

  const isFacultyOrTA = useMemo(() => {
    const r = String(user?.role || me?.role || "student").toLowerCase().trim();
    return ["faculty", "ta", "admin", "mentor", "moderator"].includes(r);
  }, [user?.role, me?.role]);

  const studentName = me?.name || (user as any)?.name || "Student";
  const { results: quizResults, loading: quizLoading, refetch: refetchQuiz } = useQuizHistory(
    isFacultyOrTA ? "" : studentName
  );

  const [allSubjects, setAllSubjects] = useState<SubjectRow[]>([]);
  const [mySubjects, setMySubjects] = useState<SubjectRow[]>([]);
  const [subjectIdsDraft, setSubjectIdsDraft] = useState<number[]>([]);
  const [savingSubjects, setSavingSubjects] = useState(false);

  const [loading, setLoading] = useState(true);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editIndustry, setEditIndustry] = useState("");

  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const apiBase = (import.meta.env.VITE_API_BASE_URL as string) || "/api";
  const uploadsHost = apiBase.startsWith("http")
    ? apiBase.replace(/\/api\/?$/, "")
    : "http://localhost:3000";

  const myEmail = useMemo(() => {
    const authEmail = String((user as any)?.email || (user as any)?.id || "").toLowerCase();
    return authEmail || getLocalUserEmail();
  }, [(user as any)?.email, (user as any)?.id]);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);

        const meRes = await api<Me>("/users/me", { method: "GET" });
        setMe(meRes);

        setEditName(meRes?.name || "");
        setEditJobTitle(meRes?.jobTitle || "");
        setEditIndustry(meRes?.industry || "");

        const baseCalls = [
          api<MyStats>("/users/me/stats", { method: "GET" }),
          api<MyDoubtRow[]>("/users/me/doubts", { method: "GET" }),
          api<MyResponseRow[]>("/users/me/responses", { method: "GET" }),
        ] as const;

        const [statsRes, doubtsRes, responsesRes] = await Promise.all(baseCalls);

        const safeStats: MyStats = statsRes || { doubtsAsked: 0, resolved: 0, responses: 0 };
        const safeDoubts = Array.isArray(doubtsRes) ? doubtsRes : [];
        const safeResponses = Array.isArray(responsesRes) ? responsesRes : [];

        const computedResolvedByMe = (() => {
          if (!isFacultyOrTA) return 0;
          const email = String(meRes?.email || myEmail || "").toLowerCase().trim();
          if (!email) return safeResponses.filter((r: any) => Boolean(r?.isResolved)).length;

          return safeResponses.filter((r: any) => {
            const who = String(r?.author_email || r?.responder_email || r?.author_id || "").toLowerCase();
            return who === email && Boolean(r?.isResolved);
          }).length;
        })();

        let finalStats: MyStats = safeStats;

        if (isFacultyOrTA) {
          const email = String(meRes?.email || myEmail || "").toLowerCase().trim();
          if (email) {
            try {
              const f = await api<any>(`/faculty/stats?email=${encodeURIComponent(email)}`, {
                method: "GET",
              });

              finalStats = {
                doubtsAsked: Number(f?.doubtsAsked ?? safeStats.doubtsAsked ?? 0),
                responses: Number(f?.responsesGiven ?? safeStats.responses ?? 0),
                resolved: Number(safeStats.resolved ?? 0),
                responsesGiven: Number(f?.responsesGiven ?? safeStats.responses ?? 0),
                resolvedByMe: Number(f?.resolvedByMe ?? computedResolvedByMe ?? 0),
              };
            } catch {
              finalStats = {
                ...safeStats,
                responsesGiven: Number(safeStats.responses ?? 0),
                resolvedByMe: Number(computedResolvedByMe ?? 0),
              };
            }
          } else {
            finalStats = {
              ...safeStats,
              responsesGiven: Number(safeStats.responses ?? 0),
              resolvedByMe: Number(computedResolvedByMe ?? 0),
            };
          }
        }

        setStats(finalStats);
        setMyDoubts(safeDoubts);
        setMyResponses(safeResponses);

        // Fetch resolved doubts for faculty (doubts they responded to that are resolved)
        if (isFacultyOrTA) {
          try {
            const resolved = await api<MyDoubtRow[]>("/users/me/resolved-doubts", { method: "GET" });
            setResolvedDoubtsForFaculty(Array.isArray(resolved) ? resolved : []);
          } catch {
            setResolvedDoubtsForFaculty([]);
          }
        }
      } catch (e: any) {
        console.error("Profile load failed:", e);
        if (e?.statusCode === 401) {
          try {
            onLogout?.();
          } finally {
            logout();
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [logout, onLogout, isFacultyOrTA, myEmail]);

  /* ── Load all subjects + my subjects ── */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [allRes, myRes] = await Promise.all([
          api<SubjectRow[]>("/subjects", { method: "GET" }),
          api<MySubjectsResponse>("/subjects/me", { method: "GET" }),
        ]);
        if (!alive) return;
        const all = Array.isArray(allRes) ? allRes : [];
        const mine = Array.isArray(myRes?.subjects) ? myRes.subjects : [];
        setAllSubjects(all);
        setMySubjects(mine);
        setSubjectIdsDraft(mine.map((s) => Number(s.id)).filter((x) => Number.isFinite(x)));
      } catch (e: any) {
        console.error("Subjects load failed:", e);
      }
    })();
    return () => { alive = false; };
  }, []);

  const header = useMemo(() => {
    const name = me?.name || (user as any)?.name || "User";
    const avatarRaw = (me?.avatar || (user as any)?.avatar || name?.[0] || "U") as string;

    const avatarUrl = (() => {
      const a = String(avatarRaw || "");
      if (!a) return "";
      if (a.startsWith("http")) return a;
      if (a.startsWith("/uploads")) return `${uploadsHost}${a}`;
      if (a.startsWith("/")) return a;
      return "";
    })();

    return {
      name,
      avatarText: String(avatarRaw || "U").slice(0, 1).toUpperCase(),
      avatarUrl,
      email: me?.email || (user as any)?.email || "",
      role: String(me?.role || (user as any)?.role || "student"),
      jobTitle: me?.jobTitle || "",
      industry: me?.industry || "",
    };
  }, [me, user, uploadsHost]);

  const triggerAvatarPick = () => {
    if (isUploadingAvatar) return;
    avatarFileRef.current?.click();
  };

  const onAvatarFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Avatar image must be <= 5MB.");
      return;
    }

    try {
      setIsUploadingAvatar(true);
      const form = new FormData();
      form.append("avatar", file);

      const updated = await api<Me>("/users/me/avatar", { method: "POST", body: form });
      if (updated) setMe(updated);
    } catch (err: any) {
      console.error("Avatar upload failed:", err);
      alert(err?.message || "Avatar upload failed");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const statCards = isFacultyOrTA
    ? [
        {
          icon: TrendingUp,
          label: "Responses Given",
          value: stats?.responsesGiven ?? stats?.responses ?? 0,
        },
        {
          icon: CheckCircle2,
          label: "Resolved (by you)",
          value: stats?.resolvedByMe ?? 0,
        },
      ]
    : [
        { icon: MessageCircleQuestion, label: "Doubts Asked", value: stats?.doubtsAsked ?? 0 },
        { icon: CheckCircle2, label: "Resolved", value: stats?.resolved ?? 0 },
        { icon: TrendingUp, label: "Responses Given", value: stats?.responses ?? 0 },
      ];

  const mappedDoubts: Doubt[] = useMemo(() => {
    return myDoubts.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      subject: d.subject,
      topic: d.topic || "",
      category: (d.category as any) || "Concept",
      studentName: d.author?.name || header.name,
      studentAvatar: d.author?.avatar || header.avatarText,
      studentJobTitle: d.author?.jobTitle || header.jobTitle || "",
      studentIndustry: d.author?.industry || header.industry || "",
      semester: undefined,
      timestamp: relativeTimeFromIso(d.timestamp),
      status: toUiStatus(d.status),
      responseCount: Number(d.responseCount || 0),
      imageUrl: d.imageUrl || undefined,
      isAnonymous: false,
      collaborativeAnswer: undefined,
    }));
  }, [myDoubts, header]);

  const mappedResolvedDoubts: Doubt[] = useMemo(() => {
    return resolvedDoubtsForFaculty.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      subject: d.subject,
      topic: d.topic || "",
      category: (d.category as any) || "Concept",
      studentName: d.author?.name || "Student",
      studentAvatar: d.author?.avatar || "S",
      studentJobTitle: d.author?.jobTitle || "",
      studentIndustry: d.author?.industry || "",
      semester: undefined,
      timestamp: relativeTimeFromIso(d.timestamp),
      status: toUiStatus(d.status),
      responseCount: Number(d.responseCount || 0),
      imageUrl: d.imageUrl || undefined,
      isAnonymous: false,
      collaborativeAnswer: undefined,
    }));
  }, [resolvedDoubtsForFaculty]);

  /** Navigate to doubt when a response is clicked */
  const handleResponseClick = (r: MyResponseRow) => {
    const raw = myDoubts.find((d) => d.id === r.doubtId);
    if (raw) {
      const mapped: Doubt = {
        id: raw.id,
        title: raw.title,
        description: raw.description,
        subject: raw.subject,
        topic: raw.topic || "",
        category: (raw.category as any) || "Concept",
        studentName: raw.author?.name || header.name,
        studentAvatar: raw.author?.avatar || header.avatarText,
        studentJobTitle: raw.author?.jobTitle || header.jobTitle || "",
        studentIndustry: raw.author?.industry || header.industry || "",
        semester: undefined,
        timestamp: relativeTimeFromIso(raw.timestamp),
        status: toUiStatus(raw.status),
        responseCount: Number(raw.responseCount || 0),
        imageUrl: raw.imageUrl || undefined,
        isAnonymous: false,
        collaborativeAnswer: undefined,
      };
      onSelectDoubt(mapped);
    } else {
      onSelectDoubt({
        id: r.doubtId,
        title: "Doubt",
        description: "",
        subject: "",
        topic: "",
        category: "Concept" as any,
        studentName: header.name,
        studentAvatar: header.avatarText,
        studentJobTitle: "",
        studentIndustry: "",
        semester: undefined,
        timestamp: "",
        status: "unanswered",
        responseCount: 0,
        isAnonymous: false,
        collaborativeAnswer: undefined,
      });
    }
  };

  const saveProfile = async () => {
    try {
      const updated = await api<Me>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: editName,
          jobTitle: editJobTitle,
          industry: editIndustry,
        }),
      });
      setMe(updated);
      setIsEditing(false);
    } catch (e: any) {
      console.error("Profile update failed:", e);
      if (e?.statusCode === 401) {
        try {
          onLogout?.();
        } finally {
          logout();
        }
      }
    }
  };

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen app-canvas">
      <div className="page-shell max-w-5xl space-y-6">

        {/* ─── Professional Profile Header ─── */}
        <Card className="surface-card overflow-hidden border border-border/80 bg-card shadow-sm card-3d">
          <CardContent className="relative pt-8 pb-6 px-6">
            <div className="relative z-10 flex flex-col sm:flex-row items-start gap-5">
              <div className="relative shrink-0">
                <Avatar className="w-24 h-24 cursor-pointer ring-4 ring-card shadow-xl" onClick={triggerAvatarPick}>
                  {header.avatarUrl ? <AvatarImage src={header.avatarUrl} alt={header.name} /> : null}
                  <AvatarFallback className="bg-gradient-to-br from-blue-500 to-blue-600 text-white text-2xl font-bold">
                    {header.avatarText}
                  </AvatarFallback>
                </Avatar>
                <button
                  type="button"
                  onClick={triggerAvatarPick}
                  className="absolute bottom-0 right-0 rounded-full bg-card shadow-md p-1.5 border border-border text-primary hover:text-primary/80 hover:bg-muted transition-colors"
                  title="Change photo"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
                <input ref={avatarFileRef} type="file" accept="image/*" className="hidden" onChange={onAvatarFileSelected} />
                {isUploadingAvatar && (
                  <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 pt-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="text-2xl font-bold text-foreground tracking-tight">{header.name}</h1>
                    <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{header.email}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="outline" size="sm" className="gap-1.5 border-blue-200 hover:bg-blue-50" onClick={() => onNavigate("bookmarks")}>
                      <Bookmark className="w-3.5 h-3.5" />
                      Bookmarks
                    </Button>
                    <Button variant="outline" size="sm" className="gap-1.5 border-blue-200 hover:bg-blue-50" onClick={() => setIsEditing(true)}>
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5"
                      onClick={() => { try { onLogout?.(); } finally { logout(); } }}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Logout
                    </Button>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 mt-3">
                  <Badge className={`gap-1 font-medium ${
                    isFacultyOrTA
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                      : "bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                  }`}>
                    {isFacultyOrTA ? <GraduationCap className="w-3 h-3" /> : <UserIcon className="w-3 h-3" />}
                    <span className="capitalize">{String(header.role).toLowerCase()}</span>
                  </Badge>
                  {header.jobTitle && (
                    <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 gap-1">
                      <Briefcase className="w-3 h-3" />
                      {header.jobTitle}
                    </Badge>
                  )}
                  {header.industry && (
                    <Badge variant="outline" className="gap-1">
                      <BookOpen className="w-3 h-3" />
                      {header.industry}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground flex items-center gap-1 ml-1">
                    <Calendar className="w-3 h-3" />
                    {loading ? "Loading..." : "Active"}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ─── Edit Profile Dialog ─── */}
        <Dialog open={isEditing} onOpenChange={setIsEditing}>
          <DialogContent className="sm:max-w-[520px]">
            <DialogHeader>
              <DialogTitle>Edit Profile</DialogTitle>
              <DialogDescription>Update your details used across the platform.</DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <div className="flex items-center justify-center">
                <div className="relative">
                  <Avatar className="w-24 h-24 cursor-pointer" onClick={triggerAvatarPick}>
                    {header.avatarUrl ? <AvatarImage src={header.avatarUrl} alt={header.name} /> : null}
                    <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-semibold">
                      {header.avatarText}
                    </AvatarFallback>
                  </Avatar>
                  <button
                    type="button"
                    onClick={triggerAvatarPick}
                    className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Click to change photo
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Full Name *</label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Email *</label>
                <Input value={header.email} disabled />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Department</label>
                <Input value={editIndustry} onChange={(e) => setEditIndustry(e.target.value)} placeholder="Department / Industry" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Subjects (comma-separated)</label>
                <Input value={editJobTitle} onChange={(e) => setEditJobTitle(e.target.value)} placeholder="Subjects" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setIsEditing(false)}>Cancel</Button>
                <Button onClick={async () => { await saveProfile(); setIsEditing(false); }}>
                  <Save className="w-4 h-4 mr-1" />
                  Save Changes
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* ─── Stats Overview ─── */}
        <div className={`grid gap-4 ${isFacultyOrTA ? "grid-cols-2" : "grid-cols-3"}`}>
          {statCards.map((stat, i) => {
            const Icon = stat.icon;
            const facultyThemes = [
              { bg: "from-blue-50 to-blue-50/50", border: "border-blue-100 dark:border-blue-800/40", icon: "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400" },
              { bg: "from-blue-50/80 to-cyan-50/50", border: "border-blue-100 dark:border-blue-800/40", icon: "bg-cyan-100 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400" },
            ];
            const studentThemes = [
              { bg: "from-blue-50 to-blue-50/50", border: "border-blue-100 dark:border-blue-800/40", icon: "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400" },
              { bg: "from-emerald-50 to-emerald-50/50", border: "border-emerald-100 dark:border-emerald-800/40", icon: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400" },
              { bg: "from-indigo-50/80 to-sky-50/50", border: "border-indigo-100 dark:border-indigo-800/40", icon: "bg-sky-100 dark:bg-sky-900/30 text-sky-600 dark:text-sky-400" },
            ];
            const themes = isFacultyOrTA ? facultyThemes : studentThemes;
            const t = themes[i % themes.length];
            return (
              <Card key={i} className={`bg-gradient-to-br ${t.bg} ${t.border} border overflow-hidden hover-lift transition-all duration-300 animate-fade-in-up`} style={{ animationDelay: `${i * 100}ms` }}>
                <CardContent className="pt-5 pb-5">
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`p-2 rounded-xl ${t.icon}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-sm font-medium text-muted-foreground">{stat.label}</span>
                  </div>
                  <p className="text-4xl font-extrabold text-foreground tracking-tight animate-count-up">{stat.value}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* ─── Content Tabs ─── */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className={`w-full grid bg-muted/50 rounded-xl p-1 overflow-x-auto ${isFacultyOrTA ? "grid-cols-3" : "grid-cols-4"}`}>
            <TabsTrigger value="my-doubts" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg font-medium">
              {isFacultyOrTA ? <CheckCircle2 className="w-4 h-4 mr-1.5" /> : <MessageCircleQuestion className="w-4 h-4 mr-1.5" />}
              {isFacultyOrTA ? "Resolved Doubts" : "My Doubts"}
            </TabsTrigger>
            <TabsTrigger value="my-responses" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg font-medium">
              <TrendingUp className="w-4 h-4 mr-1.5" />
              My Responses
            </TabsTrigger>
            {!isFacultyOrTA && (
              <TabsTrigger value="quiz-stats" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg font-medium">
                <Award className="w-4 h-4 mr-1.5" />
                Quiz Stats
              </TabsTrigger>
            )}
            <TabsTrigger value="subjects" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-lg font-medium">
              <BookOpen className="w-4 h-4 mr-1.5" />
              Subjects
            </TabsTrigger>
          </TabsList>

          {/* ── My Doubts / Resolved Doubts Tab ── */}
          <TabsContent value="my-doubts" className="mt-6">
            <Card className="surface-card bg-card border-0 shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-lg font-semibold text-foreground">{isFacultyOrTA ? "Resolved Doubts" : "Your Doubts"}</h3>
                  {!loading && (isFacultyOrTA ? mappedResolvedDoubts : mappedDoubts).length > 0 && (
                    <Badge variant="secondary" className="font-normal">{(isFacultyOrTA ? mappedResolvedDoubts : mappedDoubts).length} total</Badge>
                  )}
                </div>

                {loading ? (
                  <div className="flex flex-col items-center gap-3 py-12">
                    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm text-muted-foreground">{isFacultyOrTA ? "Loading resolved doubts..." : "Loading your doubts..."}</span>
                  </div>
                ) : (isFacultyOrTA ? mappedResolvedDoubts : mappedDoubts).length === 0 ? (
                  <div className="text-center py-14">
                    <div className="w-16 h-16 bg-muted/50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      {isFacultyOrTA ? <CheckCircle2 className="w-8 h-8 text-muted-foreground/50" /> : <MessageCircleQuestion className="w-8 h-8 text-muted-foreground/50" />}
                    </div>
                    <p className="text-foreground font-semibold">{isFacultyOrTA ? "No resolved doubts yet" : "No doubts posted yet"}</p>
                    <p className="text-sm text-muted-foreground mt-1">{isFacultyOrTA ? "Doubts you've helped resolve will appear here." : "Your questions will appear here once you post them."}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(isFacultyOrTA ? mappedResolvedDoubts : mappedDoubts).slice(0, 10).map((doubt) => (
                      <div
                        key={doubt.id}
                        className="p-4 border border-border rounded-xl hover:bg-accent/50 hover:border-primary/30 cursor-pointer transition-all duration-200 group"
                        onClick={() => onSelectDoubt(doubt)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-1">{doubt.title}</h4>
                              <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            </div>
                            {doubt.description && (
                              <p className="text-sm text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">{doubt.description}</p>
                            )}
                            <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                              <Badge variant="secondary" className="text-xs font-normal">{doubt.subject}</Badge>
                              {doubt.topic ? <Badge variant="outline" className="text-xs font-normal">{doubt.topic}</Badge> : null}
                              <Separator orientation="vertical" className="h-3" />
                              <span className="text-xs text-muted-foreground">{doubt.responseCount} {doubt.responseCount === 1 ? "response" : "responses"}</span>
                              <span className="text-xs text-muted-foreground">· {doubt.timestamp}</span>
                            </div>
                          </div>
                          <Badge
                            variant="outline"
                            className={`shrink-0 capitalize text-xs ${
                              doubt.status === "resolved"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                                : doubt.status === "answered"
                                ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                                : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                            }`}
                          >
                            {doubt.status === "resolved" && <CheckCircle2 className="w-3 h-3 mr-1" />}
                            {doubt.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── My Responses Tab ── */}
          <TabsContent value="my-responses" className="mt-6">
            <Card className="surface-card bg-card border-0 shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-lg font-semibold text-foreground">Your Responses</h3>
                  {!loading && myResponses.length > 0 && (
                    <Badge variant="secondary" className="font-normal">{myResponses.length} total</Badge>
                  )}
                </div>

                {loading ? (
                  <div className="flex flex-col items-center gap-3 py-12">
                    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm text-muted-foreground">Loading your responses...</span>
                  </div>
                ) : myResponses.length === 0 ? (
                  <div className="text-center py-14">
                    <div className="w-16 h-16 bg-muted/50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <TrendingUp className="w-8 h-8 text-muted-foreground/50" />
                    </div>
                    <p className="text-foreground font-semibold">No responses yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Your contributions will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myResponses.slice(0, 10).map((r) => {
                      const linkedDoubt = mappedDoubts.find((d) => d.id === r.doubtId);
                      return (
                        <div
                          key={r.id}
                          className="p-4 border border-border rounded-xl hover:bg-accent/50 hover:border-primary/30 cursor-pointer transition-all duration-200 group"
                          onClick={() => handleResponseClick(r)}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              {linkedDoubt ? (
                                <div className="flex items-center gap-1.5 mb-2 text-xs text-primary font-medium">
                                  <ExternalLink className="w-3 h-3" />
                                  <span className="line-clamp-1">Re: {linkedDoubt.title}</span>
                                  <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 mb-2 text-xs text-muted-foreground">
                                  <ExternalLink className="w-3 h-3" />
                                  <span>View original doubt</span>
                                  <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                              )}
                              <p className="text-foreground leading-relaxed line-clamp-3">{r.content}</p>
                              <div className="flex items-center gap-3 mt-3 text-xs">
                                <span className="text-muted-foreground">{relativeTimeFromIso(r.timestamp)}</span>
                                <Separator orientation="vertical" className="h-3" />
                                <span className="text-foreground/70 flex items-center gap-1">
                                  <ThumbsUp className="w-3 h-3" />
                                  {Number(r.likes || 0)}
                                </span>
                                <span className="text-foreground/70 flex items-center gap-1">
                                  <Award className="w-3 h-3" />
                                  {Number(r.helpfulCount || 0)} helpful
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1.5 shrink-0">
                              {r.isFacultyVerified && (
                                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 text-xs gap-1">
                                  <CheckCircle2 className="w-3 h-3" />Verified
                                </Badge>
                              )}
                              {r.isResolved && (
                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-xs gap-1">
                                  <CheckCircle2 className="w-3 h-3" />Resolved
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Quiz Stats Tab (students only) ── */}
          {!isFacultyOrTA && (
            <TabsContent value="quiz-stats" className="mt-6">
              <QuizHistorySection results={quizResults} loading={quizLoading} />
            </TabsContent>
          )}

          {/* ── Subjects Tab ── */}
          <TabsContent value="subjects" className="mt-6">
            <Card className="border-0 shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">{isFacultyOrTA ? "Subjects I Teach" : "My Enrolled Subjects"}</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {isFacultyOrTA
                        ? "Select the subjects you will handle. You will only see doubts from these subjects."
                        : "Your enrolled courses. Contact admin to change enrollments."}
                    </p>
                  </div>

                  {isFacultyOrTA && (
                    <Button
                      variant="default"
                      disabled={savingSubjects}
                      onClick={async () => {
                        try {
                          setSavingSubjects(true);
                          const res = await api<MySubjectsResponse>("/subjects/me", {
                            method: "PUT",
                            body: JSON.stringify({ subjectIds: subjectIdsDraft }),
                          });
                          const mine = Array.isArray(res?.subjects) ? res.subjects : [];
                          setMySubjects(mine);
                          setSubjectIdsDraft(mine.map((x) => Number(x.id)).filter((x) => Number.isFinite(x)));
                          toast({ title: "Subjects updated" });
                        } catch (e: any) {
                          toast({
                            title: "Failed to update subjects",
                            description: e?.message || "Please try again",
                            variant: "destructive",
                          });
                        } finally {
                          setSavingSubjects(false);
                        }
                      }}
                    >
                      <Save className="w-4 h-4 mr-1.5" />
                      {savingSubjects ? "Saving..." : "Save Changes"}
                    </Button>
                  )}
                </div>

                {/* My enrolled/teaching subjects summary */}
                {mySubjects.length > 0 && (
                  <div className="mt-4 flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {isFacultyOrTA ? "Currently Teaching:" : "Enrolled In:"}
                    </span>
                    {mySubjects.map((s) => (
                      <Badge key={s.id} className={`text-xs ${
                        isFacultyOrTA
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                          : "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                      }`}>
                        {s.code && <span className="font-bold mr-1">{s.code}</span>}
                        {s.name}
                      </Badge>
                    ))}
                  </div>
                )}

                <Separator className="my-5" />

                <div>
                  <h4 className="text-sm font-medium text-foreground mb-3">
                    {isFacultyOrTA ? "All Available Subjects" : "All Subjects"}
                  </h4>
                  {allSubjects.length === 0 ? (
                    <div className="text-center py-10">
                      <div className="w-14 h-14 bg-muted/50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                        <BookOpen className="w-7 h-7 text-muted-foreground/50" />
                      </div>
                      <p className="text-foreground font-medium">No subjects available</p>
                      <p className="text-sm text-muted-foreground mt-1">Subjects will appear once they are configured by the admin.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {allSubjects.map((s) => {
                        const checked = subjectIdsDraft.includes(Number(s.id));
                        const readOnly = !isFacultyOrTA;
                        const isEnrolled = mySubjects.some((ms) => Number(ms.id) === Number(s.id));
                        return (
                          <div
                            key={s.id}
                            className={`flex items-center gap-3 rounded-xl border p-4 transition-all duration-200 ${
                              checked
                                ? isFacultyOrTA
                                  ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20"
                                  : "border-blue-300 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/20"
                                : "border-border hover:border-muted-foreground/20"
                            } ${readOnly ? "" : "hover:shadow-sm cursor-pointer"}`}
                            onClick={readOnly ? undefined : () => {
                              const id = Number(s.id);
                              setSubjectIdsDraft((prev) => {
                                const set = new Set(prev);
                                if (set.has(id)) set.delete(id);
                                else set.add(id);
                                return Array.from(set);
                              });
                            }}
                          >
                            {!readOnly && (
                              <input
                                type="checkbox"
                                checked={checked}
                                readOnly
                                className="w-4 h-4 rounded accent-primary pointer-events-none"
                              />
                            )}
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${
                              checked
                                ? isFacultyOrTA
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                  : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                                : "bg-muted text-muted-foreground"
                            }`}>
                              {s.code || s.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-foreground truncate">{s.name}</p>
                              {s.code && <p className="text-xs text-muted-foreground">Code: {s.code}</p>}
                            </div>
                            {isEnrolled && readOnly && (
                              <Badge variant="outline" className="text-xs shrink-0 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                <CheckCircle2 className="w-3 h-3 mr-1" />Enrolled
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {!isFacultyOrTA && mySubjects.length === 0 && allSubjects.length > 0 && (
                  <p className="text-sm text-muted-foreground mt-4">
                    You are not enrolled in any subjects yet. Contact your admin for enrollment.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </motion.div>
  );
}
