"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck2,
  ClipboardList,
  Clock,
  CheckCircle2,
  DollarSign,
  TrendingUp,
  Package,
  Users,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { DashboardSummary } from "@/services/dashboard.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { QuickActionsCard } from "./quick-actions-card";
import { SalesChartPlaceholder } from "./sales-chart-placeholder";
import { RecentOrdersCard } from "./recent-orders-card";
import { LowStockCard } from "./low-stock-card";
import { useToast } from "@/providers/toast-provider";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";

export interface DashboardViewProps {
  initialSummary: DashboardSummary;
}

export function DashboardView({ initialSummary }: DashboardViewProps) {
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const toast = useToast();

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const payload = (await response.json()) as ApiResponse<DashboardSummary>;

      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to refresh dashboard metrics."
        );
      }

      setSummary(payload.data);
      toast.success(
        "Dashboard Synced",
        "Latest metrics fetched from PostgreSQL."
      );
    } catch (err) {
      const msg = getErrorMessage(err, "Could not sync dashboard metrics.");
      setRefreshError(msg);
      toast.error("Sync Failed", msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [toast]);

  const { metrics, recentOrders, lowStockItems, system } = summary;

  return (
    <div className="space-y-6">
      {/* Top Executive Header */}
      <PageHeader
        title="Dashboard"
        description="Real-time operational overview of orders, sales revenue, catalog items, and customer accounts."
        badge={{
          label: system.databaseConnected ? "Live Database Connected" : "Offline Mode",
          variant: system.databaseConnected ? "success" : "warning",
        }}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              isLoading={isRefreshing}
              onClick={handleRefresh}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Sync Data
            </Button>
            <Link href="/orders/new">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Create Order
              </Button>
            </Link>
          </>
        }
      />

      {refreshError && (
        <ErrorState
          title="Could not refresh live metrics"
          message={refreshError}
          onRetry={handleRefresh}
        />
      )}

      {/* 8 Executive KPI Stat Cards */}
      <section aria-label="Key Performance Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Today's Orders"
            value={formatNumber(metrics.todaysOrders)}
            subtitle="Orders placed since midnight"
            icon={CalendarCheck2}
            tone="blue"
            badgeText="Today"
            href="/orders"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Total Orders"
            value={formatNumber(metrics.totalOrders)}
            subtitle="Cumulative order volume"
            icon={ClipboardList}
            tone="navy"
            badgeText="All Time"
            href="/orders"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Pending Orders"
            value={formatNumber(metrics.pendingOrders)}
            subtitle="Awaiting confirmation or fulfillment"
            icon={Clock}
            tone="amber"
            badgeText="Queue"
            href="/orders"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Completed Orders"
            value={formatNumber(metrics.completedOrders)}
            subtitle="Fulfilled & finalized orders"
            icon={CheckCircle2}
            tone="emerald"
            badgeText="Fulfilled"
            href="/orders"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Today's Sales"
            value={formatCurrency(metrics.todaysSales)}
            subtitle="Gross active order value today"
            icon={DollarSign}
            tone="blue"
            badgeText="Daily"
            href="/reports"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Monthly Sales"
            value={formatCurrency(metrics.monthlySales)}
            subtitle="Current calendar month revenue"
            icon={TrendingUp}
            tone="indigo"
            badgeText="MTD"
            href="/reports"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Total Products"
            value={formatNumber(metrics.totalProducts)}
            subtitle="SKUs registered in catalog"
            icon={Package}
            tone="sky"
            badgeText="Catalog"
            href="/products"
            isLoading={isRefreshing}
          />

          <StatCard
            title="Total Customers"
            value={formatNumber(metrics.totalCustomers)}
            subtitle="Registered customer accounts"
            icon={Users}
            tone="slate"
            badgeText="Directory"
            href="/customers"
            isLoading={isRefreshing}
          />
        </div>
      </section>

      {/* Quick Actions Bar */}
      <section aria-label="Quick Actions">
        <QuickActionsCard />
      </section>

      {/* Analytics & Inventory Monitoring Grid */}
      <section
        aria-label="Sales Overview and Stock Monitoring"
        className="grid grid-cols-1 gap-6 xl:grid-cols-12"
      >
        <div className="xl:col-span-7">
          <SalesChartPlaceholder
            todaysSales={metrics.todaysSales}
            monthlySales={metrics.monthlySales}
            salesTrend={summary.salesTrend}
          />
        </div>
        <div className="xl:col-span-5">
          <LowStockCard items={lowStockItems} isLoading={isRefreshing} />
        </div>
      </section>

      {/* Recent Orders Section */}
      <section aria-label="Recent Orders">
        <RecentOrdersCard orders={recentOrders} isLoading={isRefreshing} />
      </section>

      {/* Subtle Telemetry Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-400">
        <span>OrderPro Sales &amp; Order Management — Complete Integrated Edition</span>
        <span>Last synced: {formatDateTime(system.lastUpdatedAt)}</span>
      </footer>
    </div>
  );
}
