"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  FilterX,
  Loader2,
  PackageCheck,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Store,
  Truck,
  Users,
  XCircle,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderStatus } from "@/db/schema";
import type { CityWithStats } from "@/services/city.service";
import type { CustomerDTO } from "@/services/customer.service";
import type {
  OrderDetailsDTO,
  OrderListItemDTO,
  OrderListResponse,
  TeamOrderActivitySummary,
} from "@/services/order.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input, Select } from "@/components/forms";
import { SearchInput } from "@/components/search";
import type { SalesmanOptionItem } from "@/components/customers/customer-form-modal";
import { SalesmanPolicyModal } from "@/components/salesmen/salesman-policy-modal";
import { useToast } from "@/providers/toast-provider";
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import {
  OrderStatusActionModal,
  type OrderStatusModalMode,
} from "./order-status-action-modal";
import { TeamActivityPanel } from "./team-activity-panel";

export interface OrdersListViewProps {
  initialOrders: OrderListResponse;
  initialTeamActivity: TeamOrderActivitySummary;
  cities: CityWithStats[];
  salesmen: SalesmanOptionItem[];
  customers: CustomerDTO[];
}

type ActiveWorkspaceTab = "orders" | "team";

export function OrdersListView({
  initialOrders,
  initialTeamActivity,
  cities,
  salesmen,
  customers,
}: OrdersListViewProps) {
  const router = useRouter();
  const toast = useToast();

  const [workspaceTab, setWorkspaceTab] =
    useState<ActiveWorkspaceTab>("orders");
  const [data, setData] = useState<OrderListResponse>(initialOrders);
  const [teamActivity, setTeamActivity] =
    useState<TeamOrderActivitySummary>(initialTeamActivity);

  // Comprehensive Task 3 Filter States
  const [search, setSearch] = useState("");
  const [orderNumberFilter, setOrderNumberFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [salesmanFilter, setSalesmanFilter] = useState<string>("all");
  const [customerFilter, setCustomerFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [onlyToday, setOnlyToday] = useState<boolean>(false);
  const [page, setPage] = useState<number>(initialOrders.page || 1);
  const [pageSize, setPageSize] = useState<number>(
    initialOrders.pageSize || 20
  );

  // Sync & Loading States (Task 6)
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(
    initialOrders.summary.lastSyncedAt
  );

  // Action states
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [isPolicyOpen, setIsPolicyOpen] = useState(false);
  const [statusModalState, setStatusModalState] = useState<{
    order: OrderListItemDTO;
    mode: OrderStatusModalMode;
  } | null>(null);

  const duplicateLockRef = useRef<Set<number>>(new Set());

  const fetchCentralData = useCallback(
    async (
      overrides?: Partial<{
        search: string;
        orderNumber: string;
        status: "all" | OrderStatus;
        cityId: string;
        salesmanId: string;
        customerId: string;
        dateFrom: string;
        dateTo: string;
        onlyToday: boolean;
        page: number;
        pageSize: number;
        backgroundSync: boolean;
      }>
    ) => {
      const isBg = Boolean(overrides?.backgroundSync);
      if (isBg) {
        setIsSyncing(true);
      } else {
        setIsLoading(true);
      }
      setSyncError(null);

      try {
        const qSearch =
          overrides?.search !== undefined ? overrides.search : search;
        const qOrdNum =
          overrides?.orderNumber !== undefined
            ? overrides.orderNumber
            : orderNumberFilter;
        const qStatus = overrides?.status ?? statusFilter;
        const qCity = overrides?.cityId ?? cityFilter;
        const qRep = overrides?.salesmanId ?? salesmanFilter;
        const qCust = overrides?.customerId ?? customerFilter;
        const qFrom =
          overrides?.dateFrom !== undefined ? overrides.dateFrom : dateFrom;
        const qTo = overrides?.dateTo !== undefined ? overrides.dateTo : dateTo;
        const qToday =
          overrides?.onlyToday !== undefined ? overrides.onlyToday : onlyToday;
        const qPage = overrides?.page ?? page;
        const qSize = overrides?.pageSize ?? pageSize;

        const ordersUrl = new URL("/api/orders", window.location.origin);
        if (qSearch.trim()) ordersUrl.searchParams.set("search", qSearch.trim());
        if (qOrdNum.trim()) {
          ordersUrl.searchParams.set("orderNumber", qOrdNum.trim());
        }
        if (qStatus !== "all") ordersUrl.searchParams.set("status", qStatus);
        if (qCity !== "all") ordersUrl.searchParams.set("cityId", qCity);
        if (qRep !== "all") ordersUrl.searchParams.set("salesmanId", qRep);
        if (qCust !== "all") ordersUrl.searchParams.set("customerId", qCust);
        if (qFrom.trim()) ordersUrl.searchParams.set("dateFrom", qFrom.trim());
        if (qTo.trim()) ordersUrl.searchParams.set("dateTo", qTo.trim());
        if (qToday) ordersUrl.searchParams.set("onlyToday", "true");
        ordersUrl.searchParams.set("page", String(qPage));
        ordersUrl.searchParams.set("pageSize", String(qSize));

        const [ordersRes, teamRes] = await Promise.all([
          fetch(ordersUrl.toString(), { cache: "no-store" }),
          fetch("/api/orders/team-activity", { cache: "no-store" }),
        ]);

        const ordersPayload =
          (await ordersRes.json()) as ApiResponse<OrderListResponse>;
        const teamPayload =
          (await teamRes.json()) as ApiResponse<TeamOrderActivitySummary>;

        if (!ordersRes.ok || !ordersPayload.success || !ordersPayload.data) {
          throw new Error(
            ordersPayload.error?.message ?? "Failed to synchronize orders."
          );
        }

        setData(ordersPayload.data);
        setLastSyncedAt(ordersPayload.data.summary.lastSyncedAt);

        if (teamRes.ok && teamPayload.success && teamPayload.data) {
          setTeamActivity(teamPayload.data);
        }
      } catch (err) {
        setSyncError(
          getErrorMessage(err, "Team synchronization encountered an error.")
        );
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [
      search,
      orderNumberFilter,
      statusFilter,
      cityFilter,
      salesmanFilter,
      customerFilter,
      dateFrom,
      dateTo,
      onlyToday,
      page,
      pageSize,
    ]
  );

  // Reliable Background Auto-Sync & Tab-Focus Synchronization (Task 6)
  useEffect(() => {
    if (!autoSyncEnabled) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchCentralData({ backgroundSync: true });
      }
    }, 15_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchCentralData({ backgroundSync: true });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [autoSyncEnabled, fetchCentralData]);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(search.trim()) ||
      Boolean(orderNumberFilter.trim()) ||
      statusFilter !== "all" ||
      cityFilter !== "all" ||
      salesmanFilter !== "all" ||
      customerFilter !== "all" ||
      Boolean(dateFrom) ||
      Boolean(dateTo) ||
      onlyToday,
    [
      search,
      orderNumberFilter,
      statusFilter,
      cityFilter,
      salesmanFilter,
      customerFilter,
      dateFrom,
      dateTo,
      onlyToday,
    ]
  );

  const handleResetFilters = () => {
    setSearch("");
    setOrderNumberFilter("");
    setStatusFilter("all");
    setCityFilter("all");
    setSalesmanFilter("all");
    setCustomerFilter("all");
    setDateFrom("");
    setDateTo("");
    setOnlyToday(false);
    setPage(1);
    void fetchCentralData({
      search: "",
      orderNumber: "",
      status: "all",
      cityId: "all",
      salesmanId: "all",
      customerId: "all",
      dateFrom: "",
      dateTo: "",
      onlyToday: false,
      page: 1,
    });
  };

  const handleDashboardCardFilter = (
    targetStatus: "all" | OrderStatus,
    targetToday = false
  ) => {
    setWorkspaceTab("orders");
    setStatusFilter(targetStatus);
    setOnlyToday(targetToday);
    setPage(1);
    void fetchCentralData({
      status: targetStatus,
      onlyToday: targetToday,
      page: 1,
    });
  };

  const handleQuickApprove = async (ord: OrderListItemDTO) => {
    setBusyOrderId(ord.id);
    try {
      const res = await fetch(`/api/orders/${ord.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Failed to approve order.");
      }

      toast.success(
        `Approved ${ord.orderNumber}`,
        "Order marked Confirmed and synchronized with Salesman."
      );
      await fetchCentralData({ backgroundSync: true });
    } catch (err) {
      toast.error("Approval Failed", getErrorMessage(err));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDuplicateOrder = async (ord: OrderListItemDTO) => {
    if (duplicateLockRef.current.has(ord.id)) return;
    duplicateLockRef.current.add(ord.id);
    setBusyOrderId(ord.id);

    try {
      const idempotencyKey = `dup-${ord.id}-${Date.now()}`;
      const res = await fetch(`/api/orders/${ord.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey }),
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to duplicate order.");
      }

      toast.success(
        "Order Duplicated",
        `Created ${payload.data.orderNumber} from ${ord.orderNumber}.`
      );
      router.push(`/orders/${payload.data.id}`);
    } catch (err) {
      toast.error("Duplicate Failed", getErrorMessage(err));
    } finally {
      setBusyOrderId(null);
      duplicateLockRef.current.delete(ord.id);
    }
  };

  const s = data.summary;
  const totalCancelledAndRejected = s.cancelledOrders + s.rejectedOrders;

  // 8 Owner Order Dashboard Cards (Task 1)
  const dashboardCards = [
    {
      id: "all",
      label: "All Orders",
      count: s.totalOrders,
      sub: formatCurrency(s.totalSalesVolume),
      icon: ClipboardList,
      active: statusFilter === "all" && !onlyToday,
      onClick: () => handleDashboardCardFilter("all", false),
      accent: "border-slate-200 text-slate-900",
      iconBg: "bg-[#0F172A] text-white",
    },
    {
      id: "today",
      label: "Today's Orders",
      count: s.todaysOrders,
      sub: formatCurrency(s.todaysSalesVolume),
      icon: CalendarCheck2,
      active: onlyToday,
      onClick: () => handleDashboardCardFilter("all", true),
      accent: "border-blue-200 text-blue-900",
      iconBg: "bg-blue-600 text-white",
    },
    {
      id: "pending",
      label: "Pending Orders",
      count: s.pendingOrders,
      sub: "Awaiting approval",
      icon: Clock,
      active: statusFilter === "pending" && !onlyToday,
      onClick: () => handleDashboardCardFilter("pending", false),
      accent: "border-amber-200 text-amber-900",
      iconBg: "bg-amber-100 text-amber-700",
    },
    {
      id: "confirmed",
      label: "Confirmed Orders",
      count: s.confirmedOrders,
      sub: "Approved by Owner",
      icon: CheckCircle2,
      active: statusFilter === "confirmed" && !onlyToday,
      onClick: () => handleDashboardCardFilter("confirmed", false),
      accent: "border-blue-200 text-blue-900",
      iconBg: "bg-blue-50 text-blue-700",
    },
    {
      id: "processing",
      label: "Processing",
      count: s.processingOrders,
      sub: "Packing in warehouse",
      icon: Settings2,
      active: statusFilter === "processing" && !onlyToday,
      onClick: () => handleDashboardCardFilter("processing", false),
      accent: "border-indigo-200 text-indigo-900",
      iconBg: "bg-indigo-50 text-indigo-700",
    },
    {
      id: "dispatched",
      label: "Dispatched",
      count: s.dispatchedOrders,
      sub: "Out for delivery",
      icon: Truck,
      active: statusFilter === "dispatched" && !onlyToday,
      onClick: () => handleDashboardCardFilter("dispatched", false),
      accent: "border-sky-200 text-sky-900",
      iconBg: "bg-sky-50 text-sky-700",
    },
    {
      id: "delivered",
      label: "Delivered",
      count: s.deliveredOrders,
      sub: "Fulfilled orders",
      icon: PackageCheck,
      active: statusFilter === "delivered" && !onlyToday,
      onClick: () => handleDashboardCardFilter("delivered", false),
      accent: "border-emerald-200 text-emerald-900",
      iconBg: "bg-emerald-50 text-emerald-700",
    },
    {
      id: "cancelled",
      label: "Cancelled",
      count: totalCancelledAndRejected,
      sub: `${s.cancelledOrders} cancelled • ${s.rejectedOrders} rejected`,
      icon: XCircle,
      active:
        (statusFilter === "cancelled" || statusFilter === "rejected") &&
        !onlyToday,
      onClick: () => handleDashboardCardFilter("cancelled", false),
      accent: "border-red-200 text-red-900",
      iconBg: "bg-red-50 text-red-600",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Owner Order Management & Team Control"
        description="Central command center for approving, processing, dispatching, and synchronizing all Salesman & Admin orders."
        badge={{
          label: isSyncing
            ? "Syncing Team Feed..."
            : autoSyncEnabled
            ? "Live Team Sync Active"
            : "Manual Sync Mode",
          variant: syncError ? "danger" : "success",
        }}
        actions={
          <>
            <button
              type="button"
              onClick={() => setAutoSyncEnabled((prev) => !prev)}
              className={cn(
                "min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                autoSyncEnabled
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-600"
              )}
            >
              Auto-Sync: {autoSyncEnabled ? "ON" : "OFF"}
            </button>

            <Button
              variant="outline"
              size="sm"
              isLoading={isLoading || isSyncing}
              onClick={() => void fetchCentralData()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Sync Now
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPolicyOpen(true)}
              leftIcon={<ShieldCheck className="h-4 w-4 text-blue-600" />}
            >
              Team Policy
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

      {/* Sync Error Alert with Retry (Task 6) */}
      {syncError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50/85 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-900">
                Synchronization Issue Detected
              </p>
              <p className="text-xs text-red-700 mt-0.5">{syncError}</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void fetchCentralData()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry Sync
          </Button>
        </div>
      )}

      {/* TASK 1: 8 Interactive Owner Order Dashboard Status Cards */}
      <section aria-label="Owner Order Status Dashboard">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {dashboardCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border bg-white p-3.5 text-left transition-all cursor-pointer",
                  card.active
                    ? "border-blue-600 ring-2 ring-blue-500/20 shadow-sm"
                    : "border-slate-200/85 hover:border-blue-300 hover:shadow-xs"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                      card.iconBg
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  {(isLoading || isSyncing) && card.active && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  )}
                </div>

                <div className="mt-3">
                  <p className="text-xl font-extrabold text-slate-900 tabular-nums">
                    {formatNumber(card.count)}
                  </p>
                  <p className="text-xs font-semibold text-slate-700 truncate mt-0.5">
                    {card.label}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                    {card.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Workspace Mode Switcher: All Orders vs Salesman Team Control */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Owner Order Workspace Mode"
          className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === "orders"}
            onClick={() => setWorkspaceTab("orders")}
            className={cn(
              "flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-all cursor-pointer",
              workspaceTab === "orders"
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Central Order List ({formatNumber(data.total)})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === "team"}
            onClick={() => setWorkspaceTab("team")}
            className={cn(
              "flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-all cursor-pointer",
              workspaceTab === "team"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <Users className="h-4 w-4" />
            <span>
              Salesman Team Control ({teamActivity.salesmen.length})
            </span>
          </button>
        </div>

        <span className="text-xs text-slate-400">
          Last synchronized: {formatDateTime(lastSyncedAt)}
        </span>
      </div>

      {workspaceTab === "team" ? (
        <TeamActivityPanel
          activity={teamActivity}
          isSyncing={isLoading || isSyncing}
          onSelectSalesmanOrders={(selectedRepId) => {
            const repStr = String(selectedRepId);
            setSalesmanFilter(repStr);
            setWorkspaceTab("orders");
            setPage(1);
            void fetchCentralData({ salesmanId: repStr, page: 1 });
          }}
        />
      ) : (
        <>
          {/* TASK 3: Comprehensive Multi-Criteria Filters */}
          <Card className="p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <Input
                  value={orderNumberFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOrderNumberFilter(val);
                    setPage(1);
                    void fetchCentralData({ orderNumber: val, page: 1 });
                  }}
                  placeholder="Filter by Order Number (ORD-...)..."
                  aria-label="Filter by Order Number"
                />
              </div>

              <div className="lg:col-span-4">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  onDebouncedChange={(val) => {
                    setPage(1);
                    void fetchCentralData({ search: val, page: 1 });
                  }}
                  isLoading={isLoading}
                  placeholder="Search customer, shop name, or phone..."
                />
              </div>

              <div className="lg:col-span-2">
                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    const next = e.target.value as "all" | OrderStatus;
                    setStatusFilter(next);
                    setPage(1);
                    void fetchCentralData({ status: next, page: 1 });
                  }}
                  options={[
                    { value: "all", label: "Status: All" },
                    { value: "pending", label: "Pending" },
                    { value: "confirmed", label: "Confirmed" },
                    { value: "processing", label: "Processing" },
                    { value: "dispatched", label: "Dispatched" },
                    { value: "delivered", label: "Delivered" },
                    { value: "rejected", label: "Rejected" },
                    { value: "cancelled", label: "Cancelled" },
                  ]}
                />
              </div>

              <div className="lg:col-span-3">
                <Select
                  aria-label="Filter by salesman"
                  value={salesmanFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSalesmanFilter(next);
                    setPage(1);
                    void fetchCentralData({ salesmanId: next, page: 1 });
                  }}
                  options={[
                    { value: "all", label: "Salesman: All Team" },
                    { value: "direct", label: "Direct / Admin Only" },
                    ...salesmen.map((sItem) => ({
                      value: String(sItem.id),
                      label: `${sItem.name} (${sItem.code})`,
                    })),
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 items-center">
              <div className="lg:col-span-3">
                <Select
                  aria-label="Filter by city"
                  value={cityFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCityFilter(next);
                    setPage(1);
                    void fetchCentralData({ cityId: next, page: 1 });
                  }}
                  options={[
                    { value: "all", label: "City: All Cities" },
                    { value: "unassigned", label: "Unassigned City" },
                    ...cities.map((c) => ({
                      value: String(c.id),
                      label: c.name,
                    })),
                  ]}
                />
              </div>

              <div className="lg:col-span-3">
                <Select
                  aria-label="Filter by customer"
                  value={customerFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCustomerFilter(next);
                    setPage(1);
                    void fetchCentralData({ customerId: next, page: 1 });
                  }}
                  options={[
                    { value: "all", label: "Customer: All Customers" },
                    ...customers.map((cust) => ({
                      value: String(cust.id),
                      label: `${cust.name}${
                        cust.shopName ? ` — ${cust.shopName}` : ""
                      }`,
                    })),
                  ]}
                />
              </div>

              <div className="lg:col-span-2">
                <Input
                  type="date"
                  aria-label="From date"
                  value={dateFrom}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDateFrom(next);
                    setOnlyToday(false);
                    setPage(1);
                    void fetchCentralData({
                      dateFrom: next,
                      onlyToday: false,
                      page: 1,
                    });
                  }}
                />
              </div>

              <div className="lg:col-span-2">
                <Input
                  type="date"
                  aria-label="To date"
                  value={dateTo}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDateTo(next);
                    setOnlyToday(false);
                    setPage(1);
                    void fetchCentralData({
                      dateTo: next,
                      onlyToday: false,
                      page: 1,
                    });
                  }}
                />
              </div>

              <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  {formatNumber(data.total)} match{data.total === 1 ? "" : "es"}
                </span>
                {hasActiveFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleResetFilters}
                    leftIcon={<FilterX className="h-3.5 w-3.5" />}
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {/* TASK 2: Central Order List */}
          {syncError && data.items.length === 0 ? (
            <ErrorState
              title="Unable to synchronize central order list"
              message={syncError}
              onRetry={() => void fetchCentralData()}
            />
          ) : data.items.length === 0 ? (
            <Card>
              <EmptyState
                icon={ClipboardList}
                title={
                  hasActiveFilters
                    ? "No orders match your filter criteria"
                    : "No sales orders submitted yet"
                }
                description={
                  hasActiveFilters
                    ? "Try clearing your date, salesman, city, customer, or status filters."
                    : "Orders submitted from Salesman Android terminals or created by Owner/Admin appear here automatically."
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" onClick={handleResetFilters}>
                      Clear All Filters
                    </Button>
                  ) : (
                    <Link href="/orders/new">
                      <Button
                        variant="primary"
                        leftIcon={<Plus className="h-4 w-4" />}
                      >
                        Create First Order
                      </Button>
                    </Link>
                  )
                }
              />
            </Card>
          ) : (
            <>
              {/* Desktop Order Table */}
              <Card noPadding className="hidden xl:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 pl-6 pr-3">Order Number</th>
                        <th className="px-3 py-3.5">Date</th>
                        <th className="px-3 py-3.5">Customer &amp; Shop Name</th>
                        <th className="px-3 py-3.5">City</th>
                        <th className="px-3 py-3.5">Salesman</th>
                        <th className="px-3 py-3.5 text-center">Products</th>
                        <th className="px-3 py-3.5 text-right">Total</th>
                        <th className="px-3 py-3.5">Status</th>
                        <th className="py-3.5 pl-3 pr-6 text-right">
                          Owner Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.items.map((ord) => {
                        const statusMeta =
                          APP_CONFIG.orders.statuses[ord.status] ??
                          APP_CONFIG.orders.statuses.pending;
                        const isBusy = busyOrderId === ord.id;

                        return (
                          <tr
                            key={ord.id}
                            className="hover:bg-blue-50/25 transition-colors"
                          >
                            <td className="py-4 pl-6 pr-3">
                              <Link
                                href={`/orders/${ord.id}`}
                                className="font-mono font-bold text-slate-900 hover:text-blue-600 block"
                              >
                                {ord.orderNumber}
                              </Link>
                              {ord.createdByRole === "salesman" && (
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600">
                                  <Smartphone className="h-3 w-3" />
                                  Field App
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-4 text-xs text-slate-600 whitespace-nowrap">
                              {formatDateTime(ord.orderDate)}
                            </td>

                            <td className="px-3 py-4">
                              <Link
                                href={`/customers/${ord.customerId}`}
                                className="font-semibold text-slate-900 hover:text-blue-600 block"
                              >
                                {ord.customerName}
                              </Link>
                              <span className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                <Store className="h-3 w-3 text-slate-400 shrink-0" />
                                {ord.shopName || "—"}
                              </span>
                            </td>

                            <td className="px-3 py-4 text-xs font-medium text-slate-700">
                              {ord.cityName || "Unassigned"}
                            </td>

                            <td className="px-3 py-4 text-xs">
                              {ord.salesmanId && ord.salesmanName ? (
                                <Link
                                  href={`/salesmen/${ord.salesmanId}`}
                                  className="font-semibold text-slate-800 hover:text-blue-600"
                                >
                                  {ord.salesmanName}
                                </Link>
                              ) : (
                                <span className="text-slate-400">Direct</span>
                              )}
                            </td>

                            <td className="px-3 py-4 text-center">
                              <span className="inline-flex flex-col items-center">
                                <span className="text-xs font-bold text-slate-900 tabular-nums">
                                  {formatNumber(ord.itemCount)}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {formatNumber(ord.totalUnits)} units
                                </span>
                              </span>
                            </td>

                            <td className="px-3 py-4 text-right font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatCurrency(ord.totalAmount)}
                            </td>

                            <td className="px-3 py-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setStatusModalState({
                                    order: ord,
                                    mode: "change",
                                  })
                                }
                                title="Click to change order status"
                                className="cursor-pointer"
                              >
                                <Badge variant={statusMeta.variant} dot>
                                  {statusMeta.label}
                                </Badge>
                              </button>
                            </td>

                            <td className="py-4 pl-3 pr-6 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                {ord.status === "pending" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleQuickApprove(ord)
                                      }
                                      leftIcon={<Check className="h-3.5 w-3.5" />}
                                      title="Approve Order"
                                    >
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setStatusModalState({
                                          order: ord,
                                          mode: "reject",
                                        })
                                      }
                                      title="Reject Order"
                                      aria-label={`Reject ${ord.orderNumber}`}
                                      className="text-red-600 hover:bg-red-50"
                                    >
                                      <Ban className="h-4 w-4" />
                                    </Button>
                                  </>
                                )}

                                <Link href={`/orders/${ord.id}`}>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    title="View Full Order"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </Button>
                                </Link>

                                <Link href={`/orders/${ord.id}/invoice`}>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Open Invoice"
                                    aria-label={`Invoice for ${ord.orderNumber}`}
                                  >
                                    <Receipt className="h-3.5 w-3.5 text-blue-600" />
                                  </Button>
                                </Link>

                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusy}
                                  onClick={() => void handleDuplicateOrder(ord)}
                                  title="Duplicate Order"
                                  aria-label={`Duplicate ${ord.orderNumber}`}
                                >
                                  <Copy className="h-3.5 w-3.5 text-slate-600" />
                                </Button>

                                <Link href={`/orders/${ord.id}/edit`}>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Edit Order"
                                    aria-label={`Edit ${ord.orderNumber}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-slate-600" />
                                  </Button>
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile & Tablet Order Cards */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:hidden">
                {data.items.map((ord) => {
                  const statusMeta =
                    APP_CONFIG.orders.statuses[ord.status] ??
                    APP_CONFIG.orders.statuses.pending;
                  const isBusy = busyOrderId === ord.id;

                  return (
                    <Card
                      key={ord.id}
                      className="p-4 flex flex-col justify-between space-y-3.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              href={`/orders/${ord.id}`}
                              className="font-mono text-sm font-bold text-slate-900 hover:text-blue-600"
                            >
                              {ord.orderNumber}
                            </Link>
                            <p className="text-[11px] text-slate-400">
                              {formatDateTime(ord.orderDate)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setStatusModalState({
                                order: ord,
                                mode: "change",
                              })
                            }
                            className="cursor-pointer"
                          >
                            <Badge variant={statusMeta.variant} dot>
                              {statusMeta.label}
                            </Badge>
                          </button>
                        </div>

                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-slate-900">
                            {ord.customerName}
                          </p>
                          <p className="text-xs text-slate-600">
                            Shop: <strong>{ord.shopName || "—"}</strong>
                          </p>
                          <p className="text-xs text-slate-500">
                            City: {ord.cityName || "Unassigned"} • Rep:{" "}
                            {ord.salesmanName || "Direct"}
                          </p>
                        </div>

                        <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/85 px-3 py-2 text-xs">
                          <span className="font-semibold text-slate-700">
                            {formatNumber(ord.itemCount)} products (
                            {formatNumber(ord.totalUnits)} units)
                          </span>
                          <span className="text-sm font-extrabold text-blue-700 tabular-nums">
                            {formatCurrency(ord.totalAmount)}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        {ord.status === "pending" && (
                          <div className="grid grid-cols-2 gap-2">
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={isBusy}
                              onClick={() => void handleQuickApprove(ord)}
                              leftIcon={<Check className="h-3.5 w-3.5" />}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                setStatusModalState({
                                  order: ord,
                                  mode: "reject",
                                })
                              }
                              leftIcon={
                                <Ban className="h-3.5 w-3.5 text-red-600" />
                              }
                              className="text-red-600"
                            >
                              Reject
                            </Button>
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <Link href={`/orders/${ord.id}`} className="flex-1">
                            <Button
                              size="sm"
                              variant="outline"
                              fullWidth
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                            >
                              Details
                            </Button>
                          </Link>
                          <Link href={`/orders/${ord.id}/invoice`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Invoice"
                              aria-label={`Invoice ${ord.orderNumber}`}
                            >
                              <Receipt className="h-4 w-4 text-blue-600" />
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              setStatusModalState({
                                order: ord,
                                mode: "change",
                              })
                            }
                          >
                            Status
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleDuplicateOrder(ord)}
                            aria-label={`Duplicate ${ord.orderNumber}`}
                          >
                            <Copy className="h-4 w-4 text-slate-600" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Pagination & Page Size Control */}
              <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <p className="text-xs sm:text-sm text-slate-600">
                    Page <strong>{data.page}</strong> of{" "}
                    <strong>{data.totalPages}</strong> (
                    {formatNumber(data.total)} orders)
                  </p>
                  <div className="w-28">
                    <Select
                      aria-label="Orders per page"
                      value={String(pageSize)}
                      onChange={(e) => {
                        const nextSize = Number(e.target.value) || 20;
                        setPageSize(nextSize);
                        setPage(1);
                        void fetchCentralData({ pageSize: nextSize, page: 1 });
                      }}
                      options={APP_CONFIG.pagination.pageSizeOptions.map(
                        (n) => ({
                          value: String(n),
                          label: `${n} / page`,
                        })
                      )}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={data.page <= 1 || isLoading}
                      onClick={() => {
                        const prev = Math.max(1, data.page - 1);
                        setPage(prev);
                        void fetchCentralData({ page: prev });
                      }}
                      leftIcon={<ChevronLeft className="h-4 w-4" />}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={data.page >= data.totalPages || isLoading}
                      onClick={() => {
                        const next = data.page + 1;
                        setPage(next);
                        void fetchCentralData({ page: next });
                      }}
                      rightIcon={<ChevronRight className="h-4 w-4" />}
                    >
                      Next
                    </Button>
                  </div>
                </Card>
            </>
          )}
        </>
      )}

      {/* Owner Status / Reject / Cancel Modal */}
      <OrderStatusActionModal
        isOpen={Boolean(statusModalState)}
        onClose={() => setStatusModalState(null)}
        orderId={statusModalState?.order.id ?? null}
        orderNumber={statusModalState?.order.orderNumber ?? ""}
        currentStatus={statusModalState?.order.status ?? "pending"}
        currentPaymentStatus={statusModalState?.order.paymentStatus ?? "unpaid"}
        initialInternalNotes={statusModalState?.order.internalNotes}
        mode={statusModalState?.mode ?? "change"}
        onUpdated={() => void fetchCentralData({ backgroundSync: true })}
      />

      {/* Owner / Admin Salesman Policy Modal */}
      <SalesmanPolicyModal
        isOpen={isPolicyOpen}
        onClose={() => setIsPolicyOpen(false)}
      />
    </div>
  );
}
