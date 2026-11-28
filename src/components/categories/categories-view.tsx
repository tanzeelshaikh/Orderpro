"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Layers,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Tags,
  Trash2,
} from "lucide-react";
import type {
  CategoryListResult,
  CategoryWithStats,
} from "@/services/category.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SearchInput } from "@/components/search";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import { formatDate, formatNumber, getErrorMessage } from "@/lib/utils";
import { CategoryFormModal } from "./category-form-modal";
import { CategoryDeleteModal } from "./category-delete-modal";

export interface CategoriesViewProps {
  initialData: CategoryListResult;
}

export function CategoriesView({ initialData }: CategoriesViewProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [data, setData] = useState<CategoryListResult>(initialData);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryWithStats | null>(null);
  const [protectedDeleteCategory, setProtectedDeleteCategory] =
    useState<CategoryWithStats | null>(null);

  const fetchCategories = useCallback(async (query: string) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const url = new URL("/api/categories", window.location.origin);
      if (query.trim()) {
        url.searchParams.set("search", query.trim());
      }
      const response = await fetch(url.toString(), { cache: "no-store" });
      const payload = (await response.json()) as ApiResponse<CategoryListResult>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to load categories.");
      }
      setData(payload.data);
    } catch (err) {
      setLoadError(getErrorMessage(err, "Unable to fetch categories."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (cat: CategoryWithStats) => {
    setEditingCategory(cat);
    setIsFormOpen(true);
  };

  const handleDeleteRequest = async (cat: CategoryWithStats) => {
    if (cat.productCount > 0) {
      setProtectedDeleteCategory(cat);
      return;
    }

    const approved = await confirm({
      title: `Delete "${cat.name}"?`,
      description:
        "This category currently contains 0 products and will be permanently removed.",
      confirmLabel: "Delete Category",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!approved) return;

    try {
      const response = await fetch(`/api/categories/${cat.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as ApiResponse<{
        deletedId: number;
      }>;

      if (!response.ok || !payload.success) {
        if (payload.error?.code === "CATEGORY_HAS_PRODUCTS") {
          await fetchCategories(searchQuery);
          toast.warning(
            "Category Contains Products",
            payload.error.message
          );
          return;
        }
        throw new Error(payload.error?.message ?? "Failed to delete category.");
      }

      toast.success("Category Deleted", `"${cat.name}" was removed.`);
      await fetchCategories(searchQuery);
    } catch (err) {
      toast.error(
        "Delete Failed",
        getErrorMessage(err, "Unable to delete category.")
      );
    }
  };

  const renderCategoryAvatar = (cat: CategoryWithStats) => {
    if (cat.imageUrl) {
      return (
        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cat.imageUrl}
            alt={cat.name}
            className="h-full w-full object-cover"
          />
        </div>
      );
    }

    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100 text-lg font-bold">
        {cat.icon ? cat.icon : cat.name.charAt(0).toUpperCase()}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Category Management"
        description="Organize your product catalog into structured categories, monitor item distribution, and manage reassignments safely."
        badge={{ label: "Product Catalog", variant: "primary" }}
        actions={
          <>
            <Link href="/products">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Package className="h-4 w-4" />}
              >
                Products
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={handleOpenAdd}
            >
              Add Category
            </Button>
          </>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Categories"
          value={formatNumber(data.summary.totalCategories)}
          subtitle="Structured catalog groups"
          icon={Tags}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Active Categories"
          value={formatNumber(data.summary.activeCategories)}
          subtitle="Enabled for product assignment"
          icon={CheckCircle2}
          tone="emerald"
          isLoading={isRefreshingOrLoading(isLoading)}
        />
        <StatCard
          title="Categorized Products"
          value={formatNumber(data.summary.categorizedProducts)}
          subtitle="Assigned to a category"
          icon={FolderKanban}
          tone="blue"
          href="/products"
          isLoading={isLoading}
        />
        <StatCard
          title="Uncategorized Products"
          value={formatNumber(data.summary.uncategorizedProducts)}
          subtitle="Products without category"
          icon={Layers}
          tone="amber"
          href="/products?categoryId=uncategorized"
          isLoading={isLoading}
        />
      </div>

      {/* Search & Refresh Bar */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-md">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              onDebouncedChange={(val) => void fetchCategories(val)}
              isLoading={isLoading}
              placeholder="Search category name or description..."
            />
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5">
            <span className="text-xs font-medium text-slate-500">
              Showing {data.items.length} categor{data.items.length === 1 ? "y" : "ies"}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchCategories(searchQuery)}
              isLoading={isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {loadError ? (
        <ErrorState
          title="Failed to load categories"
          message={loadError}
          onRetry={() => void fetchCategories(searchQuery)}
        />
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Tags}
            title={
              searchQuery.trim()
                ? "No matching categories found"
                : "No categories created yet"
            }
            description={
              searchQuery.trim()
                ? `No category matched "${searchQuery}". Try clearing your search or create a new category.`
                : "Create your first product category (e.g., Beverages, Electronics, Groceries) to start organizing products."
            }
            action={
              <Button
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenAdd}
              >
                Add Category
              </Button>
            }
            secondaryAction={
              searchQuery.trim() ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery("");
                    void fetchCategories("");
                  }}
                >
                  Clear Search
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card noPadding className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 pl-6 pr-4">Category</th>
                    <th className="px-4 py-3.5">Description</th>
                    <th className="px-4 py-3.5">Total Products</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Updated</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.items.map((cat) => (
                    <tr
                      key={cat.id}
                      className="group hover:bg-blue-50/30 transition-colors"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3.5">
                          {renderCategoryAvatar(cat)}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {cat.name}
                            </p>
                            <p className="text-xs text-slate-400">/{cat.slug}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4 max-w-xs">
                        <p className="text-slate-600 text-xs sm:text-sm line-clamp-2">
                          {cat.description || (
                            <span className="text-slate-400 italic">
                              No description
                            </span>
                          )}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          href={`/products?categoryId=${cat.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                        >
                          <span>
                            {formatNumber(cat.productCount)} product
                            {cat.productCount === 1 ? "" : "s"}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>

                      <td className="px-4 py-4">
                        <Badge
                          variant={cat.isActive ? "success" : "outline"}
                          dot
                        >
                          {cat.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>

                      <td className="px-4 py-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(cat.updatedAt)}
                      </td>

                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEdit(cat)}
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDeleteRequest(cat)}
                            leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3.5 md:hidden">
            {data.items.map((cat) => (
              <Card key={cat.id} className="p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {renderCategoryAvatar(cat)}
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {cat.name}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">/{cat.slug}</p>
                    </div>
                  </div>
                  <Badge variant={cat.isActive ? "success" : "outline"} dot>
                    {cat.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>

                {cat.description && (
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {cat.description}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <Link
                    href={`/products?categoryId=${cat.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
                  >
                    <Package className="h-3.5 w-3.5" />
                    <span>
                      {formatNumber(cat.productCount)} product
                      {cat.productCount === 1 ? "" : "s"}
                    </span>
                  </Link>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEdit(cat)}
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDeleteRequest(cat)}
                      className="text-red-600 hover:bg-red-50"
                      aria-label={`Delete ${cat.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Category Modal */}
      <CategoryFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingCategory={editingCategory}
        onSaved={() => void fetchCategories(searchQuery)}
      />

      {/* Safe Reassignment & Delete Modal for Categories Containing Products */}
      <CategoryDeleteModal
        isOpen={Boolean(protectedDeleteCategory)}
        onClose={() => setProtectedDeleteCategory(null)}
        categoryToDelete={protectedDeleteCategory}
        availableCategories={data.items}
        onDeleted={() => void fetchCategories(searchQuery)}
      />
    </div>
  );
}

function isRefreshingOrLoading(loading: boolean) {
  return loading;
}
