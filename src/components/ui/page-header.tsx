import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { fadeUpVariants, smoothTransition } from "@/lib/design-system/animations";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  icon: Icon,
  badge,
  actions,
  className,
}) => (
  <motion.div
    variants={fadeUpVariants}
    initial="hidden"
    animate="visible"
    transition={smoothTransition}
    className={cn("flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between", className)}
  >
    <div className="flex items-center gap-3">
      {Icon && (
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
          {badge}
        </div>
        {description && (
          <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
    </div>
    {actions && <div className="flex items-center gap-2 mt-2 sm:mt-0">{actions}</div>}
  </motion.div>
);
