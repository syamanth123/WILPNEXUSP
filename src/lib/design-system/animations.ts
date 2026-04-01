/**
 * WILP Nexus Design System — Framer Motion Animation Variants
 * Import these in any component that uses <motion.*> for consistent animations.
 */
import type { Variants, Transition } from "framer-motion";

// ── Shared easing curves ────────────────────────────────────────────────
export const easings = {
  spring: [0.34, 1.56, 0.64, 1] as const,
  smooth: [0.16, 1, 0.3, 1] as const,
  ease: [0.4, 0, 0.2, 1] as const,
  bouncy: [0.68, -0.55, 0.265, 1.55] as const,
};

// ── Shared transitions ──────────────────────────────────────────────────
export const springTransition: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 24,
  mass: 0.8,
};

export const smoothTransition: Transition = {
  duration: 0.4,
  ease: easings.smooth,
};

export const fastTransition: Transition = {
  duration: 0.2,
  ease: easings.ease,
};

// ── Page / route transition ─────────────────────────────────────────────
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.99 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -8, scale: 0.99 },
};

export const pageTransition: Transition = {
  duration: 0.35,
  ease: easings.smooth,
};

// ── Fade in / out ───────────────────────────────────────────────────────
export const fadeVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

// ── Fade-up (cards, panels) ─────────────────────────────────────────────
export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
};

// ── Scale-in (modals, popovers) ─────────────────────────────────────────
export const scaleVariants: Variants = {
  hidden: { opacity: 0, scale: 0.92 },
  visible: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.95 },
};

// ── Slide from left (sidebar) ───────────────────────────────────────────
export const slideLeftVariants: Variants = {
  hidden: { x: -280, opacity: 0 },
  visible: { x: 0, opacity: 1 },
  exit: { x: -280, opacity: 0 },
};

// ── Slide from right (drawers, sheets) ──────────────────────────────────
export const slideRightVariants: Variants = {
  hidden: { x: 300, opacity: 0 },
  visible: { x: 0, opacity: 1 },
  exit: { x: 300, opacity: 0 },
};

// ── Stagger container (for lists / grids) ───────────────────────────────
export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.05 },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.35, ease: easings.smooth },
  },
};

// ── Chat message slide-in ───────────────────────────────────────────────
export const messageVariants: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.25, ease: easings.smooth },
  },
};

// ── Hover / tap micro-interactions ──────────────────────────────────────
export const hoverLift = {
  whileHover: { y: -3, transition: { duration: 0.25, ease: easings.smooth } },
  whileTap: { scale: 0.98 },
};

export const hoverScale = {
  whileHover: { scale: 1.02, transition: { duration: 0.2 } },
  whileTap: { scale: 0.97 },
};

export const pressScale = {
  whileTap: { scale: 0.95 },
};

// ── Notification badge pop ──────────────────────────────────────────────
export const badgePopVariants: Variants = {
  hidden: { scale: 0, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: { type: "spring", stiffness: 500, damping: 15 },
  },
};

// ── Skeleton loading pulse ──────────────────────────────────────────────
export const skeletonPulse: Variants = {
  initial: { opacity: 0.6 },
  animate: {
    opacity: [0.6, 1, 0.6],
    transition: { duration: 1.5, repeat: Infinity, ease: "easeInOut" },
  },
};

// ── Expand/collapse (accordion) ─────────────────────────────────────────
export const collapseVariants: Variants = {
  collapsed: { height: 0, opacity: 0, overflow: "hidden" },
  expanded: {
    height: "auto",
    opacity: 1,
    overflow: "hidden",
    transition: { duration: 0.3, ease: easings.smooth },
  },
};

// ── 3D tilt card (perspective) ─────────────────────────────────────────
export const tilt3dHover = {
  whileHover: {
    rotateX: -2,
    rotateY: 3,
    scale: 1.02,
    boxShadow: "0 20px 40px -12px rgba(37, 99, 235, 0.15)",
    transition: { duration: 0.3, ease: easings.smooth },
  },
  whileTap: { scale: 0.98 },
};

// ── 3D float-up entrance ─────────────────────────────────────────────
export const float3dUpVariants: Variants = {
  hidden: { opacity: 0, y: 30, rotateX: 8, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    rotateX: 0,
    scale: 1,
    transition: { duration: 0.5, ease: easings.smooth },
  },
};

// ── Stagger grid (3D) ────────────────────────────────────────────────
export const staggerGrid3d: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.1 },
  },
};

export const staggerGrid3dItem: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.4, ease: easings.smooth },
  },
};

// ── Hero text reveal ──────────────────────────────────────────────────
export const heroTextVariants: Variants = {
  hidden: { opacity: 0, y: 20, filter: "blur(8px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.6, ease: easings.smooth },
  },
};

// ── Counter number animation ──────────────────────────────────────────
export const counterPopVariants: Variants = {
  hidden: { opacity: 0, scale: 0.5, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: "spring", stiffness: 400, damping: 15 },
  },
};
