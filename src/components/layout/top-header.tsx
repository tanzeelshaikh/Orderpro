"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Search, Smartphone } from "lucide-react";
import { ALL_NAV_ITEMS, isNavItemActive } from "@/config/navigation.config";
import { BrandLogo } from "./brand-logo";
import { Button } from "@/components/ui/button";
import { useAppUI } from "@/providers/app-provider";

export function TopHeader() {
  const pathname = usePathname();
  const { setGlobalSearchOpen } = useAppUI();

  const currentNav =
    ALL_NAV_ITEMS.find((item) => isNavItemActive(item.href, pathname)) ??
    ALL_NAV_ITEMS[0];

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
      {/* Left: Mobile Logo or Desktop Context */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="lg:hidden">
          <BrandLogo theme="light" />
        </div>

        <div className="hidden lg:flex items-center gap-2.5 text-sm">
          <span className="font-medium text-slate-400">OrderPro</span>
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-slate-900 truncate">
            {currentNav.label}
          </span>
        </div>
      </div>

      {/* Right: Global Search, Salesman Terminal, Create Order CTA */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setGlobalSearchOpen(true)}
          aria-label="Open global search"
          className="hidden md:flex items-center justify-between gap-6 min-h-[40px] w-60 lg:w-72 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-sm text-slate-500 hover:border-blue-300 hover:bg-white transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="truncate">Search orders, SKUs, customers...</span>
          </span>
          <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-400">
            ⌘K
          </kbd>
        </button>

        <Button
          variant="outline"
          size="icon"
          onClick={() => setGlobalSearchOpen(true)}
          aria-label="Search orders, products, and modules"
          className="md:hidden"
        >
          <Search className="h-4 w-4" />
        </Button>

        <Link href="/salesman-order" className="hidden md:inline-flex">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Smartphone className="h-3.5 w-3.5" />}
          >
            Salesman Order
          </Button>
        </Link>

        <Link href="/orders/new" className="hidden sm:inline-flex">
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Create Order
          </Button>
        </Link>
      </div>
    </header>
  );
}
