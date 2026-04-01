import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";

import DevModeSwitch from "@/components/DevModeSwitch";
import StudentShell from "@/components/student/StudentShell";
import FacultyShell from "@/components/layout/FacultyShell";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

// Lazy-loaded pages — each becomes its own chunk
const Home = lazy(() => import("@/pages/Home"));
const Responses = lazy(() => import("@/pages/Responses"));
const Profile = lazy(() => import("@/pages/Profile"));
const AIChat = lazy(() => import("@/pages/AIChat"));
const PeerGroups = lazy(() => import("@/pages/PeerGroups"));
const Feedback = lazy(() => import("@/pages/Feedback"));
const FacultyDashboard = lazy(() => import("@/pages/FacultyDashboard"));
const Login = lazy(() => import("@/pages/Login"));
const AdminSubjects = lazy(() => import("@/pages/AdminSubjects"));
const AssessmentV2 = lazy(() => import("@/pages/AssessmentV2"));
const FacultyAssessments = lazy(() => import("@/pages/FacultyAssessments"));
const Discussions = lazy(() => import("@/pages/discussions"));
const FacultyKnowledgeBase = lazy(() => import("@/components/FacultyKnowledgeBase"));
const WorkspaceSelector = lazy(() => import("@/pages/WorkspaceSelector"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const BookmarksPage = lazy(() => import("@/pages/Bookmarks"));
const StudentKnowledgeBase = lazy(() => import("@/pages/StudentKnowledgeBase"));

import { Doubt } from "@/data/mockData";
import { useAuth } from "@/auth/AuthContext";
import { useTokenFromUrl } from "@/auth/useTokenFromUrl";
import { api, getToken } from "@/lib/api";
import { toMockDoubtFormat, type DbDoubt } from "@/hooks/useDoubts";

const queryClient = new QueryClient();

type Role = "student" | "faculty" | "admin" | "ta";
type AssessmentSubview = "self" | "faculty" | "history" | "leaderboard";

type NavigateOptions = {
  replace?: boolean;
  keepSelectedDoubt?: boolean;
  doubtId?: string;
  assessmentTab?: AssessmentSubview;
  returnTo?: string;
  returnAssessmentTab?: AssessmentSubview;
  refreshAI?: boolean;
};

type AppRouteState = {
  app: "wilp-nexus";
  page: string;
  doubtId?: string;
  assessmentTab?: AssessmentSubview;
  returnTo?: string;
  returnAssessmentTab?: AssessmentSubview;
};

const APP_HISTORY_KEY = "wilp-nexus";
const DEFAULT_PAGE = "ai-chat";

const VALID_PAGES = new Set([
  "admin",
  "ask",
  "ai-chat",
  "peer-groups",
  "leaderboard",
  "bookmarks",
  "feedback",
  "assessment",
  "faculty-assessments",
  "discussions",
  "notifications",
  "faculty-knowledge-base",
  "student-knowledge-base",
  "responses",
  "profile",
  "faculty-dashboard",
  "my-queue",
  "home",
]);

function normalizePage(input: string | null | undefined): string {
  const candidate = String(input || DEFAULT_PAGE).trim();
  return VALID_PAGES.has(candidate) ? candidate : DEFAULT_PAGE;
}

function normalizeAssessmentTab(input: string | null | undefined): AssessmentSubview | undefined {
  const value = String(input || "").trim().toLowerCase();
  if (value === "self") return "self";
  if (value === "faculty") return "faculty";
  if (value === "history") return "history";
  if (value === "leaderboard") return "leaderboard";
  return undefined;
}

function parseHashRoute(): Partial<AppRouteState> {
  const rawHash = String(window.location.hash || "");
  const normalizedHash = rawHash.startsWith("#/")
    ? rawHash.slice(2)
    : rawHash.startsWith("#")
      ? rawHash.slice(1)
      : "";

  const [rawPage, rawQuery = ""] = normalizedHash.split("?");
  const params = new URLSearchParams(rawQuery);

  return {
    page: normalizePage(rawPage || DEFAULT_PAGE),
    doubtId: params.get("doubt") || undefined,
    assessmentTab: normalizeAssessmentTab(params.get("view")),
  };
}

function buildHash(route: AppRouteState): string {
  const params = new URLSearchParams();

  if (route.page === "assessment" && route.assessmentTab && route.assessmentTab !== "self") {
    params.set("view", route.assessmentTab);
  }

  if (route.page === "responses" && route.doubtId) {
    params.set("doubt", route.doubtId);
  }

  const query = params.toString();
  return `#/${route.page}${query ? `?${query}` : ""}`;
}

function normalizeRole(input: any): Role {
  const r = String(input || "student").toLowerCase();
  if (r === "faculty") return "faculty";
  if (r === "admin") return "admin";
  if (r === "ta") return "ta";
  return "student";
}

function isFacultyLike(role: Role) {
  return role === "faculty" || role === "admin" || role === "ta";
}

const App = () => {
  // ✅ 1) capture token if present in URL
  useTokenFromUrl();

  const { user, loading, loginDemo, logout, refreshMe } = useAuth();

  const [activeTab, setActiveTab] = useState(DEFAULT_PAGE);
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);
  const [selectedWorkspace, setSelectedWorkspace] = useState<'mathematics' | 'communication' | null>(null);
  const [assessmentTabHint, setAssessmentTabHint] = useState<AssessmentSubview>("self");
  const [aiChatSessionKey, setAiChatSessionKey] = useState(0);

  const userRole: Role = normalizeRole(user?.role);
  const isLoggedIn = !!user;

  /**
   * ✅ 2) if token exists but AuthContext user is not loaded yet,
   * fetch /auth/me once (requires refreshMe in AuthContext).
   *
   * If you DON'T have refreshMe, see Part A3 below.
   */
  useEffect(() => {
    const token = getToken();
    if (!loading && token && !user && typeof refreshMe === "function") {
      refreshMe().catch((e: any) => console.error("refreshMe failed:", e));
    }
  }, [loading, user, refreshMe]);

  const writeRouteToHistory = useCallback((route: AppRouteState, replace = false) => {
    const nextHash = buildHash(route);
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
    const method = replace ? "replaceState" : "pushState";
    window.history[method](route, "", nextUrl);
  }, []);

  const applyNavigationState = useCallback((page: string, options: NavigateOptions = {}) => {
    const targetPage = normalizePage(page);

    if (targetPage !== "responses" && !options.keepSelectedDoubt) {
      setSelectedDoubt(null);
    }

    if (targetPage === "assessment") {
      setAssessmentTabHint(options.assessmentTab || "self");
    }

    if (targetPage === "ai-chat" && options.refreshAI !== false) {
      setAiChatSessionKey((prev) => prev + 1);
    }

    setActiveTab(targetPage);
  }, []);

  const handleNavigate = useCallback((page: string, options: NavigateOptions = {}) => {
    const targetPage = normalizePage(page);
    const normalizedAssessmentTab = targetPage === "assessment"
      ? (options.assessmentTab || "self")
      : undefined;

    const resolvedDoubtId = targetPage === "responses"
      ? options.doubtId || selectedDoubt?.id || undefined
      : undefined;

    applyNavigationState(targetPage, {
      ...options,
      assessmentTab: normalizedAssessmentTab,
    });

    writeRouteToHistory({
      app: APP_HISTORY_KEY,
      page: targetPage,
      doubtId: resolvedDoubtId,
      assessmentTab: normalizedAssessmentTab,
    }, Boolean(options.replace));
  }, [applyNavigationState, selectedDoubt?.id, writeRouteToHistory]);

  const openDoubtById = useCallback(async (
    id: string,
    options?: { replace?: boolean; updateHistory?: boolean },
  ) => {
    const safeId = String(id || "").trim();
    if (!safeId) return;

    try {
      const data = await api<DbDoubt>(`/doubts/${encodeURIComponent(safeId)}`, {
        method: "GET",
      });

      const ui = toMockDoubtFormat(data);
      setSelectedDoubt(ui);

      if (options?.updateHistory === false) {
        applyNavigationState("responses", {
          keepSelectedDoubt: true,
          refreshAI: false,
        });
      } else {
        applyNavigationState("responses", {
          keepSelectedDoubt: true,
          refreshAI: false,
        });
        writeRouteToHistory({
          app: APP_HISTORY_KEY,
          page: "responses",
          doubtId: ui.id,
        }, Boolean(options?.replace));
      }
    } catch (e) {
      console.error("Failed to open doubt from notification", e);
    } finally {
      localStorage.removeItem("wilp:selectedDoubtId");
    }
  }, [applyNavigationState, writeRouteToHistory]);

  useEffect(() => {
    const existingState = window.history.state as AppRouteState | null;
    const hashRoute = parseHashRoute();

    const initialRoute: AppRouteState = existingState?.app === APP_HISTORY_KEY
      ? {
          ...existingState,
          page: normalizePage(existingState.page),
        }
      : {
          app: APP_HISTORY_KEY,
          page: normalizePage(hashRoute.page),
          doubtId: hashRoute.doubtId,
          assessmentTab: hashRoute.assessmentTab,
        };

    applyNavigationState(initialRoute.page, {
      assessmentTab: initialRoute.assessmentTab,
      keepSelectedDoubt: initialRoute.page === "responses",
      returnTo: initialRoute.returnTo,
      returnAssessmentTab: initialRoute.returnAssessmentTab,
      refreshAI: false,
    });

    if (initialRoute.page === "responses" && initialRoute.doubtId) {
      void openDoubtById(initialRoute.doubtId, {
        replace: true,
        updateHistory: false,
      });
    } else if (initialRoute.page !== "responses") {
      setSelectedDoubt(null);
    }

    writeRouteToHistory(initialRoute, true);

    const onPopState = (event: PopStateEvent) => {
      const state = event.state as AppRouteState | null;
      const fallbackHashRoute = parseHashRoute();

      const nextRoute: AppRouteState = state?.app === APP_HISTORY_KEY
        ? {
            ...state,
            page: normalizePage(state.page),
          }
        : {
            app: APP_HISTORY_KEY,
            page: normalizePage(fallbackHashRoute.page),
            doubtId: fallbackHashRoute.doubtId,
            assessmentTab: fallbackHashRoute.assessmentTab,
          };

      applyNavigationState(nextRoute.page, {
        assessmentTab: nextRoute.assessmentTab,
        keepSelectedDoubt: nextRoute.page === "responses",
        returnTo: nextRoute.returnTo,
        returnAssessmentTab: nextRoute.returnAssessmentTab,
        refreshAI: false,
      });

      if (nextRoute.page === "responses" && nextRoute.doubtId) {
        void openDoubtById(nextRoute.doubtId, { updateHistory: false });
      } else if (nextRoute.page !== "responses") {
        setSelectedDoubt(null);
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [applyNavigationState, openDoubtById, writeRouteToHistory]);

  /**
   * ✅ Deep-link from Notifications: open doubt by id
   */
  useEffect(() => {
    const handler = (evt: any) => {
      const id = evt?.detail?.id || localStorage.getItem("wilp:selectedDoubtId");
      if (!id) return;
      void openDoubtById(String(id));
    };

    window.addEventListener("wilp:openDoubt", handler as any);
    return () => window.removeEventListener("wilp:openDoubt", handler as any);
  }, [openDoubtById]);

  const handleSelectWorkspace = (ws: 'mathematics' | 'communication') => {
    setSelectedWorkspace(ws);
    // For students, navigate to AI Tutor first; for faculty, go to dashboard
    if (isFacultyLike(userRole)) {
      handleNavigate('faculty-dashboard', { replace: true, refreshAI: false });
    } else {
      handleNavigate('ai-chat', { replace: true });
    }
  };

  const handleLogin = async (role: "student" | "faculty") => {
    await loginDemo(role);

    // ✅ route based on role — faculty goes straight to dashboard, students see workspace selector
    if (role === "faculty") {
      handleNavigate("faculty-dashboard", { replace: true, refreshAI: false });
    }
    // Students will see workspace selector (selectedWorkspace is null)
  };

  const handleLogout = () => {
    logout();
    setActiveTab(DEFAULT_PAGE);
    setSelectedDoubt(null);
    setSelectedWorkspace(null);
    setAssessmentTabHint("self");
    writeRouteToHistory({
      app: APP_HISTORY_KEY,
      page: DEFAULT_PAGE,
    }, true);
  };

  const handleSelectDoubt = (doubt: Doubt) => {
    setSelectedDoubt(doubt);
    handleNavigate("responses", {
      keepSelectedDoubt: true,
      doubtId: doubt.id,
    });
  };

  const handleRoleChange = async (role: "student" | "faculty") => {
    await handleLogin(role);
  };

  // All pages now render inside their shell (StudentShell / FacultyShell)
  // No page handles its own navigation anymore

  const renderContent = () => {
    switch (activeTab) {
      case "admin":
        return <AdminSubjects onNavigate={handleNavigate} />;

      case "ask":
        // Redirect to home — ask doubt is now a dialog on the home page
        return <Home onNavigate={handleNavigate} onSelectDoubt={handleSelectDoubt} workspace={selectedWorkspace} />;

      case "ai-chat":
        return <AIChat key={`ai-chat-${aiChatSessionKey}`} onNavigate={handleNavigate} />;

      case "peer-groups":
        return <PeerGroups onNavigate={handleNavigate} workspace={selectedWorkspace} />;

      case "leaderboard":
        return <AssessmentV2 onNavigate={handleNavigate} initialTab="leaderboard" />;

      case "bookmarks":
        return <BookmarksPage onNavigate={handleNavigate} />;

      case "feedback":
        return <Feedback onNavigate={handleNavigate} />;

      case "assessment":
        // Phase 5: New Assessment V2
        return <AssessmentV2 onNavigate={handleNavigate} initialTab={assessmentTabHint} />;

      case "faculty-assessments":
        return <FacultyAssessments onNavigate={handleNavigate} />;

      case "discussions":
        return <Discussions onNavigate={handleNavigate} workspace={selectedWorkspace} role={userRole} />;

      case "notifications":
        return <Notifications onNavigate={handleNavigate} />;

      case "student-knowledge-base":
        return (
          <StudentKnowledgeBase
            onNavigate={handleNavigate}
            workspace={selectedWorkspace}
          />
        );

      case "faculty-knowledge-base":
        return (
          <FacultyKnowledgeBase
            workspace={selectedWorkspace || "mathematics"}
          />
        );

      case "responses":
        return <Responses doubt={selectedDoubt} onNavigate={handleNavigate} />;

      case "profile":
        return (
          <Profile
            onNavigate={handleNavigate}
            onSelectDoubt={handleSelectDoubt}
            onLogout={handleLogout}
          />
        );

      case "faculty-dashboard":
      case "my-queue":
        return <FacultyDashboard onNavigate={handleNavigate} onLogout={handleLogout} />;

      case "home":
        return <Home onNavigate={handleNavigate} onSelectDoubt={handleSelectDoubt} workspace={selectedWorkspace} />;

      default:
        return <AIChat onNavigate={handleNavigate} />;
    }
  };

  if (loading) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <div className="app-canvas min-h-screen flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center animate-pulse">
              <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
            <p className="text-sm text-muted-foreground">Loading...</p>
          </div>
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  // ✅ If token is present but user not loaded yet, show loading instead of login flicker
  const hasToken = !!getToken();
  if (!isLoggedIn && hasToken) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <div className="app-canvas min-h-screen flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center animate-pulse">
              <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
            <p className="text-sm text-muted-foreground">Signing you in...</p>
          </div>
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  if (!isLoggedIn) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Suspense fallback={<LoadingSpinner fullPage label="Loading..." />}>
            <Login onLogin={handleLogin} />
          </Suspense>
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  // Show workspace selector for any user who hasn't picked a workspace yet
  if (isLoggedIn && !selectedWorkspace) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Suspense fallback={<LoadingSpinner fullPage label="Loading..." />}>
            <WorkspaceSelector
              onSelectWorkspace={handleSelectWorkspace}
              onNavigate={handleNavigate}
              role={userRole}
            />
          </Suspense>
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  // Unified shell rendering — faculty gets FacultyShell, students get StudentShell
  const Shell = isFacultyLike(userRole) ? FacultyShell : StudentShell;
  const shellProps = isFacultyLike(userRole)
    ? { activeTab, onTabChange: handleNavigate, onLogout: handleLogout }
    : { activeTab, onTabChange: handleNavigate, onLogout: handleLogout, onOpenDoubt: (id: string) => void openDoubtById(id) };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <ErrorBoundary>
          <Shell {...shellProps}>
            <Suspense fallback={<LoadingSpinner fullPage label="Loading page..." />}>
              <div key={activeTab} className="page-enter">
                {renderContent()}
              </div>
            </Suspense>
          </Shell>
        </ErrorBoundary>
        {import.meta.env.DEV && (
          <DevModeSwitch currentRole={userRole} onRoleChange={handleRoleChange} />
        )}
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
