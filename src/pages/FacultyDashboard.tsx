import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { pageVariants, pageTransition, staggerContainer, staggerItem } from "@/lib/design-system/animations";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import type { MouseEvent } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  Clock,
  CheckCircle,
  BookmarkPlus,
  Eye,
  Search,
  X,
  Sparkles,
  MessageCircle,
  BookOpen,
  BarChart3,
} from "lucide-react";

import FacultyResponseView from "@/components/FacultyResponseView";
import BulkActionsBar from "@/components/BulkActionsBar";
import ImagePreviewModal from "@/components/ImagePreviewModal";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

import { Doubt } from "@/data/mockData";
import { cn } from "@/lib/utils";
import { useFacultyActivities } from "@/hooks/useFacultyActivities";
import { useDoubts } from "@/hooks/useDoubts";
import { toPublicFileUrl } from "@/lib/fileUrl";

interface FacultyDashboardProps {
  onNavigate: (page: string) => void;
  onLogout?: () => void;
}

const STATUS_ALL = "Status";
const STATUS_FAQ = "faq";

const getStatusLabel = (status: string) => {
  if (status === STATUS_ALL) return "All";
  if (status === STATUS_FAQ) return "FAQ";
  return status.charAt(0).toUpperCase() + status.slice(1);
};

type Role = "student" | "faculty" | "admin" | "ta" | string;

function getLoggedInRole(): Role {
  try {
    const raw = localStorage.getItem("wilp_user");
    if (!raw) return "student";
    const user = JSON.parse(raw);
    return (user?.role || "student").toLowerCase();
  } catch {
    return "student";
  }
}

function getLoggedInEmail(): string | null {
  try {
    const raw = localStorage.getItem("wilp_user");
    if (!raw) return null;
    const user = JSON.parse(raw);
    return user?.email ? String(user.email).toLowerCase() : null;
  } catch {
    return null;
  }
}

const FacultyDashboard = ({ onNavigate, onLogout }: FacultyDashboardProps) => {
  // ----------------------------
  // ✅ Hooks MUST be unconditional
  // ----------------------------
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);
  const [selectedDoubts, setSelectedDoubts] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState("faculty-dashboard");

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("Subjects");

  // NOTE: we also support a special value "Status" meaning "all statuses"
  const [selectedStatus, setSelectedStatus] = useState<string>(STATUS_ALL);

  const [selectedSemester, setSelectedSemester] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "pending">("newest");

  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // pagination (MUST be above any conditional returns)
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  const role = getLoggedInRole();
  const email = getLoggedInEmail();

  const { getMockFormatDoubts, loading: doubtsLoading, updateDoubt } =
    useDoubts() as any;

  const mockFormatDoubts: Doubt[] = useMemo(
    () => getMockFormatDoubts(),
    [getMockFormatDoubts],
  );

  const { addActivity } = useFacultyActivities();

  const isFaculty =
    role === "faculty" ||
    role === "admin" ||
    role === "ta" ||
    role === "mentor" ||
    role === "moderator";

  const pendingDoubts = mockFormatDoubts.filter((d) => d.status === "unanswered");
  const resolvedDoubts = mockFormatDoubts.filter((d) => d.status === "resolved");

  const subjects = [
    "Subjects",
    "Mathematics",
    "Communications",
  ];

  // ✅ Include "Status" as ALL
  const statuses = [STATUS_ALL, "unanswered", "answered", "resolved", STATUS_FAQ] as const;

  const sortOptions = [
    { value: "newest" as const, label: "Recent" },
    { value: "pending" as const, label: "Pending" },
  ];

  const filteredDoubts = useMemo(() => {
    const list = mockFormatDoubts
      .filter((doubt: any) => {
        const subjectMatch =
          selectedSubject === "Subjects" || doubt.subject === selectedSubject;

        // ✅ "Status" means show all
        const statusMatch =
          selectedStatus === STATUS_ALL
            ? true
            : selectedStatus === STATUS_FAQ
            ? Boolean((doubt as any).isFaq)
            : doubt.status === selectedStatus;

        const semesterMatch =
          selectedSemester === "" || doubt.semester === selectedSemester;

        const searchLower = searchQuery.toLowerCase();
        const searchMatch =
          searchQuery === "" ||
          String(doubt.title || "").toLowerCase().includes(searchLower) ||
          String(doubt.description || "").toLowerCase().includes(searchLower) ||
          String(doubt.studentName || "").toLowerCase().includes(searchLower);

        return subjectMatch && statusMatch && semesterMatch && searchMatch;
      })
      .sort((a: any, b: any) => {
        if (sortBy === "pending") {
          const aP = a.status !== "resolved" ? 1 : 0;
          const bP = b.status !== "resolved" ? 1 : 0;
          if (aP !== bP) return bP - aP;
        }

        const aT = new Date(a.createdAtIso || a.updatedAtIso || 0).getTime();
        const bT = new Date(b.createdAtIso || b.updatedAtIso || 0).getTime();
        return bT - aT;
      });

    return list as Doubt[];
  }, [
    mockFormatDoubts,
    selectedSubject,
    selectedStatus,
    selectedSemester,
    searchQuery,
    sortBy,
  ]);

  const visibleDoubts = filteredDoubts;

  const pageCount = Math.max(1, Math.ceil(visibleDoubts.length / PAGE_SIZE));
  const pagedDoubts = useMemo(() => {
    const safePage = Math.min(Math.max(page, 1), pageCount);
    const start = (safePage - 1) * PAGE_SIZE;
    return visibleDoubts.slice(start, start + PAGE_SIZE);
  }, [visibleDoubts, page, pageCount]);

  // reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [selectedSubject, selectedStatus, selectedSemester, searchQuery, sortBy]);

  const hasActiveFilters =
    selectedSubject !== "Subjects" ||
    selectedStatus !== STATUS_ALL ||
    selectedSemester !== "" ||
    searchQuery !== "" ||
    sortBy !== "newest";

  const clearFilters = () => {
    setSelectedSubject("Subjects");
    setSelectedStatus(STATUS_ALL);
    setSelectedSemester("");
    setSearchQuery("");
    setSortBy("newest");
    setPage(1);
  };

  const clearSelection = () => setSelectedDoubts(new Set());

  const handleBulkResolve = async () => {
    for (const id of selectedDoubts) {
      await updateDoubt(id, { status: "resolved" });
      const doubt = mockFormatDoubts.find((d) => d.id === id);
      if (doubt) await addActivity("resolved", doubt.title, id);
    }
    clearSelection();
  };

  const handleBulkAssign = async (_taId: string, taName: string) => {
    for (const id of selectedDoubts) {
      const doubt = mockFormatDoubts.find((d) => d.id === id);
      if (doubt) await addActivity("assigned", `${doubt.title} to ${taName}`, id);
    }
    clearSelection();
  };

  const handleBulkVerify = async () => {
    for (const id of selectedDoubts) {
      const doubt = mockFormatDoubts.find((d) => d.id === id);
      if (doubt) await addActivity("verified", doubt.title, id);
    }
    clearSelection();
  };

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    if (tab !== "faculty-dashboard") onNavigate(tab);
  };

  // ✅ Access gate AFTER hooks (fixes your crash)
  if (!isFaculty) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center">
            <AlertTriangle className="w-16 h-16 mx-auto mb-4 text-warning" />
            <h2 className="text-xl font-bold mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-4">
              This page is only accessible to faculty and teaching assistants.
            </p>
            <Button onClick={() => onNavigate("home")}>Return to Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (selectedDoubt) {
    return (
      <div className="min-h-screen bg-background">
        <FacultyResponseView
          doubt={selectedDoubt}
          onBack={() => setSelectedDoubt(null)}
        />
      </div>
    );
  }

  const handleMarkFaq = async (e: MouseEvent, doubt: any) => {
    e.stopPropagation();

    const next = !doubt.isFaq;

    await updateDoubt(doubt.id, {
      is_faq: next,
      faq_marked_by: email || "faculty",
      faq_marked_at: next ? new Date().toISOString() : null,
    });

    await addActivity(
      "verified",
      `${next ? "Marked FAQ" : "Unmarked FAQ"}: ${doubt.title}`,
      doubt.id,
    );
  };

  const answeredDoubts = mockFormatDoubts.filter((d) => d.status === "answered");
  const facultyName = (() => { try { const u = JSON.parse(localStorage.getItem("wilp_user") || "{}"); return u?.name || "Faculty"; } catch { return "Faculty"; } })();

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen app-canvas bg-gradient-to-b from-slate-50/50 via-background to-background">
      {/* Hero Section - matching student Home */}
      <div className="relative overflow-hidden border-b border-border/40 bg-gradient-to-br from-primary/5 via-background to-background">

        <div className="relative max-w-7xl mx-auto px-6 pt-8 pb-6">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
            <div className="animate-fade-in-up">
              <p className="text-sm font-medium text-blue-600/80 mb-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Faculty Dashboard
              </p>
              <h1 className="text-3xl md:text-4xl font-bold text-foreground tracking-tight">
                Hey, <span className="text-gradient-blue">{facultyName}</span>
              </h1>
            </div>
            <div className="flex gap-3 animate-fade-in-up" style={{ animationDelay: "100ms" }}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate("faculty-assessments")}
                className="gap-2 hover-lift border-blue-200 hover:bg-blue-50 hover:border-blue-300 transition-all duration-300"
              >
                <BarChart3 className="w-4 h-4 text-blue-500" />
                Student Results
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate("faculty-knowledge-base")}
                className="gap-2 hover-lift border-blue-200 hover:bg-blue-50 hover:border-blue-300 transition-all duration-300"
              >
                <BookOpen className="w-4 h-4 text-blue-500" />
                Knowledge Base
              </Button>
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-fade-in-up" style={{ animationDelay: "150ms" }}>
            {[
              { label: "Total", value: doubtsLoading ? "..." : mockFormatDoubts.length, icon: BookOpen, color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-950/30", border: "border-blue-100/60" },
              { label: "Pending", value: doubtsLoading ? "..." : pendingDoubts.length, icon: Clock, color: "text-amber-600", bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-100/60" },
              { label: "Answered", value: doubtsLoading ? "..." : answeredDoubts.length, icon: MessageCircle, color: "text-indigo-500", bg: "bg-indigo-50 dark:bg-indigo-950/30", border: "border-indigo-100/60" },
              { label: "Resolved", value: doubtsLoading ? "..." : resolvedDoubts.length, icon: CheckCircle, color: "text-emerald-600", bg: "bg-emerald-50 dark:bg-emerald-950/30", border: "border-emerald-100/60" },
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className={`card-3d stat-glow bg-card/80 backdrop-blur-sm rounded-xl p-4 border ${stat.border} shadow-sm transition-all duration-300`}
                  style={{ animationDelay: `${150 + idx * 60}ms` }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{stat.label}</p>
                      <p className="text-2xl font-bold text-foreground mt-1">{stat.value}</p>
                    </div>
                    <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center transition-transform duration-300`}>
                      <Icon className={`w-5 h-5 ${stat.color}`} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="page-shell max-w-7xl py-6">
        {/* Search Bar */}
        <div className="flex gap-3 mb-6 animate-fade-in-up" style={{ animationDelay: "200ms" }}>
          <div className="relative flex-1 group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within:text-blue-500 transition-colors duration-300" />
            <Input
              type="text"
              placeholder="Search doubts by title, description, or student name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 h-12 text-base bg-card/80 backdrop-blur-sm border-border/60 rounded-xl shadow-sm focus:ring-2 focus:ring-primary/20 focus:border-primary/40 focus:shadow-md transition-all duration-300"
            />
          </div>
        </div>

        <div className="bg-card/80 backdrop-blur-sm border border-border/40 rounded-xl p-4 mb-6 shadow-sm animate-fade-in-up" style={{ animationDelay: "250ms" }}>
          <div className="flex flex-wrap items-center gap-4">
            <Select value={selectedSubject} onValueChange={setSelectedSubject}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Select subject" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((subject) => (
                  <SelectItem key={subject} value={subject}>
                    {subject}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((status) => (
                  <SelectItem key={status} value={status}>
                    {getStatusLabel(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={clearFilters}
                className="flex items-center space-x-1"
              >
                <X className="w-3 h-3" />
                <span>Clear Filters</span>
              </Button>
            )}

            <div className="flex items-center space-x-2 ml-auto">
              <span className="text-sm text-muted-foreground">Sort by:</span>
              {sortOptions.map((option) => (
                <Button
                  key={option.value}
                  variant={sortBy === option.value ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setSortBy(option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-5 animate-fade-in-up" style={{ animationDelay: "270ms" }}>
          {[
            { value: STATUS_ALL, count: mockFormatDoubts.length },
            { value: "unanswered", count: mockFormatDoubts.filter((d) => d.status === "unanswered").length },
            { value: "answered", count: mockFormatDoubts.filter((d) => d.status === "answered").length },
            { value: "resolved", count: mockFormatDoubts.filter((d) => d.status === "resolved").length },
            { value: STATUS_FAQ, count: mockFormatDoubts.filter((d: any) => Boolean(d.isFaq)).length },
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

        {/* Results count */}
        <div className="flex items-center justify-between mb-4 animate-fade-in-up" style={{ animationDelay: "280ms" }}>
          <p className="text-sm text-muted-foreground">
            {visibleDoubts.length} {visibleDoubts.length === 1 ? "doubt" : "doubts"} found
          </p>
        </div>

        {doubtsLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="rounded-2xl border border-border/40 bg-card/70 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Skeleton className="w-9 h-9 rounded-full" />
                    <div>
                      <Skeleton className="h-3 w-20 rounded mb-1" />
                      <Skeleton className="h-2.5 w-16 rounded" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-4 w-3/4 rounded mb-2" />
                <Skeleton className="h-3 w-full rounded mb-1.5" />
                <Skeleton className="h-3 w-5/6 rounded mb-3" />
                <Skeleton className="h-7 w-full rounded-lg" />
              </div>
            ))}
          </div>
        )}

        {!doubtsLoading && pagedDoubts.length === 0 && (
          <div className="text-center py-20 animate-fade-in-up">
            <div className="empty-state-shell p-10 max-w-md mx-auto shadow-sm">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-blue-50 flex items-center justify-center animate-bounce-in">
                <Search className="w-8 h-8 text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">No doubts found</h3>
              <p className="text-muted-foreground">
                {searchQuery ? "Try a different search term or filters" : "No student doubts to display yet"}
              </p>
            </div>
          </div>
        )}

        <div className="mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pagedDoubts.map((doubt: any, idx: number) => {
              const displayName = doubt.isAnonymous
                ? "Working Professional"
                : doubt.studentName;
              const displayAvatar = doubt.isAnonymous
                ? "WP"
                : doubt.studentAvatar;
              const displayJobTitle = doubt.isAnonymous ? "" : doubt.studentJobTitle;
              const displaySemester = doubt.isAnonymous
                ? ""
                : doubt.semester || "Sem 3";

              const attachmentUrl = toPublicFileUrl(doubt.imageUrl);

              // Resolve avatar image URL (same logic as DoubtCard)
              const avatarImageUrl = (() => {
                if (doubt.isAnonymous || !displayAvatar) return null;
                if (displayAvatar.startsWith("/") || displayAvatar.startsWith("http") || displayAvatar.includes("uploads/")) {
                  return toPublicFileUrl(displayAvatar) || null;
                }
                return null;
              })();

              const statusConfig = doubt.status === "resolved"
                ? { bg: "bg-success/10", text: "text-success", border: "border-success/20", icon: <CheckCircle className="w-3 h-3" />, label: "Resolved" }
                : doubt.status === "answered"
                ? { bg: "bg-primary/10", text: "text-primary", border: "border-primary/20", icon: <MessageCircle className="w-3 h-3" />, label: "Answered" }
                : { bg: "bg-warning/10", text: "text-warning", border: "border-warning/20", icon: <Clock className="w-3 h-3" />, label: "Unanswered" };

              return (
                <Card
                  key={doubt.id}
                  className="group cursor-pointer bg-card border border-border/30 rounded-2xl overflow-hidden transition-all duration-500 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-1 relative animate-slide-up"
                  style={{ animationDelay: `${idx * 50}ms` }}
                  onClick={() => setSelectedDoubt(doubt)}
                >
                  {/* Gradient accent bar on top */}
                  <div className={cn(
                    "absolute top-0 left-0 right-0 h-0.5 transition-all duration-500 opacity-0 group-hover:opacity-100",
                    doubt.status === "resolved"
                      ? "bg-gradient-to-r from-emerald-400 to-emerald-500"
                      : doubt.status === "answered"
                      ? "bg-gradient-to-r from-blue-400 to-indigo-500"
                      : "bg-gradient-to-r from-amber-400 to-orange-400"
                  )} />

                  <CardContent className="p-5">
                    {/* Header: Author + Status */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="w-9 h-9 shrink-0 ring-2 ring-white shadow-sm transition-transform duration-300 group-hover:scale-105">
                          {avatarImageUrl && (
                            <AvatarImage src={avatarImageUrl} alt={displayName} className="object-cover" />
                          )}
                          <AvatarFallback
                            className={cn(
                              "text-xs font-semibold",
                              doubt.isAnonymous
                                ? "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                                : "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400",
                            )}
                          >
                            {doubt.isAnonymous ? "WP" : (doubt.studentName?.[0]?.toUpperCase() || "S")}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 overflow-hidden">
                          <p className="text-sm font-medium text-foreground truncate leading-tight">
                            {displayName}
                          </p>
                          {(displayJobTitle || displaySemester) && (
                            <p className="text-xs text-muted-foreground/70 truncate leading-tight">
                              {[displayJobTitle, displaySemester].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground/70">{doubt.timestamp}</p>
                        </div>
                      </div>

                      <div className={cn("flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-300 shrink-0 whitespace-nowrap", statusConfig.bg, statusConfig.text, statusConfig.border)}>
                        {statusConfig.icon}
                        <span>{statusConfig.label}</span>
                      </div>
                    </div>

                    {/* Title */}
                    <h3 className="font-semibold text-foreground mb-1.5 line-clamp-2 group-hover:text-blue-600 transition-colors duration-300 leading-snug overflow-hidden break-words">
                      {doubt.title}
                    </h3>

                    {/* Description */}
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2 leading-relaxed overflow-hidden break-words">
                      {doubt.description}
                    </p>

                    {/* Meta Tags */}
                    <div className="flex flex-wrap items-center gap-1.5 mb-3">
                      <Badge variant="secondary" className="text-xs px-2 py-0.5 font-normal rounded-md bg-blue-50/80 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300 border-0 transition-colors duration-300 group-hover:bg-blue-100">
                        {doubt.subject}
                      </Badge>
                      <Badge variant="outline" className="text-xs px-2 py-0.5 font-normal rounded-md border-border/60">
                        {doubt.category}
                      </Badge>
                      {doubt.isFaq && (
                        <Badge className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 border-amber-200 rounded-md">
                          ⭐ FAQ
                        </Badge>
                      )}
                      {attachmentUrl && (
                        <Badge
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewImage(attachmentUrl);
                          }}
                          className="text-xs px-2 py-0.5 cursor-pointer hover:bg-muted transition-colors duration-200 rounded-md gap-1"
                        >
                          📎 Attachment
                        </Badge>
                      )}
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center gap-2 pt-3 border-t border-border/30">
                      <Button
                        size="sm"
                        className="flex-1 gap-1.5 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDoubt(doubt);
                        }}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </Button>

                      <Button
                        size="sm"
                        variant={doubt.isFaq ? "default" : "outline"}
                        className={cn("flex-1 gap-1.5", !doubt.isFaq && "border-blue-200 hover:bg-blue-50 hover:border-blue-300 transition-all duration-300")}
                        onClick={(e) => handleMarkFaq(e, doubt)}
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        {doubt.isFaq ? "Unmark FAQ" : "Mark FAQ"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
          {!doubtsLoading && visibleDoubts.length > 0 && pageCount > 1 && (
            <div className="flex items-center justify-center gap-2 py-10">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="rounded-lg"
              >
                Previous
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(pageCount, 7) }).map((_, i) => {
                  const p = i + 1;
                  return (
                    <Button
                      key={p}
                      variant={page === p ? "default" : "ghost"}
                      size="sm"
                      onClick={() => setPage(p)}
                      className="w-9 h-9 rounded-lg"
                    >
                      {p}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                disabled={page >= pageCount}
                className="rounded-lg"
              >
                Next
              </Button>
            </div>
          )}
        </div>

        <BulkActionsBar
          selectedCount={selectedDoubts.size}
          onClearSelection={clearSelection}
          onBulkResolve={handleBulkResolve}
          onBulkAssign={handleBulkAssign}
          onBulkVerify={handleBulkVerify}
        />

        {previewImage && (
          <ImagePreviewModal
            imageUrl={previewImage}
            isOpen={!!previewImage}
            onClose={() => setPreviewImage(null)}
            alt="Doubt attachment"
          />
        )}
      </div>

    </motion.div>
  );
};

export default FacultyDashboard;