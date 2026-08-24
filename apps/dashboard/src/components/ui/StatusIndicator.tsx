import { type ReactNode } from "react";
import { cn } from "./utils.js";

export interface StatusIndicatorProps {
  status: "running" | "idle" | "success" | "error" | "warning";
  label?: string;
  className?: string;
}

const colors = {
  running: "bg-blue-500",
  idle: "bg-slate-400",
  success: "bg-green-500",
  error: "bg-red-500",
  warning: "bg-amber-500",
};

export function StatusIndicator({ status, label, className }: StatusIndicatorProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs", className)}>
      <span className={cn("h-2 w-2 rounded-full", colors[status])} />
      {label ?? status}
    </span>
  );
}
