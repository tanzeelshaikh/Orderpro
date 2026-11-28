"use client";

import React, { useEffect, useState } from "react";
import { Search, X, Loader2 } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import { cn } from "@/lib/utils";

export interface SearchInputProps {
  value?: string;
  onChange?: (value: string) => void;
  onDebouncedChange?: (value: string) => void;
  debounceMs?: number;
  placeholder?: string;
  isLoading?: boolean;
  autoFocus?: boolean;
  shortcutHint?: string;
  className?: string;
}

export function SearchInput({
  value: controlledValue,
  onChange,
  onDebouncedChange,
  debounceMs = APP_CONFIG.ui.searchDebounceMs,
  placeholder = "Search...",
  isLoading = false,
  autoFocus = false,
  shortcutHint,
  className,
}: SearchInputProps) {
  const [internalValue, setInternalValue] = useState(controlledValue ?? "");
  const isControlled = controlledValue !== undefined;
  const currentValue = isControlled ? controlledValue : internalValue;

  useEffect(() => {
    if (!onDebouncedChange) return;
    const timer = window.setTimeout(() => {
      onDebouncedChange(currentValue);
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [currentValue, debounceMs, onDebouncedChange]);

  const handleChange = (nextVal: string) => {
    if (!isControlled) {
      setInternalValue(nextVal);
    }
    onChange?.(nextVal);
  };

  return (
    <div className={cn("relative flex items-center w-full", className)}>
      <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
        ) : (
          <Search className="h-4 w-4" aria-hidden="true" />
        )}
      </div>

      <input
        type="search"
        value={currentValue}
        autoFocus={autoFocus}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(
          "w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400",
          "shadow-2xs transition-all duration-150",
          "hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        )}
      />

      {currentValue ? (
        <button
          type="button"
          onClick={() => handleChange("")}
          aria-label="Clear search"
          className="absolute right-2.5 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      ) : shortcutHint ? (
        <kbd className="pointer-events-none absolute right-3 hidden sm:inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
          {shortcutHint}
        </kbd>
      ) : null}
    </div>
  );
}
