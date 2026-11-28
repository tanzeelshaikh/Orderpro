"use client";

import React from "react";
import Link from "next/link";
import {
  PlusCircle,
  Smartphone,
  Package,
  UserPlus,
  Warehouse,
  BarChart3,
  ArrowUpRight,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAppUI } from "@/providers/app-provider";
import { cn } from "@/lib/utils";

interface QuickActionItem {
  id: string;
  label: string;
  subtitle: string;
  href?: string;
  onClick?: () => void;
  icon: typeof PlusCircle;
  accent: "primary" | "navy" | "soft";
}

export function QuickActionsCard() {
  useAppUI();

  const actions: QuickActionItem[] = [
    {
      id: "new-order",
      label: "Create Order",
      subtitle: "Start new sales order",
      href: "/orders/new",
      icon: PlusCircle,
      accent: "primary",
    },
    {
      id: "salesman-order",
      label: "Salesman Order",
      subtitle: "Android field terminal",
      href: "/salesman-order",
      icon: Smartphone,
      accent: "navy",
    },
    {
      id: "products",
      label: "Products",
      subtitle: "Catalog & pricing",
      href: "/products",
      icon: Package,
      accent: "soft",
    },
    {
      id: "customers",
      label: "Customers",
      subtitle: "Accounts & territories",
      href: "/customers",
      icon: UserPlus,
      accent: "soft",
    },
    {
      id: "inventory",
      label: "Inventory",
      subtitle: "Stock monitoring",
      href: "/inventory",
      icon: Warehouse,
      accent: "soft",
    },
    {
      id: "reports",
      label: "Sales Reports",
      subtitle: "Revenue analytics",
      href: "/reports",
      icon: BarChart3,
      accent: "soft",
    },
  ];

  return (
    <Card>
      <CardHeader className="mb-3.5">
        <div>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>
            Fast touch-ready shortcuts to primary sales workflows
          </CardDescription>
        </div>
      </CardHeader>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {actions.map((action) => {
          const Icon = action.icon;

          const tileClass = cn(
            "group relative flex flex-col justify-between min-h-[104px] rounded-2xl border p-3.5 text-left transition-all duration-150 active:scale-[0.98] cursor-pointer",
            action.accent === "primary"
              ? "border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-600/20 hover:bg-blue-700"
              : action.accent === "navy"
              ? "border-[#0F172A] bg-[#0F172A] text-white shadow-md shadow-slate-900/15 hover:bg-[#1E293B]"
              : "border-slate-200/85 bg-slate-50/60 text-slate-900 hover:border-blue-300 hover:bg-white hover:shadow-sm"
          );

          const iconWrapClass = cn(
            "flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105",
            action.accent === "primary"
              ? "bg-white/15 text-white"
              : action.accent === "navy"
              ? "bg-blue-500/20 text-blue-300"
              : "bg-blue-50 text-blue-600"
          );

          const content = (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className={iconWrapClass}>
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <ArrowUpRight
                  className={cn(
                    "h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
                    action.accent === "soft" ? "text-slate-400" : "text-white/80"
                  )}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-3">
                <p className="text-xs sm:text-sm font-semibold leading-snug">
                  {action.label}
                </p>
                <p
                  className={cn(
                    "mt-0.5 text-[11px] truncate",
                    action.accent === "soft" ? "text-slate-500" : "text-white/75"
                  )}
                >
                  {action.subtitle}
                </p>
              </div>
            </>
          );

          if (action.href) {
            return (
              <Link key={action.id} href={action.href} className={tileClass}>
                {content}
              </Link>
            );
          }

          return (
            <button
              key={action.id}
              type="button"
              onClick={action.onClick}
              className={tileClass}
            >
              {content}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
