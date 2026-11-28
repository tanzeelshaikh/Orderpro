"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ClipboardList,
  MapPin,
  Package,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { ALL_NAV_ITEMS } from "@/config/navigation.config";
import type { GlobalSearchRecord } from "@/app/api/search/route";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { SearchInput } from "./search-input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useAppUI } from "@/providers/app-provider";

const ENTITY_ICONS = {
  order: ClipboardList,
  product: Package,
  customer: Users,
  salesman: UserCheck,
  city: MapPin,
} as const;

export function GlobalSearchModal() {
  const router = useRouter();
  const { isGlobalSearchOpen, setGlobalSearchOpen } = useAppUI();
  const [query, setQuery] = useState("");
  const [liveRecords, setLiveRecords] = useState<GlobalSearchRecord[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_NAV_ITEMS;
    return ALL_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!isGlobalSearchOpen) return;
    const clean = query.trim();
    if (clean.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(clean)}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );
        const payload = (await res.json()) as ApiResponse<{
          results: GlobalSearchRecord[];
        }>;
        if (!controller.signal.aborted && res.ok && payload.success && payload.data) {
          setLiveRecords(payload.data.results);
        }
      } catch {
        // Ignore aborted search request
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [isGlobalSearchOpen, query]);

  const displayedRecords = query.trim().length >= 2 ? liveRecords : [];

  const handleNavigate = (href: string) => {
    setGlobalSearchOpen(false);
    setQuery("");
    setLiveRecords([]);
    router.push(href);
  };

  return (
    <Modal
      isOpen={isGlobalSearchOpen}
      onClose={() => {
        setGlobalSearchOpen(false);
        setQuery("");
      }}
      title="Global Search & Quick Jump"
      description="Search orders, products, SKUs, customers, salesmen, cities, or modules."
      size="md"
    >
      <div className="space-y-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          isLoading={isSearching}
          autoFocus
          placeholder="Type order #, SKU, customer, city, or module name..."
        />

        {displayedRecords.length === 0 && filteredModules.length === 0 ? (
          <EmptyState
            icon={Search}
            compact
            title="No matching records or modules"
            description={`Nothing matched "${query}". Try searching by Order #, SKU, Customer Name, Shop Name, or Module.`}
          />
        ) : (
          <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
            {displayedRecords.length > 0 && (
              <div className="space-y-1.5">
                <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Database Records ({displayedRecords.length})
                </p>
                {displayedRecords.map((rec) => {
                  const Icon = ENTITY_ICONS[rec.entityType];
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => handleNavigate(rec.href)}
                      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-left transition-all hover:border-blue-200 hover:bg-blue-50/50 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {rec.title}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {rec.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-600 transition-colors" />
                    </button>
                  );
                })}
              </div>
            )}

            {filteredModules.length > 0 && (
              <div className="space-y-1.5">
                <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Workspaces &amp; Modules
                </p>
                {filteredModules.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.href)}
                      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3.5 py-2.5 text-left transition-all hover:border-blue-200 hover:bg-blue-50/50 active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {item.label}
                            </span>
                            <Badge variant="primary">Active</Badge>
                          </div>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
