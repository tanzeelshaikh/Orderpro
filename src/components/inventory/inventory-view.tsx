"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  FilterX,
  History,
  Package,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Warehouse,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CategoryWithStats } from "@/services/category.service";
import type {
  InventoryOverviewResponse,
  InventoryStockItemDTO,
  StockOperationMode,
} from "@/services/inventory.service";
import type { ProductStockStatus } from "@/services/product.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Select } from "@/components/forms";
import { SearchInput } from "@/components/search";
import {
  ProductStockBadge,
  ProductThumbnail,
} from "@/components/products/product-badges";
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import { StockAdjustmentModal } from "./stock-adjustment-modal";

export interface InventoryViewProps {
  initialData: InventoryOverviewResponse;
  categories: CategoryWithStats[];
}

export function InventoryView({ initialData, categories }: InventoryViewProps) {
  const [data, setData] = useState<InventoryOverviewResponse>(initialData);
  const [activeTab, setActiveTab] = useState<"stock" | "movements">("stock");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [stockFilter, setStockFilter] = useState<"all" | ProductStockStatus>(
    "all"
  );
  const [page, setPage] = useState<number>(initialData.page || 1);
  const [pageSize, setPageSize] = useState<number>(20);

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [adjustModal, setAdjustModal] = useState<{
    product: InventoryStockItemDTO;
    mode: StockOperationMode;
  } | null>(null);

  const fetchInventory = useCallback(
    async (
      overrides?: Partial<{
        search: string;
        categoryId: string;
        stockStatus: "all" | ProductStockStatus;
        page: number;
        pageSize: number;
      }>
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const qSearch =
          overrides?.search !== undefined ? overrides.search : search;
        const qCat = overrides?.categoryId ?? categoryFilter;
        const qStock = overrides?.stockStatus ?? stockFilter;
        const qPage = overrides?.page ?? page;
        const qSize = overrides?.pageSize ?? pageSize;

        const url = new URL("/api/inventory", window.location.origin);
        if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
        if (qCat !== "all") url.searchParams.set("categoryId", qCat);
        if (qStock !== "all") url.searchParams.set("stockStatus", qStock);
        url.searchParams.set("page", String(qPage));
        url.searchParams.set("pageSize", String(qSize));

        const res = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<InventoryOverviewResponse>;
        if (!res.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Failed to load inventory."
          );
        }
        setData(payload.data);
      } catch (err) {
        setLoadError(getErrorMessage(err, "Unable to load inventory data."));
      } finally {
        setIsLoading(false);
      }
    },
    [search, categoryFilter, stockFilter, page, pageSize]
  );

  const hasActiveFilters = useMemo(
    () =>
      Boolean(search.trim()) ||
      categoryFilter !== "all" ||
      stockFilter !== "all",
    [search, categoryFilter, stockFilter]
  );

  const handleResetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setStockFilter("all");
    setPage(1);
    void fetchInventory({
      search: "",
      categoryId: "all",
      stockStatus: "all",
      page: 1,
    });
  };

  const alertTotal = data.summary.lowStockCount + data.summary.outOfStockCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Management"
        description="Monitor live warehouse stock quantities, low-stock alerts, cost/retail valuations, incoming restocks, and movement history."
        badge={{ label: "Warehouse Active", variant: "primary" }}
        actions={
          <>
            <Link href="/reports?reportType=low_stock">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
              >
                Low Stock Report
              </Button>
            </Link>
            <Link href="/reports?reportType=inventory">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<BarChart3 className="h-4 w-4 text-blue-600" />}
              >
                Valuation Report
              </Button>
            </Link>
            <Link href="/products">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Package className="h-4 w-4" />}
              >
                Products
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              isLoading={isLoading}
              onClick={() => void fetchInventory()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Sync Stock
            </Button>
          </>
        }
      />

      {/* Warehouse KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Units in Stock"
          value={formatNumber(data.summary.totalUnitsInStock)}
          subtitle={`Across ${formatNumber(data.summary.totalSkus)} SKUs`}
          icon={Warehouse}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Stock Alerts"
          value={formatNumber(alertTotal)}
          subtitle={`${data.summary.lowStockCount} low • ${data.summary.outOfStockCount} out of stock`}
          icon={AlertTriangle}
          tone={alertTotal > 0 ? "amber" : "emerald"}
          isLoading={isLoading}
        />
        <StatCard
          title="Stock Cost Valuation"
          value={formatCurrency(data.summary.totalCostValuation)}
          subtitle="Based on purchase cost price"
          icon={DollarSign}
          tone="sky"
          isLoading={isLoading}
        />
        <StatCard
          title="Stock Retail Valuation"
          value={formatCurrency(data.summary.totalRetailValuation)}
          subtitle="Based on retail selling price"
          icon={DollarSign}
          tone="blue"
          isLoading={isLoading}
        />
      </div>

      {/* Segmented Tab Switcher: Stock Levels vs Movement Ledger */}
      <div
        role="tablist"
        aria-label="Inventory views"
        className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "stock"}
          onClick={() => setActiveTab("stock")}
          className={cn(
            "flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-all cursor-pointer",
            activeTab === "stock"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Warehouse className="h-4 w-4" />
          <span>Product Stock Levels ({formatNumber(data.total)})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "movements"}
          onClick={() => setActiveTab("movements")}
          className={cn(
            "flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-all cursor-pointer",
            activeTab === "movements"
              ? "bg-blue-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <History className="h-4 w-4" />
          <span>Movement Ledger ({data.recentMovements.length})</span>
        </button>
      </div>

      {activeTab === "movements" ? (
        <Card
          noPadding={data.recentMovements.length > 0}
          className="overflow-hidden"
        >
          {data.recentMovements.length === 0 ? (
            <EmptyState
              icon={History}
              title="No stock movements recorded yet"
              description="Restocks, manual adjustments, order allocations, and cancellations will be logged here automatically."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentMovements.map((mov) => {
                const isPositive = mov.quantityChange > 0;
                const badgeVariant =
                  mov.movementType === "in"
                    ? ("success" as const)
                    : mov.movementType === "order" || mov.movementType === "out"
                    ? ("warning" as const)
                    : ("primary" as const);

                return (
                  <div
                    key={mov.id}
                    className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                          isPositive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        )}
                      >
                        {isPositive ? (
                          <ArrowUpCircle className="h-5 w-5" />
                        ) : (
                          <ArrowDownCircle className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/products/${mov.productId}`}
                            className="font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {mov.productName}
                          </Link>
                          <span className="font-mono text-xs text-slate-500">
                            {mov.sku}
                          </span>
                          <Badge variant={badgeVariant} className="capitalize">
                            {mov.movementType}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {mov.notes || "Stock movement"}
                          {mov.referenceId ? ` • Ref: ${mov.referenceId}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:block sm:text-right shrink-0">
                      <p
                        className={cn(
                          "text-sm font-extrabold tabular-nums",
                          isPositive ? "text-emerald-700" : "text-amber-700"
                        )}
                      >
                        {isPositive
                          ? `+${formatNumber(mov.quantityChange)}`
                          : formatNumber(mov.quantityChange)}{" "}
                        {mov.unit}{" "}
                        <span className="font-normal text-xs text-slate-400">
                          ({mov.previousStock} → {mov.newStock})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatDateTime(mov.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <>
          {/* Search & Stock Filters */}
          <Card className="p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-center">
              <div className="lg:col-span-4">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  onDebouncedChange={(val) => {
                    setPage(1);
                    void fetchInventory({ search: val, page: 1 });
                  }}
                  isLoading={isLoading}
                  placeholder="Search product name, SKU, or barcode..."
                />
              </div>

              <div className="lg:col-span-3">
                <Select
                  aria-label="Filter stock by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategoryFilter(next);
                    setPage(1);
                    void fetchInventory({ categoryId: next, page: 1 });
                  }}
                  options={[
                    { value: "all", label: "All Categories" },
                    { value: "uncategorized", label: "Uncategorized" },
                    ...categories.map((cat) => ({
                      value: String(cat.id),
                      label: `${cat.icon ? `${cat.icon} ` : ""}${cat.name}`,
                    })),
                  ]}
                />
              </div>

              <div className="lg:col-span-3">
                <Select
                  aria-label="Filter by stock status"
                  value={stockFilter}
                  onChange={(e) => {
                    const next = e.target.value as "all" | ProductStockStatus;
                    setStockFilter(next);
                    setPage(1);
                    void fetchInventory({ stockStatus: next, page: 1 });
                  }}
                  options={[
                    { value: "all", label: "Stock Health: All Items" },
                    { value: "low_stock", label: "Low Stock Alerts" },
                    { value: "out_of_stock", label: "Out of Stock (0)" },
                    { value: "in_stock", label: "Healthy Stock" },
                  ]}
                />
              </div>

              <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
                <Select
                  aria-label="Rows per page"
                  value={String(pageSize)}
                  onChange={(e) => {
                    const nextSize = Number(e.target.value) || 20;
                    setPageSize(nextSize);
                    setPage(1);
                    void fetchInventory({ pageSize: nextSize, page: 1 });
                  }}
                  options={APP_CONFIG.pagination.pageSizeOptions.map((n) => ({
                    value: String(n),
                    label: `${n} / page`,
                  }))}
                />
                {hasActiveFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleResetFilters}
                    title="Reset Filters"
                  >
                    <FilterX className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {loadError ? (
            <ErrorState
              title="Unable to load warehouse stock"
              message={loadError}
              onRetry={() => void fetchInventory()}
            />
          ) : data.items.length === 0 ? (
            <Card>
              <EmptyState
                icon={Warehouse}
                title={
                  hasActiveFilters
                    ? "No products match your stock filters"
                    : "No products in warehouse catalog"
                }
                description={
                  hasActiveFilters
                    ? "Try clearing your search or stock status filter."
                    : "Add products in the Products module to begin managing stock levels."
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" onClick={handleResetFilters}>
                      Clear Filters
                    </Button>
                  ) : (
                    <Link href="/products">
                      <Button variant="primary">Go to Products</Button>
                    </Link>
                  )
                }
              />
            </Card>
          ) : (
            <>
              {/* Desktop Stock Table */}
              <Card noPadding className="hidden lg:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 pl-6 pr-4">Product &amp; SKU</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-4 py-3.5">Stock Level</th>
                        <th className="px-4 py-3.5 text-right">Cost Value</th>
                        <th className="px-4 py-3.5 text-right">Retail Value</th>
                        <th className="py-3.5 pl-4 pr-6 text-right">
                          Stock Controls
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.items.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-blue-50/25 transition-colors"
                        >
                          <td className="py-4 pl-6 pr-4">
                            <div className="flex items-center gap-3">
                              <ProductThumbnail
                                imageUrl={item.imageUrl}
                                name={item.name}
                                size="sm"
                              />
                              <div>
                                <Link
                                  href={`/products/${item.id}`}
                                  className="font-semibold text-slate-900 hover:text-blue-600 block"
                                >
                                  {item.name}
                                </Link>
                                <span className="font-mono text-xs text-slate-500">
                                  {item.sku}
                                  {item.barcode ? ` • ${item.barcode}` : ""}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            {item.categoryName ? (
                              <Badge variant="primary">
                                {item.categoryIcon
                                  ? `${item.categoryIcon} `
                                  : ""}
                                {item.categoryName}
                              </Badge>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Uncategorized
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4">
                            <ProductStockBadge
                              currentStock={item.currentStock}
                              minimumStock={item.minimumStock}
                              unit={item.unit}
                              stockStatus={item.stockStatus}
                              showMin
                            />
                          </td>

                          <td className="px-4 py-4 text-right font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                            {formatCurrency(item.costValuation)}
                          </td>

                          <td className="px-4 py-4 text-right font-bold text-blue-700 tabular-nums whitespace-nowrap">
                            {formatCurrency(item.retailValuation)}
                          </td>

                          <td className="py-4 pl-4 pr-6 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  setAdjustModal({
                                    product: item,
                                    mode: "restock",
                                  })
                                }
                                leftIcon={<Plus className="h-3.5 w-3.5" />}
                              >
                                Restock
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setAdjustModal({
                                    product: item,
                                    mode: "set_exact",
                                  })
                                }
                                leftIcon={
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                }
                              >
                                Adjust
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile Stock Cards */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:hidden">
                {data.items.map((item) => (
                  <Card
                    key={item.id}
                    className="p-4 flex flex-col justify-between space-y-3.5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <ProductThumbnail
                          imageUrl={item.imageUrl}
                          name={item.name}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/products/${item.id}`}
                            className="text-base font-bold text-slate-900 hover:text-blue-600 block truncate"
                          >
                            {item.name}
                          </Link>
                          <p className="font-mono text-xs text-slate-500">
                            {item.sku}
                          </p>
                        </div>
                      </div>

                      <ProductStockBadge
                        currentStock={item.currentStock}
                        minimumStock={item.minimumStock}
                        unit={item.unit}
                        stockStatus={item.stockStatus}
                        showMin
                      />

                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Cost Value
                          </span>
                          <span className="font-bold text-slate-800 tabular-nums">
                            {formatCurrency(item.costValuation)}
                          </span>
                        </div>
                        <div className="border-l border-slate-200/70">
                          <span className="text-[10px] font-bold uppercase text-blue-600 block">
                            Retail Value
                          </span>
                          <span className="font-bold text-blue-700 tabular-nums">
                            {formatCurrency(item.retailValuation)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <Button
                        size="sm"
                        variant="primary"
                        className="flex-1"
                        onClick={() =>
                          setAdjustModal({ product: item, mode: "restock" })
                        }
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Restock
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() =>
                          setAdjustModal({ product: item, mode: "set_exact" })
                        }
                        leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                      >
                        Adjust
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>

              {data.totalPages > 1 && (
                <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-slate-600">
                    Page <strong>{data.page}</strong> of{" "}
                    <strong>{data.totalPages}</strong> (
                    {formatNumber(data.total)} items)
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={data.page <= 1 || isLoading}
                      onClick={() => {
                        const prev = Math.max(1, data.page - 1);
                        setPage(prev);
                        void fetchInventory({ page: prev });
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
                        void fetchInventory({ page: next });
                      }}
                      rightIcon={<ChevronRight className="h-4 w-4" />}
                    >
                      Next
                    </Button>
                  </div>
                </Card>
              )}
            </>
          )}
        </>
      )}

      <StockAdjustmentModal
        isOpen={Boolean(adjustModal)}
        onClose={() => setAdjustModal(null)}
        product={adjustModal?.product ?? null}
        defaultMode={adjustModal?.mode ?? "restock"}
        onAdjusted={() => void fetchInventory()}
      />
    </div>
  );
}
