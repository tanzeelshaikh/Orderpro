import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatCardTone = "navy" | "blue" | "sky" | "emerald" | "amber" | "indigo" | "slate";

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: StatCardTone;
  badgeText?: string;
  href?: string;
  isLoading?: boolean;
}

const toneIconClasses: Record<StatCardTone, string> = {
  navy: "bg-[#0F172A] text-white shadow-sm shadow-slate-900/15",
  blue: "bg-blue-600 text-white shadow-sm shadow-blue-600/20",
  sky: "bg-sky-50 text-sky-700 border border-sky-200/70",
  emerald: "bg-emerald-50 text-emerald-700 border border-emerald-200/70",
  amber: "bg-amber-50 text-amber-700 border border-amber-200/70",
  indigo: "bg-indigo-50 text-indigo-700 border border-indigo-200/70",
  slate: "bg-slate-100 text-slate-700 border border-slate-200/80",
};

const toneBarClasses: Record<StatCardTone, string> = {
  navy: "from-[#0F172A] to-blue-800",
  blue: "from-blue-600 to-blue-400",
  sky: "from-sky-500 to-blue-500",
  emerald: "from-emerald-500 to-teal-500",
  amber: "from-amber-500 to-orange-400",
  indigo: "from-indigo-600 to-blue-500",
  slate: "from-slate-600 to-slate-400",
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "blue",
  badgeText,
  href,
  isLoading = false,
}: StatCardProps) {
  const cardBody = (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-slate-200/85 bg-white p-5",
        "shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] transition-all duration-200",
        href &&
          "hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_12px_28px_-8px_rgba(37,99,235,0.14)] active:scale-[0.99]"
      )}
    >
      <div
        className={cn(
          "absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-90",
          toneBarClasses[tone]
        )}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 truncate">
            {title}
          </p>
          {isLoading ? (
            <div className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <p className="mt-2 text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 tabular-nums">
              {value}
            </p>
          )}
        </div>

        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105",
            toneIconClasses[tone]
          )}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
        {subtitle ? (
          <span className="text-xs text-slate-500 truncate">{subtitle}</span>
        ) : (
          <span className="text-xs text-slate-400">Live metric</span>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {badgeText && (
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {badgeText}
            </span>
          )}
          {href && (
            <ArrowUpRight
              className="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-2xl">
        {cardBody}
      </Link>
    );
  }

  return cardBody;
}
