"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  Barcode,
  Check,
  Package,
  Plus,
  Search,
} from "lucide-react";
import type { OrderItemPriceType } from "@/db/schema";
import type { CategoryWithStats } from "@/services/category.service";
import type {
  ProductDTO,
  ProductListResponse,
  ProductSearchField,
} from "@/services/product.service";
import type { ApiResponse } from "@/lib/errors";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/forms";
import { SearchInput } from "@/components/search";
import { ProductThumbnail } from "@/components/products/product-badges";
import {
  cn,
  formatCurrency,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import type { OrderCartItem } from "./order-types";

export interface ProductSelectorPanelProps {
  initialProducts: ProductDTO[];
  categories: CategoryWithStats[];
  defaultPriceTier: "retail" | "wholesale";
  onDefaultPriceTierChange: (tier: "retail" | "wholesale") => void;
  cartItems: OrderCartItem[];
  onAddProduct: (
    product: ProductDTO,
    chosenPriceType: OrderItemPriceType
  ) => void;
}

export function ProductSelectorPanel({
  initialProducts,
  categories,
  defaultPriceTier,
  onDefaultPriceTierChange,
  cartItems,
  onAddProduct,
}: ProductSelectorPanelProps) {
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(initialProducts.length >= 60);
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState<ProductSearchField>("all");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of cartItems) {
      if (item.productId) {
        map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
      }
    }
    return map;
  }, [cartItems]);

  const fetchFilteredProducts = useCallback(
    async (overrides?: {
      search?: string;
      searchField?: ProductSearchField;
      categoryId?: string;
      page?: number;
      append?: boolean;
    }) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const qSearch =
          overrides?.search !== undefined ? overrides.search : search;
        const qField = overrides?.searchField ?? searchField;
        const qCat = overrides?.categoryId ?? selectedCategoryId;
        const qPage = overrides?.page ?? 1;

        const url = new URL("/api/products", window.location.origin);
        url.searchParams.set("status", "active");
        url.searchParams.set("page", String(qPage));
        url.searchParams.set("pageSize", "60");
        if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
        if (qField !== "all") url.searchParams.set("searchField", qField);
        if (qCat !== "all") url.searchParams.set("categoryId", qCat);

        const res = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<ProductListResponse>;
        if (!res.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Unable to search products."
          );
        }

        const nextItems = payload.data.items;
        setPage(payload.data.page);
        setHasMore(payload.data.page < payload.data.totalPages);

        if (overrides?.append) {
          setProducts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...nextItems.filter((p) => !seen.has(p.id))];
          });
        } else {
          setProducts(nextItems);
        }
      } catch (err) {
        setErrorMsg(getErrorMessage(err, "Unable to load products."));
      } finally {
        setIsLoading(false);
      }
    },
    [search, searchField, selectedCategoryId]
  );

  // Instant Barcode / Exact SKU scan-to-add on Enter
  const handleQuickBarcodeEnter = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter") return;
    const trimmed = search.trim().toLowerCase();
    if (!trimmed) return;

    const exactMatch = products.find(
      (p) =>
        p.sku.toLowerCase() === trimmed ||
        (p.barcode && p.barcode.toLowerCase() === trimmed)
    );
    if (exactMatch) {
      e.preventDefault();
      onAddProduct(exactMatch, defaultPriceTier);
      setSearch("");
      void fetchFilteredProducts({ search: "" });
    }
  };

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      {/* Header & Applicable Default Price Selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <Package className="h-5 w-5 text-blue-600" />
            <span>Select Products</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Search by Name, Code/SKU, or Barcode • Tap Wholesale or Retail to
            choose price
          </p>
        </div>

        {/* Default Price Mode Switcher */}
        <div
          className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 self-start sm:self-auto"
          role="group"
          aria-label="Default applicable price tier"
        >
          <button
            type="button"
            onClick={() => onDefaultPriceTierChange("retail")}
            className={cn(
              "min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer",
              defaultPriceTier === "retail"
                ? "bg-white text-emerald-700 shadow-xs"
                : "text-slate-500 hover:text-slate-900"
            )}
          >
            Default: Retail
          </button>
          <button
            type="button"
            onClick={() => onDefaultPriceTierChange("wholesale")}
            className={cn(
              "min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer",
              defaultPriceTier === "wholesale"
                ? "bg-white text-blue-700 shadow-xs"
                : "text-slate-500 hover:text-slate-900"
            )}
          >
            Default: Wholesale
          </button>
        </div>
      </div>

      {/* Search Bar + Search Scope + Category Dropdown */}
      <div
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
        onKeyDown={handleQuickBarcodeEnter}
      >
        <div className="sm:col-span-6">
          <SearchInput
            value={search}
            onChange={setSearch}
            onDebouncedChange={(val) =>
              void fetchFilteredProducts({ search: val })
            }
            isLoading={isLoading}
            placeholder={
              searchField === "name"
                ? "Search Product Name..."
                : searchField === "sku"
                ? "Search Product Code / SKU..."
                : searchField === "barcode"
                ? "Scan or enter Barcode..."
                : "Search Name, Code / SKU, or Barcode..."
            }
          />
        </div>

        <div className="sm:col-span-3">
          <Select
            aria-label="Product search scope"
            value={searchField}
            onChange={(e) => {
              const next = e.target.value as ProductSearchField;
              setSearchField(next);
              void fetchFilteredProducts({ searchField: next });
            }}
            options={[
              { value: "all", label: "All: Name, Code, Barcode" },
              { value: "name", label: "Product Name" },
              { value: "sku", label: "Product Code / SKU" },
              { value: "barcode", label: "Barcode" },
            ]}
          />
        </div>

        <div className="sm:col-span-3">
          <Select
            aria-label="Filter products by category"
            value={selectedCategoryId}
            onChange={(e) => {
              const next = e.target.value;
              setSelectedCategoryId(next);
              void fetchFilteredProducts({ categoryId: next });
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
      </div>

      {/* Touch-friendly Category Filter Pills */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryId("all");
              void fetchFilteredProducts({ categoryId: "all" });
            }}
            className={cn(
              "shrink-0 min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer",
              selectedCategoryId === "all"
                ? "border-[#0F172A] bg-[#0F172A] text-white"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-white"
            )}
          >
            All Items
          </button>
          {categories.map((cat) => {
            const active = selectedCategoryId === String(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  const next = active ? "all" : String(cat.id);
                  setSelectedCategoryId(next);
                  void fetchFilteredProducts({ categoryId: next });
                }}
                className={cn(
                  "shrink-0 min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                  active
                    ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-200 hover:bg-white"
                )}
              >
                {cat.icon ? `${cat.icon} ` : ""}
                {cat.name}
              </button>
            );
          })}
        </div>
      )}

      {errorMsg && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Product Grid */}
      {products.length === 0 ? (
        <EmptyState
          icon={Search}
          compact
          title="No matching active products"
          description={
            search.trim() || selectedCategoryId !== "all"
              ? "Try clearing your product search or switching category filter."
              : "Add active products in the Products module to begin building orders."
          }
          action={
            search.trim() || selectedCategoryId !== "all" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setSearchField("all");
                  setSelectedCategoryId("all");
                  void fetchFilteredProducts({
                    search: "",
                    searchField: "all",
                    categoryId: "all",
                  });
                }}
              >
                Reset Product Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-h-[620px] overflow-y-auto pr-0.5">
          {products.map((prod) => {
            const inCartQty = cartQtyByProductId.get(prod.id) ?? 0;
            const remainingStock = prod.currentStock - inCartQty;
            const stockVariant =
              remainingStock <= 0
                ? ("danger" as const)
                : remainingStock <= prod.minimumStock
                ? ("warning" as const)
                : ("success" as const);

            return (
              <div
                key={prod.id}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border p-3.5 transition-all",
                  inCartQty > 0
                    ? "border-blue-500/70 bg-blue-50/25 shadow-xs"
                    : "border-slate-200/85 bg-white hover:border-blue-300"
                )}
              >
                {/* Top Product Info */}
                <div className="flex items-start gap-3">
                  <ProductThumbnail
                    imageUrl={prod.imageUrl}
                    name={prod.name}
                    size="md"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {prod.name}
                      </h3>
                      {inCartQty > 0 && (
                        <Badge variant="navy" className="shrink-0">
                          <Check className="h-3 w-3 mr-0.5" />
                          {inCartQty}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">
                        {prod.sku}
                      </span>
                      {prod.barcode && (
                        <span className="inline-flex items-center gap-0.5 text-slate-400">
                          <Barcode className="h-3 w-3" />
                          {prod.barcode}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {prod.categoryName ? (
                        <Badge variant="primary" className="text-[11px] py-0">
                          {prod.categoryIcon ? `${prod.categoryIcon} ` : ""}
                          {prod.categoryName}
                        </Badge>
                      ) : (
                        <Badge variant="default" className="text-[11px] py-0">
                          Uncategorized
                        </Badge>
                      )}

                      <Badge
                        variant={stockVariant}
                        dot
                        className="text-[11px] py-0"
                      >
                        Stock: {formatNumber(prod.currentStock)} {prod.unit}
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Price Selection & Quick Add Buttons */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-12 gap-2 items-center">
                  <button
                    type="button"
                    onClick={() => onAddProduct(prod, "wholesale")}
                    title="Add with Wholesale Price"
                    className={cn(
                      "col-span-5 flex flex-col items-start justify-center min-h-[44px] rounded-xl border px-2.5 py-1.5 text-left transition-all active:scale-[0.98] cursor-pointer",
                      defaultPriceTier === "wholesale"
                        ? "border-blue-400 bg-blue-50/80 hover:bg-blue-100/70"
                        : "border-slate-200 bg-slate-50/70 hover:border-blue-300 hover:bg-white"
                    )}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-700">
                      Wholesale
                    </span>
                    <span className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatCurrency(prod.wholesalePrice)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddProduct(prod, "retail")}
                    title="Add with Retail Price"
                    className={cn(
                      "col-span-5 flex flex-col items-start justify-center min-h-[44px] rounded-xl border px-2.5 py-1.5 text-left transition-all active:scale-[0.98] cursor-pointer",
                      defaultPriceTier === "retail"
                        ? "border-emerald-400 bg-emerald-50/80 hover:bg-emerald-100/70"
                        : "border-slate-200 bg-slate-50/70 hover:border-emerald-300 hover:bg-white"
                    )}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                      Retail
                    </span>
                    <span className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatCurrency(prod.retailPrice)}
                    </span>
                  </button>

                  <Button
                    type="button"
                    size="icon"
                    variant="primary"
                    title={`Add ${prod.name} using ${defaultPriceTier} price`}
                    aria-label={`Add ${prod.name} to cart`}
                    onClick={() => onAddProduct(prod, defaultPriceTier)}
                    className="col-span-2 w-full min-w-0 px-0"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}

          {hasMore && (
            <div className="sm:col-span-2 pt-2 flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isLoading}
                onClick={() =>
                  void fetchFilteredProducts({ page: page + 1, append: true })
                }
              >
                Load More Products
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
