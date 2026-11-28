"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Barcode,
  Pencil,
  Tags,
  Trash2,
} from "lucide-react";
import type { CategoryWithStats } from "@/services/category.service";
import type { ProductDTO } from "@/services/product.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import { ProductStockBadge, ProductThumbnail } from "./product-badges";
import { ProductFormModal } from "./product-form-modal";

export interface ProductDetailPageViewProps {
  initialProduct: ProductDTO;
  initialCategories: CategoryWithStats[];
}

export function ProductDetailPageView({
  initialProduct,
  initialCategories,
}: ProductDetailPageViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { confirm } = useConfirm();

  const [product, setProduct] = useState<ProductDTO>(initialProduct);
  const [categories, setCategories] =
    useState<CategoryWithStats[]>(initialCategories);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const retailMargin = product.retailPrice - product.purchasePrice;
  const wholesaleMargin = product.wholesalePrice - product.purchasePrice;
  const stockCostValue = Math.max(0, product.currentStock) * product.purchasePrice;
  const stockRetailValue = Math.max(0, product.currentStock) * product.retailPrice;

  const handleDelete = async () => {
    const approved = await confirm({
      title: `Delete "${product.name}"?`,
      description: `Product "${product.name}" (SKU: ${product.sku}) will be permanently removed.`,
      confirmLabel: "Delete Product",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!approved) return;

    try {
      const response = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as ApiResponse<{
        deletedId: number;
      }>;
      if (!response.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Failed to delete product.");
      }

      toast.success("Product Deleted", `"${product.name}" was removed.`);
      router.push("/products");
      router.refresh();
    } catch (err) {
      toast.error(
        "Delete Blocked",
        getErrorMessage(err, "Unable to delete product.")
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        description={`Product ID #${product.id} • Code / SKU: ${product.sku}`}
        badge={{
          label: product.isActive ? "Active Product" : "Inactive Product",
          variant: product.isActive ? "success" : "outline",
        }}
        actions={
          <>
            <Link href="/products">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Products
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsEditOpen(true)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit Product
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleDelete()}
              leftIcon={<Trash2 className="h-4 w-4 text-red-600" />}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Delete
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Product Profile Card */}
        <Card className="lg:col-span-2 space-y-6">
          <div className="flex flex-col sm:flex-row items-start gap-6">
            <ProductThumbnail
              imageUrl={product.imageUrl}
              name={product.name}
              size="lg"
            />

            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {product.categoryName && product.categoryId ? (
                  <Link href={`/products?categoryId=${product.categoryId}`}>
                    <Badge variant="primary">
                      {product.categoryIcon ? `${product.categoryIcon} ` : ""}
                      {product.categoryName}
                    </Badge>
                  </Link>
                ) : (
                  <Badge variant="default">Uncategorized</Badge>
                )}
                <Badge variant="outline">Unit: {product.unit}</Badge>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1 text-sm">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  <span className="text-xs text-slate-400 block">
                    Product Code / SKU
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {product.sku}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <Barcode className="h-3.5 w-3.5" />
                    Barcode
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {product.barcode || "—"}
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <ProductStockBadge
                  currentStock={product.currentStock}
                  minimumStock={product.minimumStock}
                  unit={product.unit}
                  stockStatus={product.stockStatus}
                  showMin
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Tags className="h-3.5 w-3.5" />
              <span>Product Description</span>
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {product.description || (
                <span className="text-slate-400 italic">
                  No product description provided.
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100 text-xs text-slate-400">
            <span>Created: {formatDateTime(product.createdAt)}</span>
            <span>Updated: {formatDateTime(product.updatedAt)}</span>
          </div>
        </Card>

        {/* Side Pricing & Stock Valuation Column */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Pricing Tiers</CardTitle>
                <CardDescription>
                  Per {product.unit} pricing &amp; margins
                </CardDescription>
              </div>
            </CardHeader>

            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3">
                <span className="text-xs font-semibold text-slate-600">
                  Purchase Price
                </span>
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(product.purchasePrice)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/40 px-4 py-3">
                <div>
                  <span className="text-xs font-semibold text-blue-700 block">
                    Wholesale Price
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Margin: {formatCurrency(wholesaleMargin)}
                  </span>
                </div>
                <span className="text-base font-bold text-blue-700 tabular-nums">
                  {formatCurrency(product.wholesalePrice)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-3">
                <div>
                  <span className="text-xs font-semibold text-emerald-700 block">
                    Retail Price
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Margin: {formatCurrency(retailMargin)}
                  </span>
                </div>
                <span className="text-base font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(product.retailPrice)}
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Stock &amp; Valuation</CardTitle>
                <CardDescription>
                  Live warehouse quantity &amp; value
                </CardDescription>
              </div>
            </CardHeader>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Current Stock</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatNumber(product.currentStock)} {product.unit}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Minimum Stock</span>
                <span className="font-semibold text-slate-700 tabular-nums">
                  {formatNumber(product.minimumStock)} {product.unit}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Total Cost Value</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(stockCostValue)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500">Total Retail Value</span>
                <span className="font-bold text-blue-600 tabular-nums">
                  {formatCurrency(stockRetailValue)}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <ProductFormModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        editingProduct={product}
        categories={categories}
        onCategoryCreated={(newCat) =>
          setCategories((prev) => [...prev, newCat])
        }
        onSaved={(updated) => setProduct(updated)}
      />
    </div>
  );
}
