"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, TrendingUp } from "lucide-react";
import type { DashboardSalesPoint } from "@/services/dashboard.service";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

export interface SalesChartPlaceholderProps {
  todaysSales: number;
  monthlySales: number;
  salesTrend?: DashboardSalesPoint[];
}

export function SalesChartPlaceholder({
  todaysSales,
  monthlySales,
  salesTrend = [],
}: SalesChartPlaceholderProps) {
  const maxSales = Math.max(...salesTrend.map((d) => d.sales), 1);

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader>
        <div>
          <div className="flex items-center gap-2">
            <CardTitle>Sales Overview</CardTitle>
            <Badge variant={salesTrend.length > 0 ? "primary" : "outline"}>
              {salesTrend.length > 0 ? "Live Data" : "Zero Records"}
            </Badge>
          </div>
          <CardDescription>
            Real-time daily revenue trajectory &amp; order volume analytics
          </CardDescription>
        </div>

        <Link href="/reports">
          <Button
            size="sm"
            variant="ghost"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            Full Reports
          </Button>
        </Link>
      </CardHeader>

      {/* Live Revenue Mini Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Today&apos;s Revenue
          </p>
          <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
            {formatCurrency(todaysSales)}
          </p>
        </div>
        <div className="border-l border-slate-200/80 pl-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Monthly Revenue
          </p>
          <p className="mt-0.5 text-lg font-bold text-blue-600 tabular-nums">
            {formatCurrency(monthlySales)}
          </p>
        </div>
      </div>

      {salesTrend.length === 0 ? (
        <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-slate-200 bg-gradient-to-b from-slate-50/50 to-blue-50/25 p-6 min-h-[224px] text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-blue-600 shadow-sm border border-blue-100">
            <BarChart3 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-blue-600" />
            <span>No Sales Recorded Yet</span>
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500 leading-relaxed">
            Daily revenue bars render automatically from real PostgreSQL order
            transactions as orders are created.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 min-h-[224px] flex flex-col justify-end">
          <div className="flex h-44 items-end gap-2 sm:gap-3 pt-6">
            {salesTrend.map((pt) => {
              const heightPct = Math.max(
                8,
                Math.round((pt.sales / maxSales) * 100)
              );
              return (
                <div
                  key={pt.dateKey}
                  className="group relative flex flex-1 flex-col items-center justify-end h-full min-w-0"
                >
                  <span className="mb-1 text-[10px] font-bold text-blue-700 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap tabular-nums">
                    {formatCurrency(pt.sales)}
                  </span>
                  <div
                    title={`${pt.label}: ${formatCurrency(pt.sales)} (${pt.ordersCount} orders)`}
                    className="w-full max-w-[38px] rounded-t-lg bg-gradient-to-t from-[#0F172A] to-blue-600 transition-all duration-200 group-hover:from-blue-700 group-hover:to-blue-400"
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="mt-2 text-[10px] font-medium text-slate-500 truncate max-w-full">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
