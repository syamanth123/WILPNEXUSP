import { useState } from 'react';
import { BarChart3, MessageCircle, BookOpen, Network, ArrowRight, Sparkles, GraduationCap, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import wilpLogo from '@/assets/wilp-logo.png';
import { useAuth } from '@/auth/AuthContext';

interface WorkspaceSelectorProps {
  onSelectWorkspace: (workspace: 'mathematics' | 'communication') => void;
  onNavigate: (page: string) => void;
  role?: 'student' | 'faculty' | 'admin' | 'ta';
}

const WorkspaceSelector = ({ onSelectWorkspace, onNavigate, role = 'student' }: WorkspaceSelectorProps) => {
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const { user, logout } = useAuth();
  const isFaculty = role === 'faculty' || role === 'ta';
  const userName = (user as any)?.name || 'Student';
  const firstName = userName.split(' ')[0];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-white relative overflow-hidden">
      {/* Subtle animated background orbs */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -right-32 w-[480px] h-[480px] rounded-full bg-blue-500/[0.04] animate-[pulse_8s_ease-in-out_infinite]" />
        <div className="absolute -bottom-48 -left-32 w-[560px] h-[560px] rounded-full bg-blue-400/[0.03] animate-[pulse_10s_ease-in-out_infinite_2s]" />
        <div className="absolute top-1/3 right-1/3 w-2 h-2 rounded-full bg-blue-500/20 animate-[float_5s_ease-in-out_infinite]" />
        <div className="absolute top-2/3 left-1/4 w-1.5 h-1.5 rounded-full bg-blue-400/15 animate-[float_7s_ease-in-out_infinite_1s]" />
        {/* Grid pattern overlay */}
        <div className="absolute inset-0 opacity-[0.015]" style={{
          backgroundImage: 'radial-gradient(circle, #2563eb 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }} />
      </div>

      {/* Top Navigation Bar */}
      <nav className="bg-white/80 backdrop-blur-xl border-b border-blue-100/60 px-6 py-3.5 sticky top-0 z-50 animate-fade-in shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={wilpLogo}
              alt="WILP Nexus"
              className="h-10 w-10 object-contain rounded-lg"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-bold gradient-text">WILP</span>
              <span className="text-xl font-medium text-muted-foreground">NEXUS</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-100">
              <GraduationCap className="w-4 h-4 text-blue-600" />
              <span className="text-sm font-medium text-blue-700">{firstName}</span>
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-muted-foreground hover:text-red-600 hover:bg-red-50 transition-all"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Welcome Section */}
      <div className="pt-16 md:pt-20 pb-12 text-center relative z-10 animate-fade-in px-6" style={{ animationDelay: '0.1s', animationFillMode: 'both' }}>
        <div className="inline-flex items-center gap-2 mb-6 px-4 py-2 rounded-full bg-blue-500/[0.08] border border-blue-200/50 animate-slide-down" style={{ animationDelay: '0.2s' }}>
          <Sparkles className="w-4 h-4 text-blue-600 animate-pulse-subtle" />
          <span className="text-xs font-semibold uppercase tracking-[0.15em] text-blue-600">Academic Portal</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-light text-slate-800 tracking-tight leading-tight animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
          Welcome back, <span className="font-bold gradient-text">{firstName}</span>
        </h1>
        <p className="text-muted-foreground mt-4 text-base md:text-lg max-w-md mx-auto animate-fade-in-up" style={{ animationDelay: '0.4s' }}>
          {isFaculty
            ? 'Choose a course workspace to manage your classes'
            : 'Select a workspace to begin your learning journey'}
        </p>
      </div>

      {/* Dual Portal Cards */}
      <div className="max-w-5xl mx-auto px-6 pb-24 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">

          {/* Card 1: Mathematics */}
          <button
            onClick={() => onSelectWorkspace('mathematics')}
            onMouseEnter={() => setHoveredCard('math')}
            onMouseLeave={() => setHoveredCard(null)}
            className={cn(
              'group relative overflow-hidden rounded-2xl p-8 text-left transition-all duration-500 min-h-[300px] flex flex-col justify-between animate-fade-in border-2',
              'bg-gradient-to-br from-blue-600 via-blue-700 to-blue-800',
              'border-blue-500/20 hover:border-blue-400/40',
              'hover:-translate-y-2 hover:shadow-[0_25px_60px_-15px_rgba(37,99,235,0.35)]',
            )}
            style={{ animationDelay: '0.25s', animationFillMode: 'both' }}
          >
            {/* Animated shimmer */}
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/[0.08] to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 translate-x-[-100%] group-hover:translate-x-[100%]" style={{ transition: 'opacity 0.7s, transform 1.2s' }} />

            {/* Geometric background art */}
            <div className="absolute -bottom-6 -right-6 opacity-[0.06] group-hover:opacity-[0.12] transition-all duration-700 group-hover:scale-110 transform origin-bottom-right">
              <svg width="200" height="200" viewBox="0 0 200 200" fill="none">
                <rect x="30" y="30" width="120" height="120" rx="6" stroke="white" strokeWidth="2" transform="rotate(15 90 90)" />
                <rect x="50" y="50" width="80" height="80" rx="6" stroke="white" strokeWidth="2" transform="rotate(-10 90 90)" />
                <circle cx="100" cy="100" r="30" stroke="white" strokeWidth="2" />
                <path d="M20 160 L60 100 L100 130 L140 60 L180 90" stroke="white" strokeWidth="2" fill="none" />
              </svg>
            </div>

            {/* Card content top */}
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center backdrop-blur-sm group-hover:bg-white/25 transition-all duration-300 shadow-lg shadow-blue-900/20">
                  <BarChart3 className="w-6 h-6 text-white" />
                </div>
                <BookOpen className="w-5 h-5 text-blue-200 opacity-50 group-hover:opacity-100 transition-opacity duration-300" />
              </div>
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-2 tracking-tight">Mathematics</h2>
              <p className="text-blue-100/80 text-sm leading-relaxed">
                {isFaculty ? 'Manage lectures, grades, and student queries' : 'Algebra, Calculus, Statistics & more'}
              </p>
            </div>

            {/* Card content bottom */}
            <div className="relative z-10 flex items-center justify-between mt-6">
              <div className="bg-white/10 backdrop-blur-md rounded-xl px-4 py-2.5 border border-white/10 group-hover:border-white/20 transition-all duration-300">
                <p className="text-xs text-blue-50 font-medium tracking-wide">
                  {isFaculty
                    ? <>2 Student Queries <span className="text-blue-200/60 mx-1.5">•</span> 1 Announcement</>
                    : <>2 Active Doubts <span className="text-blue-200/60 mx-1.5">•</span> 1 Faculty Note</>}
                </p>
              </div>
              <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition-all duration-300 shadow-lg shadow-blue-900/10">
                <ArrowRight className="w-5 h-5 text-white group-hover:translate-x-1 transition-transform duration-300" />
              </div>
            </div>
          </button>

          {/* Card 2: Communication */}
          <button
            onClick={() => onSelectWorkspace('communication')}
            onMouseEnter={() => setHoveredCard('comm')}
            onMouseLeave={() => setHoveredCard(null)}
            className={cn(
              'group relative overflow-hidden rounded-2xl p-8 text-left transition-all duration-500 min-h-[300px] flex flex-col justify-between animate-fade-in border-2',
              'bg-white',
              'border-blue-200/60 hover:border-blue-400/60',
              'hover:-translate-y-2 hover:shadow-[0_25px_60px_-15px_rgba(37,99,235,0.18)]',
            )}
            style={{ animationDelay: '0.4s', animationFillMode: 'both' }}
          >
            {/* Subtle shimmer */}
            <div className="absolute inset-0 bg-gradient-to-r from-blue-500/0 via-blue-500/[0.03] to-blue-500/0 opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

            {/* Network background art */}
            <div className="absolute -bottom-6 -right-6 opacity-[0.04] group-hover:opacity-[0.08] transition-all duration-700 group-hover:scale-110 transform origin-bottom-right">
              <svg width="200" height="200" viewBox="0 0 200 200" fill="none">
                <circle cx="50" cy="50" r="22" stroke="#2563eb" strokeWidth="2" />
                <circle cx="150" cy="50" r="16" stroke="#2563eb" strokeWidth="2" />
                <circle cx="100" cy="140" r="28" stroke="#2563eb" strokeWidth="2" />
                <circle cx="40" cy="150" r="14" stroke="#2563eb" strokeWidth="2" />
                <circle cx="160" cy="140" r="12" stroke="#2563eb" strokeWidth="2" />
                <line x1="68" y1="60" x2="138" y2="50" stroke="#2563eb" strokeWidth="1.5" />
                <line x1="58" y1="68" x2="85" y2="118" stroke="#2563eb" strokeWidth="1.5" />
                <line x1="140" y1="64" x2="112" y2="118" stroke="#2563eb" strokeWidth="1.5" />
                <line x1="52" y1="142" x2="76" y2="140" stroke="#2563eb" strokeWidth="1.5" />
                <line x1="124" y1="144" x2="150" y2="140" stroke="#2563eb" strokeWidth="1.5" />
              </svg>
            </div>

            {/* Card content top */}
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center group-hover:bg-blue-100 transition-all duration-300 border border-blue-100 group-hover:border-blue-200">
                  <MessageCircle className="w-6 h-6 text-blue-600" />
                </div>
                <Network className="w-5 h-5 text-blue-300 opacity-50 group-hover:opacity-100 transition-opacity duration-300" />
              </div>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-800 mb-2 tracking-tight">Communication</h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {isFaculty ? 'Guide discussions, review presentations' : 'Public Speaking, Writing & Leadership'}
              </p>
            </div>

            {/* Card content bottom */}
            <div className="relative z-10 flex items-center justify-between mt-6">
              <div className="bg-blue-50/80 rounded-xl px-4 py-2.5 border border-blue-100 group-hover:border-blue-200 transition-all duration-300">
                <p className="text-xs text-blue-700 font-medium tracking-wide">
                  {isFaculty
                    ? <>3 Student Queries <span className="text-blue-300 mx-1.5">•</span> All clear</>
                    : <>5 New Discussions <span className="text-blue-300 mx-1.5">•</span> All clear</>}
                </p>
              </div>
              <div className="w-11 h-11 rounded-full bg-blue-50 flex items-center justify-center group-hover:bg-blue-100 transition-all duration-300 border border-blue-100 group-hover:border-blue-200">
                <ArrowRight className="w-5 h-5 text-blue-600 group-hover:translate-x-1 transition-transform duration-300" />
              </div>
            </div>
          </button>

        </div>

        {/* Footer hint */}
        <p className="text-center text-xs text-muted-foreground/60 mt-10 animate-fade-in" style={{ animationDelay: '0.6s', animationFillMode: 'both' }}>
          You can switch workspaces anytime from the navigation bar
        </p>
      </div>
    </div>
  );
};

export default WorkspaceSelector;
