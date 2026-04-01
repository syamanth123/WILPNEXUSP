/**
 * WILP Nexus Design System — Theme Tokens
 * Centralizes all design tokens (colors, spacing, typography, shadows, radii).
 * Components import from here so a single change propagates everywhere.
 */

// ── Color palette (maps to CSS custom-property names in index.css) ──────
export const colors = {
  primary: "hsl(var(--primary))",
  primaryHover: "hsl(var(--primary-hover))",
  primaryForeground: "hsl(var(--primary-foreground))",
  background: "hsl(var(--background))",
  foreground: "hsl(var(--foreground))",
  card: "hsl(var(--card))",
  cardForeground: "hsl(var(--card-foreground))",
  muted: "hsl(var(--muted))",
  mutedForeground: "hsl(var(--muted-foreground))",
  border: "hsl(var(--border))",
  surface: "hsl(var(--surface))",
  surfaceStrong: "hsl(var(--surface-strong))",
  surfaceMuted: "hsl(var(--surface-muted))",
  success: "hsl(var(--success))",
  successForeground: "hsl(var(--success-foreground))",
  warning: "hsl(var(--warning))",
  warningForeground: "hsl(var(--warning-foreground))",
  destructive: "hsl(var(--destructive))",
  destructiveForeground: "hsl(var(--destructive-foreground))",
  accent: "hsl(var(--accent))",
  accentForeground: "hsl(var(--accent-foreground))",
} as const;

// ── Gradients ───────────────────────────────────────────────────────────
export const gradients = {
  primary: "linear-gradient(135deg, hsl(213 94% 54%), hsl(230 80% 60%))",
  primarySubtle: "linear-gradient(135deg, hsl(213 94% 54% / 0.1), hsl(230 80% 60% / 0.1))",
  accent: "linear-gradient(135deg, hsl(197 95% 55%), hsl(213 94% 54%))",
  success: "linear-gradient(135deg, hsl(142 71% 45%), hsl(160 70% 40%))",
  warning: "linear-gradient(135deg, hsl(38 92% 50%), hsl(25 95% 53%))",
  destructive: "linear-gradient(135deg, hsl(0 84% 60%), hsl(350 80% 50%))",
  glass: "linear-gradient(135deg, rgba(255,255,255,0.08), rgba(255,255,255,0.03))",
  mesh: `radial-gradient(circle at 20% -5%, hsl(213 94% 54% / 0.07) 0%, transparent 40%),
         radial-gradient(circle at 90% 5%, hsl(197 95% 55% / 0.05) 0%, transparent 35%)`,
} as const;

// ── Typography ──────────────────────────────────────────────────────────
export const fonts = {
  sans: '"Plus Jakarta Sans", "IBM Plex Sans", "Segoe UI", system-ui, sans-serif',
  mono: '"JetBrains Mono", "Fira Code", "Cascadia Code", ui-monospace, monospace',
} as const;

export const fontSizes = {
  xs: "0.75rem",
  sm: "0.875rem",
  base: "1rem",
  lg: "1.125rem",
  xl: "1.25rem",
  "2xl": "1.5rem",
  "3xl": "1.875rem",
  "4xl": "2.25rem",
} as const;

// ── Spacing scale ───────────────────────────────────────────────────────
export const spacing = {
  0: "0",
  px: "1px",
  0.5: "0.125rem",
  1: "0.25rem",
  1.5: "0.375rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  8: "2rem",
  10: "2.5rem",
  12: "3rem",
  16: "4rem",
} as const;

// ── Border radii ────────────────────────────────────────────────────────
export const radii = {
  none: "0",
  sm: "0.375rem",
  md: "0.5rem",
  lg: "0.75rem",
  xl: "1rem",
  "2xl": "1.25rem",
  full: "9999px",
} as const;

// ── Shadows ─────────────────────────────────────────────────────────────
export const shadows = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  md: "0 4px 6px -1px rgb(0 0 0 / 0.07), 0 2px 4px -2px rgb(0 0 0 / 0.05)",
  lg: "0 10px 15px -3px rgb(0 0 0 / 0.08), 0 4px 6px -4px rgb(0 0 0 / 0.04)",
  xl: "0 20px 25px -5px rgb(0 0 0 / 0.08), 0 8px 10px -6px rgb(0 0 0 / 0.04)",
  glass: "0 8px 32px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.1)",
  glow: "0 0 20px 2px hsl(213 94% 54% / 0.15)",
  elevation: "0 10px 26px -22px hsl(var(--elevation-soft) / 0.28), 0 1px 0 hsl(0 0% 100% / 0.45) inset",
} as const;

// ── Z-index scale ───────────────────────────────────────────────────────
export const zIndex = {
  base: 0,
  dropdown: 10,
  sticky: 20,
  overlay: 30,
  modal: 40,
  popover: 50,
  toast: 60,
} as const;

// ── Breakpoints ─────────────────────────────────────────────────────────
export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
} as const;

// ── Transition presets ──────────────────────────────────────────────────
export const transitions = {
  fast: "150ms cubic-bezier(0.4, 0, 0.2, 1)",
  normal: "250ms cubic-bezier(0.4, 0, 0.2, 1)",
  smooth: "350ms cubic-bezier(0.16, 1, 0.3, 1)",
  spring: "500ms cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;
