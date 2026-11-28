"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError = false, leftIcon, rightElement, ...props }, ref) => {
    return (
      <div className="relative flex items-center w-full">
        {leftIcon && (
          <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          className={cn(
            "w-full min-h-[44px] rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400",
            "shadow-2xs transition-all duration-150",
            "focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600",
            "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
            hasError
              ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
              : "border-slate-200 hover:border-slate-300",
            leftIcon ? "pl-10" : "",
            rightElement ? "pr-10" : "",
            className
          )}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 flex items-center text-slate-400">
            {rightElement}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
