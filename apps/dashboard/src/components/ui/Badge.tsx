import { type ReactNode } from "react";
import { cn } from "./utils.js";

export interface BadgeProps {
  children: ReactNode;
  variant?: "default" | "secondary" | "destructive" | "outline";
  className?: string;
}

export function Badge({ children, variant = "default", className }: BadgeProps) {
  const base =
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors";
  const variants = {
    default: "bg-blue-600 text-white",
    secondary: "bg-slate-200 text-slate-800",
    destructive: "bg-red-600 text-white",
    outline: "border border-slate-300 text-slate-800",
  };
  return (
    <span className={cn(base, variants[variant], className)}>
      {children}
    </span>
  );
}
