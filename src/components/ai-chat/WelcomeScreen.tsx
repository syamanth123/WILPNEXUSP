import { ArrowUpRight, BookOpen, MessageCircleQuestion, Search, Sparkles } from 'lucide-react';

interface WelcomeScreenProps {
  onPromptClick: (prompt: string) => void;
  userName?: string;
}

const EXAMPLE_PROMPTS = [
  {
    icon: <Sparkles className="h-4 w-4" />,
    title: 'Explain This Concept',
    prompt: 'Explain Bayes theorem with a practical example I can remember',
  },
  {
    icon: <Search className="h-4 w-4" />,
    title: 'Get A Quick Summary',
    prompt: 'Summarize Unit 2 in bullet points and include key formulas',
  },
  {
    icon: <BookOpen className="h-4 w-4" />,
    title: 'Practice And Check',
    prompt: 'Give me one practice question from this chapter and explain the answer',
  },
  {
    icon: <MessageCircleQuestion className="h-4 w-4" />,
    title: 'Resolve A Doubt',
    prompt: 'I am stuck on this concept. Explain it step by step in plain language',
  },
];

const WelcomeScreen = ({ onPromptClick, userName }: WelcomeScreenProps) => {
  const greeting = userName ? `Welcome back, ${userName}` : 'Welcome';

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col items-center justify-center px-4 py-10 text-center">
      <div className="relative mb-8 w-full max-w-2xl animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div className="pointer-events-none absolute inset-0 -z-10 rounded-[2rem] bg-[radial-gradient(circle_at_top,_rgba(14,165,233,0.18),transparent_58%)]" />

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-[0_14px_35px_rgba(8,145,178,0.35)]">
          <Sparkles className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {greeting}
        </h1>

        <h2 className="mt-1 text-lg font-medium text-foreground/85 sm:text-xl">
          Nexus AI Tutor
        </h2>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
          Start a fresh conversation, get a fast general answer first, then choose what to do next.
        </p>
      </div>

      <div className="grid w-full max-w-3xl grid-cols-1 gap-2.5 sm:grid-cols-2">
        {EXAMPLE_PROMPTS.map((item, idx) => (
          <button
            key={idx}
            onClick={() => onPromptClick(item.prompt)}
            className="group flex items-start justify-between rounded-xl border border-border/70 bg-card/90 px-4 py-3 text-left shadow-[0_4px_18px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300/70 hover:shadow-[0_8px_26px_rgba(8,145,178,0.2)]"
          >
            <div className="min-w-0 pr-3">
              <div className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {item.icon}
                {item.title}
              </div>
              <p className="line-clamp-2 text-sm text-foreground/90">
                {item.prompt}
              </p>
            </div>

            <div className="mt-0.5 shrink-0 rounded-full border border-border/70 p-1.5 text-muted-foreground transition-colors group-hover:border-cyan-300 group-hover:text-cyan-700">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          </button>
        ))}
      </div>

      <p className="mt-6 text-xs text-muted-foreground/80">
        No subject selection needed. Ask directly and refine with action chips after the first answer.
      </p>
    </div>
  );
};

export default WelcomeScreen;
