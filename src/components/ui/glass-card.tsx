import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { hoverLift } from "@/lib/design-system/animations";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  hover?: boolean;
  glow?: boolean;
  variant?: "default" | "strong" | "subtle";
}

const variantClasses = {
  default: "glass",
  strong:
    "bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-white/20 dark:border-white/10",
  subtle:
    "bg-white/40 dark:bg-slate-900/40 backdrop-blur-md border border-white/15 dark:border-white/5",
};

export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
  (
    { children, className, hover = false, glow = false, variant = "default", ...props },
    ref
  ) => {
    const Comp = hover ? motion.div : "div";
    const motionProps = hover ? hoverLift : {};

    return (
      <Comp
        ref={ref}
        className={cn(
          "rounded-xl shadow-lg",
          variantClasses[variant],
          glow && "animate-gentle-glow",
          className
        )}
        {...motionProps}
        {...(props as any)}
      >
        {children}
      </Comp>
    );
  }
);
GlassCard.displayName = "GlassCard";
