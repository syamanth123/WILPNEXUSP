import React from "react";
import { cn } from "@/lib/utils";

type Status = "unanswered" | "answered" | "resolved" | "pending" | "active" | "closed" | "processing" | "error";

interface StatusBadgeProps {
  status: Status;
  label?: string;
  className?: string;
  size?: "sm" | "md";
  pulse?: boolean;
}

const statusConfig: Record<Status, { bg: string; text: string; dot: string; defaultLabel: string }> = {
  unanswered: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500",
    defaultLabel: "Unanswered",
  },
  answered: {
    bg: "bg-blue-50 dark:bg-blue-950/40",
    text: "text-blue-700 dark:text-blue-300",
    dot: "bg-blue-500",
    defaultLabel: "Answered",
  },
  resolved: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
    defaultLabel: "Resolved",
  },
  pending: {
    bg: "bg-orange-50 dark:bg-orange-950/40",
    text: "text-orange-700 dark:text-orange-300",
    dot: "bg-orange-500",
    defaultLabel: "Pending",
  },
  active: {
    bg: "bg-green-50 dark:bg-green-950/40",
    text: "text-green-700 dark:text-green-300",
    dot: "bg-green-500",
    defaultLabel: "Active",
  },
  closed: {
    bg: "bg-gray-50 dark:bg-gray-800/40",
    text: "text-gray-600 dark:text-gray-400",
    dot: "bg-gray-400",
    defaultLabel: "Closed",
  },
  processing: {
    bg: "bg-violet-50 dark:bg-violet-950/40",
    text: "text-violet-700 dark:text-violet-300",
    dot: "bg-violet-500",
    defaultLabel: "Processing",
  },
  error: {
    bg: "bg-red-50 dark:bg-red-950/40",
    text: "text-red-700 dark:text-red-300",
    dot: "bg-red-500",
    defaultLabel: "Error",
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  className,
  size = "sm",
  pulse = false,
}) => {
  const config = statusConfig[status] ?? statusConfig.pending;
  const sizeClass = size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-medium",
        config.bg,
        config.text,
        sizeClass,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", config.dot, pulse && "animate-pulse")} />
      {label ?? config.defaultLabel}
    </span>
  );
};
