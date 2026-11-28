"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  BarChart3,
  ClipboardList,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  FilterX,
  Package,
  RefreshCw,
  Table2,
  Wallet,
} from "lucide-react";
import type { OrderStatus } from "@/db/schema";
import type { CategoryWithStats } from "@/services/category.service";
import type { CityWithStats } from "@/services/city.service";
import type { CustomerDTO } from "@/services/customer.service";
import type { ProductDTO } from "@/services/product.service";
import {
  REPORT_CATALOG,
  type ReportColumnDef,
  type ReportResultPayload,
  type ReportType,
} from "@/config/reports.config";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FormField, Input, Select } from "@/components/forms";
import type { SalesmanOptionItem } from "@/components/customers/customer-form-modal";
import { useToast } from "@/providers/toast-provider";
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import { AnalyticsChartsGrid } from "./analytics-charts-grid";

export interface ReportsViewProps {
  initialReport: ReportResultPayload;
  cities: CityWithStats[];
  salesmen: SalesmanOptionItem[];
  customers: CustomerDTO[];
  categories: CategoryWithStats[];
  products: ProductDTO[];
}

const REPORT_TYPES_LIST = Object.keys(REPORT_CATALOG) as ReportType[];

function renderFormattedCell(
  val: string | number | null | undefined,
  col: ReportColumnDef
) {
  if (val === null || val === undefined || val === "") return "—";

  if (col.format === "currency") {
    return formatCurrency(Number(val) || 0);
  }
  if (col.format === "number") {
    return formatNumber(Number(val) || 0);
  }
  if (col.format === "percent") {
    return `${val}%`;
  }
  if (col.format === "status") {
    const str = String(val);
    const lower = str.toLowerCase();
    const variant =
      lower.includes("deliver") ||
      lower.includes("complet") ||
      lower.includes("in stock")
        ? ("success" as const)
        : lower.includes("pend") || lower.includes("low")
        ? ("warning" as const)
        : lower.includes("cancel") ||
          lower.includes("reject") ||
          lower.includes("out")
        ? ("danger" as const)
        : ("primary" as const);
    return (
      <Badge variant={variant} dot>
        {str}
      </Badge>
    );
  }
  return String(val);
}

export function ReportsView({
  initialReport,
  cities,
  salesmen,
  customers,
  categories,
  products,
}: ReportsViewProps) {
  const toast = useToast();

  const [report, setReport] = useState<ReportResultPayload>(initialReport);
  const [viewMode, setViewMode] = useState<"both" | "table" | "analytics">(
    "both"
  );

  // Report Type + All 8 Required Filters (Task 1 & Task 2)
  const [reportType, setReportType] = useState<ReportType>(
    initialReport.reportType
  );
  const [startDate, setStartDate] = useState<string>(
    initialReport.appliedFilters.startDate ?? ""
  );
  const [endDate, setEndDate] = useState<string>(
    initialReport.appliedFilters.endDate ?? ""
  );
  const [cityId, setCityId] = useState<string>("all");
  const [salesmanId, setSalesmanId] = useState<string>("all");
  const [customerId, setCustomerId] = useState<string>("all");
  const [categoryId, setCategoryId] = useState<string>("all");
  const [productId, setProductId] = useState<string>("all");
  const [status, setStatus] = useState<"all" | OrderStatus>("all");

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const buildReportUrl = useCallback(
    (
      basePath: string,
      overrides?: Partial<{
        reportType: ReportType;
        startDate: string;
        endDate: string;
        cityId: string;
        salesmanId: string;
        customerId: string;
        categoryId: string;
        productId: string;
        status: "all" | OrderStatus;
        format: "pdf" | "csv" | "xlsx";
      }>
    ) => {
      const url = new URL(basePath, window.location.origin);
      const rType = overrides?.reportType ?? reportType;
      const sDate =
        overrides?.startDate !== undefined ? overrides.startDate : startDate;
      const eDate =
        overrides?.endDate !== undefined ? overrides.endDate : endDate;
      const cId = overrides?.cityId ?? cityId;
      const smId = overrides?.salesmanId ?? salesmanId;
      const custId = overrides?.customerId ?? customerId;
      const catId = overrides?.categoryId ?? categoryId;
      const prodId = overrides?.productId ?? productId;
      const st = overrides?.status ?? status;

      url.searchParams.set("reportType", rType);
      if (sDate.trim()) url.searchParams.set("startDate", sDate.trim());
      if (eDate.trim()) url.searchParams.set("endDate", eDate.trim());
      if (cId !== "all") url.searchParams.set("cityId", cId);
      if (smId !== "all") url.searchParams.set("salesmanId", smId);
      if (custId !== "all") url.searchParams.set("customerId", custId);
      if (catId !== "all") url.searchParams.set("categoryId", catId);
      if (prodId !== "all") url.searchParams.set("productId", prodId);
      if (st !== "all") url.searchParams.set("status", st);
      if (overrides?.format) url.searchParams.set("format", overrides.format);

      return url.toString();
    },
    [
      reportType,
      startDate,
      endDate,
      cityId,
      salesmanId,
      customerId,
      categoryId,
      productId,
      status,
    ]
  );

  const fetchReport = useCallback(
    async (
      overrides?: Partial<{
        reportType: ReportType;
        startDate: string;
        endDate: string;
        cityId: string;
        salesmanId: string;
        customerId: string;
        categoryId: string;
        productId: string;
        status: "all" | OrderStatus;
      }>
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const url = buildReportUrl("/api/reports", overrides);
        const res = await fetch(url, { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<ReportResultPayload>;
        if (!res.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Failed to generate report."
          );
        }
        setReport(payload.data);
      } catch (err) {
        setLoadError(getErrorMessage(err, "Unable to generate report."));
      } finally {
        setIsLoading(false);
      }
    },
    [buildReportUrl]
  );

  const hasActiveFilters = useMemo(
    () =>
      Boolean(startDate) ||
      Boolean(endDate) ||
      cityId !== "all" ||
      salesmanId !== "all" ||
      customerId !== "all" ||
      categoryId !== "all" ||
      productId !== "all" ||
      status !== "all",
    [
      startDate,
      endDate,
      cityId,
      salesmanId,
      customerId,
      categoryId,
      productId,
      status,
    ]
  );

  const handleResetFilters = () => {
    setStartDate("");
    setEndDate("");
    setCityId("all");
    setSalesmanId("all");
    setCustomerId("all");
    setCategoryId("all");
    setProductId("all");
    setStatus("all");
    void fetchReport({
      startDate: "",
      endDate: "",
      cityId: "all",
      salesmanId: "all",
      customerId: "all",
      categoryId: "all",
      productId: "all",
      status: "all",
    });
  };

  const applyQuickDatePreset = (preset: "today" | "7d" | "month" | "all") => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);

    if (preset === "all") {
      setStartDate("");
      setEndDate("");
      void fetchReport({ startDate: "", endDate: "" });
      return;
    }

    if (preset === "today") {
      setStartDate(todayIso);
      setEndDate(todayIso);
      void fetchReport({ startDate: todayIso, endDate: todayIso });
      return;
    }

    if (preset === "7d") {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      const fromIso = d.toISOString().slice(0, 10);
      setStartDate(fromIso);
      setEndDate(todayIso);
      void fetchReport({ startDate: fromIso, endDate: todayIso });
      return;
    }

    const firstOfMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}-01`;
    setStartDate(firstOfMonth);
    setEndDate(todayIso);
    void fetchReport({ startDate: firstOfMonth, endDate: todayIso });
  };

  const handleExport = (format: "pdf" | "csv" | "xlsx") => {
    const exportUrl = buildReportUrl("/api/reports/export", { format });
    window.location.href = exportUrl;
    toast.success(
      `Exporting ${format.toUpperCase()} Report`,
      `Downloading filtered "${report.reportTitle}"...`
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Business Analytics"
        description="Real-time sales, territory, salesman, product, inventory, and receivables reporting with PDF, CSV & Excel exports."
        badge={{ label: "16 Live Reports", variant: "primary" }}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("pdf")}
              leftIcon={<FileText className="h-4 w-4 text-red-600" />}
            >
              Export PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("csv")}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExport("xlsx")}
              leftIcon={<FileSpreadsheet className="h-4 w-4 text-emerald-700" />}
            >
              Export Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isLoading}
              onClick={() => void fetchReport()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {/* Report Type Selector Pills (All 16 Reports) */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3.5">
          <div className="w-full sm:max-w-md">
            <FormField label="Select Report Type" htmlFor="report-type-select">
              <Select
                id="report-type-select"
                value={reportType}
                onChange={(e) => {
                  const nextType = e.target.value as ReportType;
                  setReportType(nextType);
                  void fetchReport({ reportType: nextType });
                }}
                options={REPORT_TYPES_LIST.map((key) => ({
                  value: key,
                  label: REPORT_CATALOG[key].title,
                }))}
              />
            </FormField>
          </div>

          {/* Quick Date Range Presets */}
          <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => applyQuickDatePreset("today")}
            >
              Today
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => applyQuickDatePreset("7d")}
            >
              Last 7 Days
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => applyQuickDatePreset("month")}
            >
              This Month
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => applyQuickDatePreset("all")}
            >
              All Time
            </Button>
          </div>
        </div>

        {/* Scrollable Quick Report Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {REPORT_TYPES_LIST.map((key) => {
            const active = reportType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setReportType(key);
                  void fetchReport({ reportType: key });
                }}
                className={cn(
                  "shrink-0 min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                  active
                    ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-200 hover:bg-white"
                )}
              >
                {REPORT_CATALOG[key].title.replace(" Report", "")}
              </button>
            );
          })}
        </div>

        {/* TASK 2: All 8 Multi-Dimensional Filters */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
          <FormField label="Start Date" htmlFor="rep-start-date">
            <Input
              id="rep-start-date"
              type="date"
              value={startDate}
              onChange={(e) => {
                const next = e.target.value;
                setStartDate(next);
                void fetchReport({ startDate: next });
              }}
            />
          </FormField>

          <FormField label="End Date" htmlFor="rep-end-date">
            <Input
              id="rep-end-date"
              type="date"
              value={endDate}
              onChange={(e) => {
                const next = e.target.value;
                setEndDate(next);
                void fetchReport({ endDate: next });
              }}
            />
          </FormField>

          <FormField label="City" htmlFor="rep-city-filter">
            <Select
              id="rep-city-filter"
              value={cityId}
              onChange={(e) => {
                const next = e.target.value;
                setCityId(next);
                void fetchReport({ cityId: next });
              }}
              options={[
                { value: "all", label: "All Cities" },
                { value: "unassigned", label: "Unassigned City" },
                ...cities.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
            />
          </FormField>

          <FormField label="Salesman" htmlFor="rep-salesman-filter">
            <Select
              id="rep-salesman-filter"
              value={salesmanId}
              onChange={(e) => {
                const next = e.target.value;
                setSalesmanId(next);
                void fetchReport({ salesmanId: next });
              }}
              options={[
                { value: "all", label: "All Salesmen" },
                { value: "unassigned", label: "Direct / Admin" },
                ...salesmen.map((s) => ({
                  value: String(s.id),
                  label: `${s.name} (${s.code})`,
                })),
              ]}
            />
          </FormField>

          <FormField label="Customer" htmlFor="rep-customer-filter">
            <Select
              id="rep-customer-filter"
              value={customerId}
              onChange={(e) => {
                const next = e.target.value;
                setCustomerId(next);
                void fetchReport({ customerId: next });
              }}
              options={[
                { value: "all", label: "All Customers" },
                ...customers.map((cust) => ({
                  value: String(cust.id),
                  label: `${cust.name}${
                    cust.shopName ? ` — ${cust.shopName}` : ""
                  }`,
                })),
              ]}
            />
          </FormField>

          <FormField label="Category" htmlFor="rep-category-filter">
            <Select
              id="rep-category-filter"
              value={categoryId}
              onChange={(e) => {
                const next = e.target.value;
                setCategoryId(next);
                void fetchReport({ categoryId: next });
              }}
              options={[
                { value: "all", label: "All Categories" },
                ...categories.map((cat) => ({
                  value: String(cat.id),
                  label: `${cat.icon ? `${cat.icon} ` : ""}${cat.name}`,
                })),
              ]}
            />
          </FormField>

          <FormField label="Product" htmlFor="rep-product-filter">
            <Select
              id="rep-product-filter"
              value={productId}
              onChange={(e) => {
                const next = e.target.value;
                setProductId(next);
                void fetchReport({ productId: next });
              }}
              options={[
                { value: "all", label: "All Products" },
                ...products.map((prod) => ({
                  value: String(prod.id),
                  label: `${prod.name} (${prod.sku})`,
                })),
              ]}
            />
          </FormField>

          <FormField label="Order Status" htmlFor="rep-status-filter">
            <Select
              id="rep-status-filter"
              value={status}
              onChange={(e) => {
                const next = e.target.value as "all" | OrderStatus;
                setStatus(next);
                void fetchReport({ status: next });
              }}
              options={[
                { value: "all", label: "All Order Statuses" },
                { value: "pending", label: "Pending" },
                { value: "confirmed", label: "Confirmed" },
                { value: "processing", label: "Processing" },
                { value: "dispatched", label: "Dispatched" },
                { value: "delivered", label: "Delivered" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ]}
            />
          </FormField>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-end pt-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={handleResetFilters}
              leftIcon={<FilterX className="h-3.5 w-3.5" />}
            >
              Reset All Report Filters
            </Button>
          </div>
        )}
      </Card>

      {/* Executive Report KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Filtered Net Sales"
          value={formatCurrency(report.kpis.totalRevenue)}
          subtitle={`Avg order: ${formatCurrency(
            report.kpis.averageOrderValue
          )}`}
          icon={DollarSign}
          tone="blue"
          isLoading={isLoading}
        />
        <StatCard
          title="Filtered Orders"
          value={formatNumber(report.kpis.totalOrders)}
          subtitle={`${report.kpis.activeOrders} active • ${report.kpis.pendingOrders} pending`}
          icon={ClipboardList}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Units & Inventory Value"
          value={`${formatNumber(report.kpis.totalUnitsSold)} units`}
          subtitle={`Stock retail: ${formatCurrency(
            report.kpis.totalInventoryRetailValue
          )}`}
          icon={Package}
          tone="emerald"
          isLoading={isLoading}
        />
        <StatCard
          title="Outstanding Receivables"
          value={formatCurrency(report.kpis.totalOutstandingReceivables)}
          subtitle={`${report.kpis.lowStockItemsCount} low-stock alerts`}
          icon={Wallet}
          tone="amber"
          isLoading={isLoading}
        />
      </div>

      {/* View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
          {(
            [
              { id: "both", label: "Report + Charts", icon: BarChart3 },
              { id: "table", label: "Report Table Only", icon: Table2 },
              { id: "analytics", label: "Charts & Rankings", icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={cn(
                  "flex items-center gap-1.5 min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer",
                  viewMode === tab.id
                    ? "bg-[#0F172A] text-white"
                    : "text-slate-600 hover:bg-slate-50"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-xs text-slate-400">
          Generated: {formatDateTime(report.generatedAt)}
        </span>
      </div>

      {loadError ? (
        <ErrorState
          title="Unable to generate report"
          message={loadError}
          onRetry={() => void fetchReport()}
        />
      ) : (
        <>
          {/* Tabular Report View */}
          {(viewMode === "both" || viewMode === "table") && (
            <Card noPadding className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {report.reportTitle}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {report.reportSubtitle} • {formatNumber(report.rows.length)}{" "}
                    row{report.rows.length === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleExport("pdf")}
                    leftIcon={<FileText className="h-3.5 w-3.5 text-red-600" />}
                  >
                    PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleExport("csv")}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleExport("xlsx")}
                    leftIcon={
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                    }
                  >
                    Excel
                  </Button>
                </div>
              </div>

              {report.rows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Table2}
                    compact
                    title="No records found for this report"
                    description="Adjust your date range or entity filters, or record new orders to populate this report."
                  />
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/85 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {report.columns.map((col, idx) => (
                            <th
                              key={col.key}
                              className={cn(
                                "py-3.5 px-4 whitespace-nowrap",
                                idx === 0 && "pl-6",
                                idx === report.columns.length - 1 && "pr-6",
                                col.align === "right" && "text-right",
                                col.align === "center" && "text-center"
                              )}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="hover:bg-blue-50/25 transition-colors"
                          >
                            {report.columns.map((col, cIdx) => (
                              <td
                                key={col.key}
                                className={cn(
                                  "py-3.5 px-4",
                                  cIdx === 0 &&
                                    "pl-6 font-semibold text-slate-900",
                                  cIdx === report.columns.length - 1 &&
                                    "pr-6 font-bold text-slate-900",
                                  col.align === "right" &&
                                    "text-right tabular-nums whitespace-nowrap",
                                  col.align === "center" && "text-center"
                                )}
                              >
                                {renderFormattedCell(row[col.key], col)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Responsive Report Cards */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {report.rows.map((row, rIdx) => (
                      <div key={rIdx} className="p-4 space-y-2">
                        {report.columns.map((col, cIdx) => (
                          <div
                            key={col.key}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="text-slate-500 font-medium">
                              {col.label}
                            </span>
                            <span
                              className={cn(
                                "text-right",
                                cIdx === 0 ||
                                  cIdx === report.columns.length - 1
                                  ? "font-bold text-slate-900"
                                  : "text-slate-700"
                              )}
                            >
                              {renderFormattedCell(row[col.key], col)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          )}

          {/* TASK 3: Visual Analytics Charts & Leaderboards */}
          {(viewMode === "both" || viewMode === "analytics") && (
            <AnalyticsChartsGrid
              salesTrend={report.analytics.salesTrend}
              topProducts={report.analytics.topProducts}
              topCustomers={report.analytics.topCustomers}
              salesmanPerformance={report.analytics.salesmanPerformance}
              cityPerformance={report.analytics.cityPerformance}
            />
          )}
        </>
      )}
    </div>
  );
}
