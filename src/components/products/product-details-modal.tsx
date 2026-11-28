"use client";

import React from "react";
import Link from "next/link";
import {
  Barcode,
  ExternalLink,
  Pencil,
  Tags,
  Trash2,
} from "lucide-react";
import type { ProductDTO } from "@/services/product.service";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
} from "@/lib/utils";
import { ProductStockBadge, ProductThumbnail } from "./product-badges";

export interface ProductDetailsModalProps {
  product: ProductDTO | null;
  onClose: () => void;
  onEdit: (product: ProductDTO) => void;
  onDelete: (product: ProductDTO) => void;
}

export function ProductDetailsModal({
  product,
  onClose,
  onEdit,
  onDelete,
}: ProductDetailsModalProps) {
  if (!product) return null;

  const retailMargin = product.retailPrice - product.purchasePrice;
  const wholesaleMargin = product.wholesalePrice - product.purchasePrice;
  const stockCostValue = Math.max(0, product.currentStock) * product.purchasePrice;
  const stockRetailValue = Math.max(0, product.currentStock) * product.retailPrice;

  return (
    <Modal
      isOpen={Boolean(product)}
      onClose={onClose}
      title="Product Details"
      description={`Product ID #${product.id} • SKU: ${product.sku}`}
      size="lg"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              onClose();
              onDelete(product);
            }}
            leftIcon={<Trash2 className="h-4 w-4 text-red-600" />}
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
          >
            Delete Product
          </Button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link href={`/products/${product.id}`} onClick={onClose}>
              <Button
                variant="outline"
                leftIcon={<ExternalLink className="h-4 w-4" />}
              >
                Full Page
              </Button>
            </Link>
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                onEdit(product);
              }}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit Product
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Top Identity Header */}
        <div className="flex flex-col sm:flex-row items-start gap-5">
          <ProductThumbnail
            imageUrl={product.imageUrl}
            name={product.name}
            size="lg"
          />

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={product.isActive ? "success" : "outline"} dot>
                {product.isActive ? "Active" : "Inactive"}
              </Badge>
              {product.categoryName ? (
                <Badge variant="primary">
                  {product.categoryIcon ? `${product.categoryIcon} ` : ""}
                  {product.categoryName}
                </Badge>
              ) : (
                <Badge variant="default">Uncategorized</Badge>
              )}
              <Badge variant="outline">Unit: {product.unit}</Badge>
            </div>

            <h3 className="text-xl font-bold text-slate-900 leading-snug">
              {product.name}
            </h3>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-slate-600">
              <span className="font-medium">
                Code / SKU:{" "}
                <strong className="font-semibold text-slate-900">
                  {product.sku}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Barcode className="h-4 w-4 text-slate-400" />
                Barcode:{" "}
                <strong className="font-semibold text-slate-900">
                  {product.barcode || "—"}
                </strong>
              </span>
            </div>

            <div className="pt-1">
              <ProductStockBadge
                currentStock={product.currentStock}
                minimumStock={product.minimumStock}
                unit={product.unit}
                stockStatus={product.stockStatus}
              />
            </div>
          </div>
        </div>

        {/* Pricing Tiers Breakdown */}
        <div className="rounded-2xl border border-slate-200/85 bg-slate-50/60 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
            Pricing Structure
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="text-xs text-slate-500">Purchase Price</p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {formatCurrency(product.purchasePrice)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Per {product.unit}
              </p>
            </div>

            <div className="rounded-xl border border-blue-200/80 bg-white p-3.5">
              <p className="text-xs text-blue-700 font-medium">Wholesale Price</p>
              <p className="mt-1 text-lg font-bold text-blue-700 tabular-nums">
                {formatCurrency(product.wholesalePrice)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Margin: {formatCurrency(wholesaleMargin)}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200/80 bg-white p-3.5">
              <p className="text-xs text-emerald-700 font-medium">Retail Price</p>
              <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                {formatCurrency(product.retailPrice)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Margin: {formatCurrency(retailMargin)}
              </p>
            </div>
          </div>
        </div>

        {/* Stock & Valuation Summary */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-xs text-slate-500">Current Stock</p>
            <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatNumber(product.currentStock)} {product.unit}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-xs text-slate-500">Minimum Stock</p>
            <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatNumber(product.minimumStock)} {product.unit}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-xs text-slate-500">Stock Cost Value</p>
            <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatCurrency(stockCostValue)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-xs text-slate-500">Stock Retail Value</p>
            <p className="mt-1 text-base font-bold text-blue-600 tabular-nums">
              {formatCurrency(stockRetailValue)}
            </p>
          </div>
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Tags className="h-3.5 w-3.5" />
            <span>Description</span>
          </h4>
          <div className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3.5 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
            {product.description || (
              <span className="text-slate-400 italic">
                No product description provided.
              </span>
            )}
          </div>
        </div>

        {/* Audit Timestamps */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-400">
          <span>Created: {formatDateTime(product.createdAt)}</span>
          <span>Last Updated: {formatDateTime(product.updatedAt)}</span>
        </div>
      </div>
    </Modal>
  );
}
