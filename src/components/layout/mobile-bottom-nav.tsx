"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MAIN_NAV_ITEMS,
  isMoreRoute,
  isNavItemActive,
} from "@/config/navigation.config";
import { useAppUI } from "@/providers/app-provider";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { isMoreDrawerOpen, setMoreDrawerOpen } = useAppUI();

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md lg:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-6 items-center px-1 py-1">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isMore = item.id === "more";

          const isActive = isMore
            ? isMoreDrawerOpen || isMoreRoute(pathname)
            : isNavItemActive(item.href, pathname) && !isMoreDrawerOpen;

          if (isMore) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMoreDrawerOpen(!isMoreDrawerOpen)}
                aria-expanded={isMoreDrawerOpen}
                className={cn(
                  "flex flex-col items-center justify-center min-h-[54px] rounded-xl py-1 px-0.5 transition-all active:scale-95 cursor-pointer",
                  isActive ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                    isActive ? "bg-blue-50 text-blue-600" : "text-slate-500"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="mt-0.5 text-[10px] font-semibold leading-tight truncate max-w-full">
                  {item.shortLabel ?? item.label}
                </span>
              </button>
            );
          }

          return (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setMoreDrawerOpen(false)}
              className={cn(
                "flex flex-col items-center justify-center min-h-[54px] rounded-xl py-1 px-0.5 transition-all active:scale-95",
                isActive ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                  item.isPrimaryCta
                    ? isActive
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                      : "bg-[#0F172A] text-white"
                    : isActive
                    ? "bg-blue-50 text-blue-600"
                    : "text-slate-500"
                )}
              >
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span
                className={cn(
                  "mt-0.5 text-[10px] font-semibold leading-tight truncate max-w-full",
                  item.isPrimaryCta && !isActive && "text-slate-800"
                )}
              >
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
