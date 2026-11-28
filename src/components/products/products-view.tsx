"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Download,
  Eye,
  FileSpreadsheet,
  FilterX,
  Package,
  Pencil,
  Plus,
  Tags,
  Trash2,
  Upload,
} from "lucide-react";
import type { CategoryWithStats } from "@/services/category.service";
import type {
  ProductDTO,
  ProductListResponse,
  ProductSearchField,
  ProductSortOption,
  ProductStockStatus,
} from "@/services/product.service";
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
import { APP_CONFIG } from "@/config/app.config";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  formatCurrency,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import { ProductStockBadge, ProductThumbnail } from "./product-badges";
import { ProductFormModal } from "./product-form-modal";
import { ProductDetailsModal } from "./product-details-modal";
import { BulkImportModal } from "./bulk-import-modal";

export interface ProductsViewProps {
  initialProducts: ProductListResponse;
  initialCategories: CategoryWithStats[];
  initialCategoryFilter?: string;
  unitOptions?: string[];
  defaultUnit?: string;
  defaultMinimumStock?: number;
}

export function ProductsView({
  initialProducts,
  initialCategories,
  initialCategoryFilter = "all",
  unitOptions,
  defaultUnit,
  defaultMinimumStock,
}: ProductsViewProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [catalog, setCatalog] = useState<ProductListResponse>(initialProducts);
  const [categories, setCategories] =
    useState<CategoryWithStats[]>(initialCategories);

  // Filter & pagination state
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState<ProductSearchField>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>(
    initialCategoryFilter || "all"
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [stockFilter, setStockFilter] = useState<"all" | ProductStockStatus>(
    "all"
  );
  const [sortBy, setSortBy] = useState<ProductSortOption>("newest");
  const [page, setPage] = useState<number>(initialProducts.page || 1);
  const [pageSize, setPageSize] = useState<number>(
    initialProducts.pageSize || 20
  );

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [viewingProduct, setViewingProduct] = useState<ProductDTO | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  const buildQueryUrl = useCallback(
    (
      basePath: string,
      overrides?: Partial<{
        search: string;
        searchField: ProductSearchField;
        categoryId: string;
        status: "all" | "active" | "inactive";
        stockStatus: "all" | ProductStockStatus;
        sortBy: ProductSortOption;
        page: number;
        pageSize: number;
        format: "csv" | "xlsx";
      }>
    ) => {
      const url = new URL(basePath, window.location.origin);
      const qSearch = overrides?.search !== undefined ? overrides.search : search;
      const qField = overrides?.searchField ?? searchField;
      const qCat = overrides?.categoryId ?? categoryFilter;
      const qStatus = overrides?.status ?? statusFilter;
      const qStock = overrides?.stockStatus ?? stockFilter;
      const qSort = overrides?.sortBy ?? sortBy;
      const qPage = overrides?.page ?? page;
      const qSize = overrides?.pageSize ?? pageSize;

      if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
      if (qField !== "all") url.searchParams.set("searchField", qField);
      if (qCat !== "all") url.searchParams.set("categoryId", qCat);
      if (qStatus !== "all") url.searchParams.set("status", qStatus);
      if (qStock !== "all") url.searchParams.set("stockStatus", qStock);
      if (qSort !== "newest") url.searchParams.set("sortBy", qSort);
      if (basePath === "/api/products") {
        url.searchParams.set("page", String(qPage));
        url.searchParams.set("pageSize", String(qSize));
      }
      if (overrides?.format) {
        url.searchParams.set("format", overrides.format);
      }

      return url.toString();
    },
    [
      search,
      searchField,
      categoryFilter,
      statusFilter,
      stockFilter,
      sortBy,
      page,
      pageSize,
    ]
  );

  const fetchCatalog = useCallback(
    async (
      overrides?: Partial<{
        search: string;
        searchField: ProductSearchField;
        categoryId: string;
        status: "all" | "active" | "inactive";
        stockStatus: "all" | ProductStockStatus;
        sortBy: ProductSortOption;
        page: number;
        pageSize: number;
      }>
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const requestUrl = buildQueryUrl("/api/products", overrides);
        const response = await fetch(requestUrl, { cache: "no-store" });
        const payload =
          (await response.json()) as ApiResponse<ProductListResponse>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(payload.error?.message ?? "Failed to load products.");
        }
        setCatalog(payload.data);
      } catch (err) {
        setLoadError(getErrorMessage(err, "Unable to fetch product catalog."));
      } finally {
        setIsLoading(false);
      }
    },
    [buildQueryUrl]
  );

  const refreshCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/categories", { cache: "no-store" });
      const payload = (await res.json()) as ApiResponse<{
        items: CategoryWithStats[];
      }>;
      if (res.ok && payload.success && payload.data) {
        setCategories(payload.data.items);
      }
    } catch {
      // Non-critical background category refresh
    }
  }, []);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(search.trim()) ||
      searchField !== "all" ||
      categoryFilter !== "all" ||
      statusFilter !== "all" ||
      stockFilter !== "all" ||
      sortBy !== "newest",
    [search, searchField, categoryFilter, statusFilter, stockFilter, sortBy]
  );

  const handleResetFilters = () => {
    setSearch("");
    setSearchField("all");
    setCategoryFilter("all");
    setStatusFilter("all");
    setStockFilter("all");
    setSortBy("newest");
    setPage(1);
    void fetchCatalog({
      search: "",
      searchField: "all",
      categoryId: "all",
      status: "all",
      stockStatus: "all",
      sortBy: "newest",
      page: 1,
    });
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const exportUrl = buildQueryUrl("/api/products/export", { format });
    window.location.href = exportUrl;
    toast.info(
      `Exporting ${format.toUpperCase()}`,
      "Your product catalog download is starting."
    );
  };

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (prod: ProductDTO) => {
    setEditingProduct(prod);
    setIsFormOpen(true);
  };

  const handleDeleteProduct = async (prod: ProductDTO) => {
    const approved = await confirm({
      title: `Delete "${prod.name}"?`,
      description: `Product "${prod.name}" (SKU: ${prod.sku}) will be permanently deleted from your catalog.`,
      confirmLabel: "Delete Product",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!approved) return;

    try {
      const response = await fetch(`/api/products/${prod.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as ApiResponse<{
        deletedId: number;
      }>;

      if (!response.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Failed to delete product.");
      }

      toast.success(
        "Product Deleted",
        `"${prod.name}" (${prod.sku}) has been removed.`
      );
      await fetchCatalog();
      await refreshCategories();
    } catch (err) {
      toast.error(
        "Delete Blocked",
        getErrorMessage(err, "Unable to delete product.")
      );
    }
  };

  const alertStockTotal =
    catalog.summary.lowStockCount + catalog.summary.outOfStockCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Management"
        description="Manage SKUs, barcodes, categories, purchase/wholesale/retail prices, stock thresholds, and bulk imports."
        badge={{ label: "Catalog Active", variant: "primary" }}
        actions={
          <>
            <Link href="/categories">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Tags className="h-4 w-4" />}
              >
                Categories ({categories.length})
              </Button>
            </Link>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("csv")}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export CSV
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("xlsx")}
              leftIcon={<FileSpreadsheet className="h-4 w-4 text-emerald-600" />}
            >
              Export Excel
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsBulkImportOpen(true)}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              Import
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenCreate}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Product
            </Button>
          </>
        }
      />

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Products"
          value={formatNumber(catalog.summary.totalProducts)}
          subtitle="Registered catalog items"
          icon={Package}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Active Products"
          value={formatNumber(catalog.summary.activeProducts)}
          subtitle="Available for sales orders"
          icon={CheckCircle2}
          tone="emerald"
          isLoading={isLoading}
        />
        <StatCard
          title="Stock Alerts"
          value={formatNumber(alertStockTotal)}
          subtitle={`${catalog.summary.lowStockCount} low • ${catalog.summary.outOfStockCount} out of stock`}
          icon={AlertTriangle}
          tone="amber"
          isLoading={isLoading}
        />
        <StatCard
          title="Inventory Retail Value"
          value={formatCurrency(catalog.summary.inventoryRetailValue)}
          subtitle={`Cost value: ${formatCurrency(catalog.summary.inventoryCostValue)}`}
          icon={DollarSign}
          tone="blue"
          isLoading={isLoading}
        />
      </div>

      {/* Search & Multi-Filter Control Card */}
      <Card className="p-4 sm:p-5 space-y-3.5">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <SearchInput
              value={search}
              onChange={setSearch}
              onDebouncedChange={(val) => {
                setPage(1);
                void fetchCatalog({ search: val, page: 1 });
              }}
              isLoading={isLoading}
              placeholder={
                searchField === "name"
                  ? "Search by Product Name..."
                  : searchField === "sku"
                  ? "Search by Product Code / SKU..."
                  : searchField === "barcode"
                  ? "Scan or enter Barcode..."
                  : "Search by Product Name, Code / SKU, or Barcode..."
              }
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Search field scope"
              value={searchField}
              onChange={(e) => {
                const next = e.target.value as ProductSearchField;
                setSearchField(next);
                setPage(1);
                void fetchCatalog({ searchField: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Search: Name, Code & Barcode" },
                { value: "name", label: "Search: Product Name Only" },
                { value: "sku", label: "Search: Product Code / SKU Only" },
                { value: "barcode", label: "Search: Barcode Only" },
              ]}
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCategoryFilter(next);
                setPage(1);
                void fetchCatalog({ categoryId: next, page: 1 });
              }}
              options={[
                { value: "all", label: "All Categories" },
                { value: "uncategorized", label: "Uncategorized Products" },
                ...categories.map((cat) => ({
                  value: String(cat.id),
                  label: `${cat.icon ? `${cat.icon} ` : ""}${cat.name} (${cat.productCount})`,
                })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-12 items-center">
          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | "active" | "inactive";
                setStatusFilter(next);
                setPage(1);
                void fetchCatalog({ status: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Status: All" },
                { value: "active", label: "Status: Active Only" },
                { value: "inactive", label: "Status: Inactive Only" },
              ]}
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by stock level"
              value={stockFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | ProductStockStatus;
                setStockFilter(next);
                setPage(1);
                void fetchCatalog({ stockStatus: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Stock: All Levels" },
                { value: "in_stock", label: "Stock: Healthy (In Stock)" },
                { value: "low_stock", label: "Stock: Low Stock Alert" },
                { value: "out_of_stock", label: "Stock: Out of Stock" },
              ]}
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as ProductSortOption;
                setSortBy(next);
                setPage(1);
                void fetchCatalog({ sortBy: next, page: 1 });
              }}
              options={[
                { value: "newest", label: "Sort: Newest Added" },
                { value: "name_asc", label: "Sort: Name (A–Z)" },
                { value: "name_desc", label: "Sort: Name (Z–A)" },
                { value: "price_asc", label: "Sort: Retail Price (Low–High)" },
                { value: "price_desc", label: "Sort: Retail Price (High–Low)" },
                { value: "stock_asc", label: "Sort: Stock (Lowest First)" },
                { value: "stock_desc", label: "Sort: Stock (Highest First)" },
              ]}
            />
          </div>

          <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-2">
            <span className="text-xs font-medium text-slate-500">
              {formatNumber(catalog.total)} result{catalog.total === 1 ? "" : "s"}
            </span>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                leftIcon={<FilterX className="h-3.5 w-3.5" />}
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Product List / Error / Empty States */}
      {loadError ? (
        <ErrorState
          title="Unable to load products"
          message={loadError}
          onRetry={() => void fetchCatalog()}
        />
      ) : catalog.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Package}
            title={
              hasActiveFilters
                ? "No products match your filters"
                : "Your product catalog is empty"
            }
            description={
              hasActiveFilters
                ? "Try adjusting your search query, barcode filter, or selected category."
                : "Add your first product manually or import an existing catalog via CSV or Excel (.xlsx)."
            }
            action={
              hasActiveFilters ? (
                <Button variant="outline" onClick={handleResetFilters}>
                  Clear All Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={handleOpenCreate}
                >
                  Add First Product
                </Button>
              )
            }
            secondaryAction={
              !hasActiveFilters ? (
                <Button
                  variant="secondary"
                  leftIcon={<Upload className="h-4 w-4" />}
                  onClick={() => setIsBulkImportOpen(true)}
                >
                  Bulk Import CSV / Excel
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop Product Table */}
          <Card noPadding className="hidden lg:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 pl-6 pr-4">Product</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Purchase</th>
                    <th className="px-4 py-3.5">Wholesale</th>
                    <th className="px-4 py-3.5">Retail</th>
                    <th className="px-4 py-3.5">Stock Level</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {catalog.items.map((item) => (
                    <tr
                      key={item.id}
                      className="group hover:bg-blue-50/30 transition-colors"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3.5">
                          <ProductThumbnail
                            imageUrl={item.imageUrl}
                            name={item.name}
                            size="md"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setViewingProduct(item)}
                              className="text-left font-semibold text-slate-900 hover:text-blue-600 transition-colors line-clamp-1 cursor-pointer"
                            >
                              {item.name}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
                              <span className="font-mono font-medium text-slate-700">
                                {item.sku}
                              </span>
                              {item.barcode && (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Barcode className="h-3 w-3" />
                                  {item.barcode}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        {item.categoryName ? (
                          <Badge variant="primary">
                            {item.categoryIcon ? `${item.categoryIcon} ` : ""}
                            {item.categoryName}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Uncategorized
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4 font-medium text-slate-600 tabular-nums whitespace-nowrap">
                        {formatCurrency(item.purchasePrice)}
                      </td>

                      <td className="px-4 py-4 font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(item.wholesalePrice)}
                      </td>

                      <td className="px-4 py-4 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(item.retailPrice)}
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

                      <td className="px-4 py-4">
                        <Badge
                          variant={item.isActive ? "success" : "outline"}
                          dot
                        >
                          {item.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>

                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setViewingProduct(item)}
                            aria-label={`View ${item.name}`}
                            title="View Details"
                          >
                            <Eye className="h-4 w-4 text-slate-600" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEdit(item)}
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDeleteProduct(item)}
                            aria-label={`Delete ${item.name}`}
                            title="Delete Product"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile & Tablet Product Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:hidden">
            {catalog.items.map((item) => (
              <Card key={item.id} className="p-4 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumbnail
                        imageUrl={item.imageUrl}
                        name={item.name}
                        size="md"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setViewingProduct(item)}
                          className="text-left text-base font-bold text-slate-900 hover:text-blue-600 line-clamp-1 cursor-pointer"
                        >
                          {item.name}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">
                            {item.sku}
                          </span>
                          {item.barcode && (
                            <span className="inline-flex items-center gap-1">
                              <Barcode className="h-3 w-3" />
                              {item.barcode}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <Badge variant={item.isActive ? "success" : "outline"} dot>
                      {item.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {item.categoryName ? (
                      <Badge variant="primary">
                        {item.categoryIcon ? `${item.categoryIcon} ` : ""}
                        {item.categoryName}
                      </Badge>
                    ) : (
                      <Badge variant="default">Uncategorized</Badge>
                    )}

                    <ProductStockBadge
                      currentStock={item.currentStock}
                      minimumStock={item.minimumStock}
                      unit={item.unit}
                      stockStatus={item.stockStatus}
                    />
                  </div>

                  {/* Mobile 3-Tier Price Strip */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/75 p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Purchase
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                        {formatCurrency(item.purchasePrice)}
                      </p>
                    </div>
                    <div className="border-x border-slate-200/70">
                      <p className="text-[10px] uppercase tracking-wider text-blue-600 font-semibold">
                        Wholesale
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-blue-700 tabular-nums">
                        {formatCurrency(item.wholesalePrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">
                        Retail
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                        {formatCurrency(item.retailPrice)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Android-Friendly Touch Action Row */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setViewingProduct(item)}
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    className="flex-1"
                  >
                    Details
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleOpenEdit(item)}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    className="flex-1"
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleDeleteProduct(item)}
                    aria-label={`Delete ${item.name}`}
                    className="text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination & Page Size Controls */}
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <p className="text-xs sm:text-sm text-slate-600">
                Page <strong>{catalog.page}</strong> of{" "}
                <strong>{catalog.totalPages}</strong> (
                {formatNumber(catalog.total)} products)
              </p>
              <div className="w-28">
                <Select
                  aria-label="Products per page"
                  value={String(pageSize)}
                  onChange={(e) => {
                    const nextSize = Number(e.target.value) || 20;
                    setPageSize(nextSize);
                    setPage(1);
                    void fetchCatalog({ pageSize: nextSize, page: 1 });
                  }}
                  options={APP_CONFIG.pagination.pageSizeOptions.map((n) => ({
                    value: String(n),
                    label: `${n} / page`,
                  }))}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={catalog.page <= 1 || isLoading}
                onClick={() => {
                  const prevPage = Math.max(1, catalog.page - 1);
                  setPage(prevPage);
                  void fetchCatalog({ page: prevPage });
                }}
                leftIcon={<ChevronLeft className="h-4 w-4" />}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={catalog.page >= catalog.totalPages || isLoading}
                onClick={() => {
                  const nextPage = catalog.page + 1;
                  setPage(nextPage);
                  void fetchCatalog({ page: nextPage });
                }}
                rightIcon={<ChevronRight className="h-4 w-4" />}
              >
                Next
              </Button>
            </div>
          </Card>
        </>
      )}

      {/* Add / Edit Product Modal */}
      <ProductFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingProduct={editingProduct}
        categories={categories}
        unitOptions={unitOptions}
        defaultUnit={defaultUnit}
        defaultMinimumStock={defaultMinimumStock}
        onCategoryCreated={() => void refreshCategories()}
        onSaved={() => {
          void fetchCatalog();
          void refreshCategories();
        }}
      />

      {/* Quick Product Details Modal */}
      <ProductDetailsModal
        product={viewingProduct}
        onClose={() => setViewingProduct(null)}
        onEdit={(prod) => handleOpenEdit(prod)}
        onDelete={(prod) => void handleDeleteProduct(prod)}
      />

      {/* Bulk CSV / Excel Import Modal */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onImported={() => {
          void fetchCatalog();
          void refreshCategories();
        }}
      />
    </div>
  );
}
