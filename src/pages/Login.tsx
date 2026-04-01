import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { GraduationCap, BookOpen, ArrowRight, Sparkles } from "lucide-react";
import bitsLogo from "@/assets/bits-logo.jpeg";
import campusIllustration from "@/assets/illustration.jpeg";

interface LoginProps {
  onLogin: (role: "student" | "faculty") => Promise<void> | void;
}

const Login = ({ onLogin }: LoginProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inferRoleFromEmail = () => {
    const e = email.toLowerCase();
    return e.includes("faculty") || e.includes("prof") || e.includes("admin") || e.includes("ta")
      ? "faculty"
      : "student";
  };

  const loginViaBackend = async (role: "student" | "faculty") => {
    const res = await fetch(`/api/auth/mock-login?role=${role}`, { method: "GET" });
    if (!res.ok) throw new Error(await res.text() || "Login failed");
    const data = await res.json();
    const token = data?.token ?? null;
    const user = data?.user ?? data;
    if (token) localStorage.setItem("wilp_token", token);
    localStorage.setItem("wilp_user", JSON.stringify(user));
    if (!rememberMe) {
      sessionStorage.setItem("wilp_user", JSON.stringify(user));
      if (token) sessionStorage.setItem("wilp_token", token);
    }
  };

  const handleLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const role = inferRoleFromEmail();
      await loginViaBackend(role);
      await onLogin(role);
    } catch (err: any) {
      setErrorMsg(err?.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleFacultyLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginViaBackend("faculty");
      await onLogin("faculty");
    } catch (err: any) {
      setErrorMsg(err?.message || "Faculty login failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleStudentLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginViaBackend("student");
      await onLogin("student");
    } catch (err: any) {
      setErrorMsg(err?.message || "Student login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex relative overflow-hidden">
      {/* ── Left panel: background image ── */}
      <div className="hidden lg:flex lg:w-1/2 relative">
        <img
          src={campusIllustration}
          alt="Campus"
          className="absolute inset-0 w-full h-full object-cover"
        />
        {/* Gradient overlay for readability */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/70 via-indigo-900/60 to-blue-800/50" />

        <div className="relative z-10 flex flex-col justify-end p-12 text-white">
          <div className="mb-8">
            <div className="flex items-baseline gap-2.5 mb-3">
              <span className="text-5xl font-bold tracking-tight">WILP</span>
              <span className="text-5xl font-light text-blue-200">NEXUS</span>
            </div>
            <p className="text-blue-100 text-lg max-w-md leading-relaxed">
              Your intelligent learning companion — AI-powered doubt resolution, smart assessments, and collaborative learning.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {[
              { icon: Sparkles, label: "AI Tutor" },
              { icon: BookOpen, label: "Smart Doubts" },
              { icon: GraduationCap, label: "Assessments" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <div
                  key={i}
                  className="flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-4 py-2 text-white text-sm"
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Right panel: login form ── */}
      <div className="flex-1 flex items-center justify-center relative bg-gradient-to-br from-blue-50 via-white to-indigo-50">
        {/* Background blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-40 -right-40 w-[500px] h-[500px] bg-blue-100/40 rounded-full blur-3xl animate-float" />
          <div className="absolute -bottom-32 -left-32 w-[400px] h-[400px] bg-indigo-100/30 rounded-full blur-3xl animate-float" style={{ animationDelay: "3s" }} />
        </div>

        <div className="relative w-full max-w-[420px] mx-6 sm:mx-auto py-8">
          {/* Branding (visible on mobile when left panel is hidden) */}
          <div className="text-center mb-8 animate-fade-in-up">
            <img
              src={bitsLogo}
              alt="BITS Pilani"
              className="h-20 w-auto object-contain mx-auto mb-5"
            />
            <div className="flex items-baseline justify-center gap-2.5 mb-1.5 lg:hidden">
              <span className="text-4xl font-bold text-blue-700 tracking-tight">WILP</span>
              <span className="text-4xl font-light text-blue-400">NEXUS</span>
            </div>
            <p className="text-gray-400 text-sm lg:hidden">
              Your intelligent learning companion
            </p>
            {/* Feature pills — mobile only */}
            <div className="flex flex-wrap justify-center gap-2 mt-4 lg:hidden">
              {[
                { icon: Sparkles, label: "AI Tutor" },
                { icon: BookOpen, label: "Smart Doubts" },
                { icon: GraduationCap, label: "Assessments" },
              ].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 bg-white/80 border border-blue-100 rounded-full px-3 py-1 text-blue-500 text-xs shadow-sm"
                  >
                    <Icon className="w-3 h-3" />
                    {item.label}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Login card */}
          <div className="bg-white rounded-2xl p-8 shadow-xl shadow-blue-900/[0.06] border border-gray-100 animate-fade-in-up" style={{ animationDelay: "150ms" }}>
            {/* Color stripe accent */}
            <div className="flex h-1 rounded-full overflow-hidden mb-7 mx-4">
              <div className="flex-1 bg-amber-400" />
              <div className="flex-1 bg-blue-400" />
              <div className="flex-1 bg-red-400" />
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Welcome back</h2>
              <p className="text-gray-400 mt-1 text-sm">Sign in to continue learning</p>
            </div>

            <div className="space-y-4">
              <Input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl bg-gray-50 border-gray-200 focus:bg-white focus:border-blue-400 focus:ring-blue-400/20 transition-all"
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              />

              <Input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 rounded-xl bg-gray-50 border-gray-200 focus:bg-white focus:border-blue-400 focus:ring-blue-400/20 transition-all"
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="remember"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                  />
                  <label htmlFor="remember" className="text-sm text-gray-500 cursor-pointer">
                    Remember me
                  </label>
                </div>
              </div>

              <Button
                onClick={handleLogin}
                disabled={loading}
                className="w-full h-12 gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-lg shadow-blue-500/25 transition-all duration-300 hover:shadow-xl hover:shadow-blue-500/30 hover:-translate-y-0.5 text-sm font-medium"
              >
                {loading ? "Signing in..." : "Sign In"}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </Button>

              {errorMsg && (
                <div className="text-sm text-red-600 text-center bg-red-50 border border-red-100 rounded-xl py-2.5 px-3 animate-fade-in-up">
                  {errorMsg}
                </div>
              )}

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-gray-400">Quick access</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  onClick={handleStudentLogin}
                  disabled={loading}
                  className="h-12 gap-2 rounded-xl border-gray-200 hover:border-blue-300 hover:bg-blue-50/50 hover:-translate-y-0.5 transition-all duration-300"
                >
                  <GraduationCap className="w-4 h-4 text-blue-600" />
                  <span className="text-gray-700">Student</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={handleFacultyLogin}
                  disabled={loading}
                  className="h-12 gap-2 rounded-xl border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/50 hover:-translate-y-0.5 transition-all duration-300"
                >
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  <span className="text-gray-700">Faculty</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
