import { type ReactNode } from "react";
import { cn } from "./utils.js";

export interface CardProps {
  children: ReactNode;
  className?: string;
  header?: ReactNode;
}

export function Card({ children, className, header }: CardProps) {
  return (
    <div className={cn("rounded-lg border bg-white p-4 shadow", className)}>
      {header && <div className="mb-3 text-lg font-semibold">{header}</div>}
      {children}
    </div>
  );
}
