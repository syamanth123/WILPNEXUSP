import React from "react";
import { cn } from "@/lib/utils";

interface GradientTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  variant?: "primary" | "accent" | "success" | "warning";
  as?: "span" | "h1" | "h2" | "h3" | "h4" | "p";
}

const gradientMap = {
  primary:
    "bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-500",
  accent:
    "bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500",
  success:
    "bg-gradient-to-r from-emerald-500 via-green-400 to-teal-500",
  warning:
    "bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-500",
};

export const GradientText: React.FC<GradientTextProps> = ({
  children,
  className,
  variant = "primary",
  as: Tag = "span",
  ...props
}) => (
  <Tag
    className={cn(
      "bg-clip-text text-transparent",
      gradientMap[variant],
      className
    )}
    {...props}
  >
    {children}
  </Tag>
);
