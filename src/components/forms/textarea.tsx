"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, hasError = false, rows = 3, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(
          "w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400",
          "shadow-2xs transition-all duration-150",
          "focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600",
          "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
          hasError
            ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
            : "border-slate-200 hover:border-slate-300",
          className
        )}
        {...props}
      />
    );
  }
);

Textarea.displayName = "Textarea";
