import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { fadeUpVariants, smoothTransition } from "@/lib/design-system/animations";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  className,
}) => (
  <motion.div
    variants={fadeUpVariants}
    initial="hidden"
    animate="visible"
    transition={smoothTransition}
    className={cn(
      "flex flex-col items-center justify-center py-16 px-6 text-center",
      "empty-state-shell rounded-xl",
      className
    )}
  >
    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
      <Icon className="h-8 w-8" />
    </div>
    <h3 className="mb-1 text-lg font-semibold text-foreground">{title}</h3>
    {description && (
      <p className="mb-4 max-w-sm text-sm text-muted-foreground">{description}</p>
    )}
    {action && <div className="mt-2">{action}</div>}
  </motion.div>
);
