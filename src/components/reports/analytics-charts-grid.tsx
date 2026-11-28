"use client";

import React from "react";
import {
  Award,
  BarChart3,
  ClipboardList,
  MapPin,
  Package,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  AnalyticsChartPoint,
  AnalyticsRankedItem,
} from "@/config/reports.config";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency, formatNumber } from "@/lib/utils";

export interface AnalyticsChartsGridProps {
  salesTrend: AnalyticsChartPoint[];
  topProducts: AnalyticsRankedItem[];
  topCustomers: AnalyticsRankedItem[];
  salesmanPerformance: AnalyticsRankedItem[];
  cityPerformance: AnalyticsRankedItem[];
}

function RankedLeaderboardCard({
  title,
  description,
  icon: Icon,
  items,
  emptyTitle,
  barClass,
}: {
  title: string;
  description: string;
  icon: typeof Package;
  items: AnalyticsRankedItem[];
  emptyTitle: string;
  barClass: string;
}) {
  return (
    <Card className="space-y-3.5">
      <CardHeader className="mb-1">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div>
            <CardTitle className="text-sm sm:text-base">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>

      {items.length === 0 ? (
        <EmptyState
          icon={Icon}
          compact
          title={emptyTitle}
          description="Real transactions matching your selected filters will populate this ranking."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="space-y-1.5">
              <div className="flex items-start justify-between gap-2 text-xs sm:text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    <span className="mr-1.5 font-mono text-xs text-slate-400">
                      #{idx + 1}
                    </span>
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {item.subtitle} • {formatNumber(item.ordersCount)} order
                    {item.ordersCount === 1 ? "" : "s"}
                    {item.unitsCount !== undefined
                      ? ` • ${formatNumber(item.unitsCount)} units`
                      : ""}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-bold text-slate-900 tabular-nums">
                    {formatCurrency(item.amount)}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {item.sharePercent}%
                  </p>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                  style={{
                    width: `${Math.min(100, Math.max(4, item.sharePercent))}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function AnalyticsChartsGrid({
  salesTrend,
  topProducts,
  topCustomers,
  salesmanPerformance,
  cityPerformance,
}: AnalyticsChartsGridProps) {
  const maxSales = Math.max(...salesTrend.map((d) => d.sales), 1);
  const maxOrders = Math.max(...salesTrend.map((d) => d.orderCount), 1);

  return (
    <div className="space-y-6">
      {/* Row 1: Sales Revenue Chart & Order Count Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sales Revenue Chart */}
        <Card className="flex flex-col justify-between space-y-4">
          <CardHeader className="mb-0">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Sales Revenue Chart</CardTitle>
                <Badge variant="primary">Real Data</Badge>
              </div>
              <CardDescription>
                Daily active sales revenue across your filtered period
              </CardDescription>
            </div>
          </CardHeader>

          {salesTrend.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              compact
              title="No sales recorded in selected range"
              description="Once orders are recorded in PostgreSQL for this filter range, daily revenue bars will render here."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex h-48 items-end gap-2 sm:gap-3 pt-6">
                {salesTrend.map((pt) => {
                  const heightPct = Math.max(
                    6,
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
                        title={`${pt.label}: ${formatCurrency(pt.sales)}`}
                        className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-[#0F172A] to-blue-600 transition-all duration-200 group-hover:from-blue-700 group-hover:to-blue-400"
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

        {/* Order Count Chart */}
        <Card className="flex flex-col justify-between space-y-4">
          <CardHeader className="mb-0">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Order Count Chart</CardTitle>
                <Badge variant="navy">Volume</Badge>
              </div>
              <CardDescription>
                Number of orders placed per day in your filtered range
              </CardDescription>
            </div>
          </CardHeader>

          {salesTrend.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              compact
              title="No order volume in selected range"
              description="Daily order volume bars populate automatically from saved database orders."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex h-48 items-end gap-2 sm:gap-3 pt-6">
                {salesTrend.map((pt) => {
                  const heightPct = Math.max(
                    8,
                    Math.round((pt.orderCount / maxOrders) * 100)
                  );
                  return (
                    <div
                      key={pt.dateKey}
                      className="group relative flex flex-1 flex-col items-center justify-end h-full min-w-0"
                    >
                      <span className="mb-1 text-[10px] font-bold text-emerald-700 tabular-nums">
                        {pt.orderCount}
                      </span>
                      <div
                        title={`${pt.label}: ${pt.orderCount} order(s)`}
                        className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-emerald-600 to-teal-400 transition-all duration-200 group-hover:opacity-90"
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
      </div>

      {/* Row 2: Top Products, Top Customers, Salesman Performance, City Performance */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <RankedLeaderboardCard
          title="Top Products"
          description="Highest revenue & unit velocity products"
          icon={Package}
          items={topProducts}
          emptyTitle="No product sales yet"
          barClass="bg-gradient-to-r from-blue-600 to-sky-400"
        />

        <RankedLeaderboardCard
          title="Top Customers"
          description="Leading customer accounts by purchase value"
          icon={Users}
          items={topCustomers}
          emptyTitle="No customer purchases yet"
          barClass="bg-gradient-to-r from-emerald-600 to-teal-400"
        />

        <RankedLeaderboardCard
          title="Salesman Performance"
          description="Field team sales contribution & order volume"
          icon={UserCheck}
          items={salesmanPerformance}
          emptyTitle="No salesman orders yet"
          barClass="bg-gradient-to-r from-[#0F172A] to-blue-600"
        />

        <RankedLeaderboardCard
          title="City Performance"
          description="Regional sales distribution across cities"
          icon={MapPin}
          items={cityPerformance}
          emptyTitle="No regional sales yet"
          barClass="bg-gradient-to-r from-indigo-600 to-blue-400"
        />
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Award className="h-3.5 w-3.5 text-blue-600" />
        <span>
          All charts and rankings reflect real PostgreSQL database records with
          active filters applied.
        </span>
      </div>
    </div>
  );
}
