import React from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import { cn } from "@/lib/utils";

export interface BrandLogoProps {
  theme?: "light" | "dark";
  compact?: boolean;
  className?: string;
}

export function BrandLogo({
  theme = "light",
  compact = false,
  className,
}: BrandLogoProps) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl",
        className
      )}
    >
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/25 transition-transform duration-200 group-hover:scale-105">
        <Layers className="h-5 w-5" aria-hidden="true" />
      </div>

      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "text-base font-extrabold tracking-tight",
                theme === "dark" ? "text-white" : "text-[#0F172A]"
              )}
            >
              Order<span className="text-blue-500">Pro</span>
            </span>
          </div>
          <p
            className={cn(
              "text-[11px] font-medium truncate",
              theme === "dark" ? "text-slate-400" : "text-slate-500"
            )}
          >
            {APP_CONFIG.tagline}
          </p>
        </div>
      )}
    </Link>
  );
}
