/**
 * WILP Nexus Design System — Motion Wrapper Components
 * Pre-configured Framer Motion wrappers for common animation patterns.
 * Usage: <MotionPage>, <MotionCard>, <MotionList>, <MotionListItem>, etc.
 */
import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  pageVariants,
  pageTransition,
  fadeUpVariants,
  scaleVariants,
  staggerContainer,
  staggerItem,
  smoothTransition,
  messageVariants,
} from "./animations";

// ── Page wrapper (use at top of every page component) ───────────────────
export const MotionPage: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <motion.div
    variants={pageVariants}
    initial="initial"
    animate="animate"
    exit="exit"
    transition={pageTransition}
    className={className}
  >
    {children}
  </motion.div>
);

// ── Card with fade-up entrance ──────────────────────────────────────────
export const MotionCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className, delay = 0 }) => (
  <motion.div
    variants={fadeUpVariants}
    initial="hidden"
    animate="visible"
    exit="exit"
    transition={{ ...smoothTransition, delay }}
    className={className}
  >
    {children}
  </motion.div>
);

// ── Scale-in wrapper (modals, overlays) ─────────────────────────────────
export const MotionScale: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <motion.div
    variants={scaleVariants}
    initial="hidden"
    animate="visible"
    exit="exit"
    transition={smoothTransition}
    className={className}
  >
    {children}
  </motion.div>
);

// ── Staggered list container ────────────────────────────────────────────
export const MotionList: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <motion.div
    variants={staggerContainer}
    initial="hidden"
    animate="visible"
    className={className}
  >
    {children}
  </motion.div>
);

// ── Staggered list item ─────────────────────────────────────────────────
export const MotionListItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <motion.div variants={staggerItem} className={className}>
    {children}
  </motion.div>
);

// ── Chat message wrapper ────────────────────────────────────────────────
export const MotionMessage: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <motion.div
    variants={messageVariants}
    initial="hidden"
    animate="visible"
    className={className}
  >
    {children}
  </motion.div>
);

// ── AnimatePresence re-export for convenience ───────────────────────────
export { AnimatePresence, motion };
