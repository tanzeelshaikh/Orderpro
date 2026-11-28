"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, X } from "lucide-react";
import { MORE_NAV_ITEMS, isNavItemActive } from "@/config/navigation.config";
import { useAppUI } from "@/providers/app-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function MoreDrawer() {
  const pathname = usePathname();
  const { isMoreDrawerOpen, setMoreDrawerOpen } = useAppUI();

  if (!isMoreDrawerOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 lg:hidden flex items-end"
      role="dialog"
      aria-modal="true"
      aria-label="More navigation menu"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={() => setMoreDrawerOpen(false)}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full rounded-t-3xl border-t border-slate-200 bg-white px-5 pt-3 pb-8 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-200" />

        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">More Modules</h2>
            <p className="text-xs text-slate-500">
              Master directories, warehouse inventory, reports &amp; settings
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMoreDrawerOpen(false)}
            aria-label="Close More menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {MORE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = isNavItemActive(item.href, pathname);

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setMoreDrawerOpen(false)}
                className={cn(
                  "flex items-center gap-3 min-h-[56px] rounded-2xl border p-3 transition-all active:scale-[0.98]",
                  isActive
                    ? "border-blue-600 bg-blue-50/80 text-blue-700"
                    : "border-slate-200/80 bg-slate-50/50 text-slate-800 hover:border-blue-200 hover:bg-white"
                )}
              >
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                    isActive
                      ? "bg-blue-600 text-white"
                      : "bg-[#0F172A] text-white"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-sm font-semibold truncate">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100">
          <Link
            href="/more"
            onClick={() => setMoreDrawerOpen(false)}
            className="block"
          >
            <Button
              variant="outline"
              fullWidth
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Open Full More Directory
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
