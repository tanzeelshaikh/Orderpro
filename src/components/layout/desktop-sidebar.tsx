"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
} from "lucide-react";
import {
  MAIN_NAV_ITEMS,
  MORE_NAV_ITEMS,
  isMoreRoute,
  isNavItemActive,
} from "@/config/navigation.config";
import { APP_CONFIG } from "@/config/app.config";
import { BrandLogo } from "./brand-logo";
import { useAppUI } from "@/providers/app-provider";
import { cn } from "@/lib/utils";

export function DesktopSidebar() {
  const pathname = usePathname();
  const { isSidebarCollapsed, toggleSidebar } = useAppUI();
  const [isMoreExpanded, setIsMoreExpanded] = useState(true);

  const primaryItems = MAIN_NAV_ITEMS.filter((item) => item.id !== "more");
  const moreRootItem = MAIN_NAV_ITEMS.find((item) => item.id === "more")!;
  const MoreIcon = moreRootItem.icon;
  const moreActive = isMoreRoute(pathname);

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className={cn(
        "no-print hidden lg:flex flex-col shrink-0 bg-[#0B192C] text-slate-300 border-r border-slate-800/80 select-none transition-all duration-200",
        isSidebarCollapsed ? "w-[82px]" : "w-[268px]"
      )}
    >
      {/* Top Brand Header */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-slate-800/80 px-4",
          isSidebarCollapsed ? "justify-center" : "justify-between"
        )}
      >
        <BrandLogo theme="dark" compact={isSidebarCollapsed} />
        {!isSidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Main Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {/* Core Modules */}
        <div className="space-y-1">
          {!isSidebarCollapsed && (
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400/80">
              Main Menu
            </p>
          )}

          {primaryItems.map((item) => {
            const Icon = item.icon;
            const isActive = isNavItemActive(item.href, pathname);

            return (
              <Link
                key={item.id}
                href={item.href}
                title={isSidebarCollapsed ? item.label : undefined}
                className={cn(
                  "group flex items-center min-h-[44px] rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                  isSidebarCollapsed ? "justify-center" : "gap-3",
                  item.isPrimaryCta && !isActive
                    ? "bg-blue-600/15 text-blue-300 border border-blue-500/30 hover:bg-blue-600 hover:text-white hover:border-blue-500"
                    : isActive
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25 font-semibold"
                    : "text-slate-300 hover:bg-slate-800/75 hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0 transition-colors",
                    isActive
                      ? "text-white"
                      : item.isPrimaryCta
                      ? "text-blue-400 group-hover:text-white"
                      : "text-slate-400 group-hover:text-white"
                  )}
                  aria-hidden="true"
                />
                {!isSidebarCollapsed && (
                  <span className="truncate flex-1">{item.label}</span>
                )}
              </Link>
            );
          })}
        </div>

        {/* More Navigation Section */}
        <div className="space-y-1 pt-2 border-t border-slate-800/80">
          {isSidebarCollapsed ? (
            <>
              <Link
                href="/more"
                title="More Modules"
                className={cn(
                  "flex items-center justify-center min-h-[44px] rounded-xl px-3 py-2.5 transition-all",
                  moreActive
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                    : "text-slate-300 hover:bg-slate-800/75 hover:text-white"
                )}
              >
                <MoreIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
              </Link>
              {MORE_NAV_ITEMS.map((subItem) => {
                const SubIcon = subItem.icon;
                const isSubActive =
                  pathname === subItem.href ||
                  pathname.startsWith(`${subItem.href}/`);
                return (
                  <Link
                    key={subItem.id}
                    href={subItem.href}
                    title={subItem.label}
                    className={cn(
                      "flex items-center justify-center min-h-[40px] rounded-xl px-3 py-2 transition-all",
                      isSubActive
                        ? "bg-slate-800 text-blue-400"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                    )}
                  >
                    <SubIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                );
              })}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between px-1">
                <Link
                  href="/more"
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors",
                    pathname === "/more"
                      ? "text-blue-400"
                      : "text-slate-400/90 hover:text-white"
                  )}
                >
                  <MoreIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>More</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsMoreExpanded((prev) => !prev)}
                  aria-expanded={isMoreExpanded}
                  aria-label="Toggle More submenu"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform duration-200",
                      !isMoreExpanded && "-rotate-90"
                    )}
                  />
                </button>
              </div>

              {isMoreExpanded && (
                <div className="space-y-0.5 pt-1">
                  {MORE_NAV_ITEMS.map((subItem) => {
                    const SubIcon = subItem.icon;
                    const isSubActive =
                      pathname === subItem.href ||
                      pathname.startsWith(`${subItem.href}/`);

                    return (
                      <Link
                        key={subItem.id}
                        href={subItem.href}
                        className={cn(
                          "group flex items-center gap-3 min-h-[40px] rounded-xl px-3 py-2 text-sm transition-all duration-150",
                          isSubActive
                            ? "bg-blue-600 text-white font-semibold shadow-sm shadow-blue-600/20"
                            : "text-slate-300/90 hover:bg-slate-800/70 hover:text-white"
                        )}
                      >
                        <SubIcon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isSubActive
                              ? "text-white"
                              : "text-slate-400 group-hover:text-slate-200"
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate flex-1">{subItem.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </nav>

      {/* Sidebar Footer */}
      <div className="border-t border-slate-800/80 p-3">
        {isSidebarCollapsed ? (
          <button
            type="button"
            onClick={toggleSidebar}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="flex w-full h-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3.5 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Database className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>PostgreSQL Ready</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400 truncate">
              {APP_CONFIG.phase}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
