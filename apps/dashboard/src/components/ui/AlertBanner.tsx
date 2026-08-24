import { type ReactNode } from "react";
import { cn } from "./utils.js";

export interface AlertBannerProps {
  variant?: "default" | "destructive" | "warning";
  title?: string;
  children: ReactNode;
  className?: string;
}

const variants = {
  default: "bg-blue-50 border-blue-200 text-blue-800",
  destructive: "bg-red-50 border-red-200 text-red-800",
  warning: "bg-amber-50 border-amber-200 text-amber-800",
};

export function AlertBanner({ variant = "default", title, children, className }: AlertBannerProps) {
  return (
    <div className={cn("rounded-md border p-3 text-sm", variants[variant], className)}>
      {title && <div className="font-semibold">{title}</div>}
      <div>{children}</div>
    </div>
  );
}
