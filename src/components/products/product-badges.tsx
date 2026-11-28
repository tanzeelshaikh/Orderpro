import React from "react";
import { Package } from "lucide-react";
import type { ProductStockStatus } from "@/services/product.service";
import { Badge } from "@/components/ui/badge";
import { cn, formatNumber } from "@/lib/utils";

export function ProductStockBadge({
  currentStock,
  minimumStock,
  unit,
  stockStatus,
  showMin = false,
}: {
  currentStock: number;
  minimumStock: number;
  unit: string;
  stockStatus: ProductStockStatus;
  showMin?: boolean;
}) {
  const config =
    stockStatus === "out_of_stock"
      ? { variant: "danger" as const, label: "Out of Stock" }
      : stockStatus === "low_stock"
      ? { variant: "warning" as const, label: "Low Stock" }
      : { variant: "success" as const, label: "In Stock" };

  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <Badge variant={config.variant} dot>
        {formatNumber(currentStock)} {unit} • {config.label}
      </Badge>
      {showMin && (
        <span className="text-[11px] text-slate-400 pl-1">
          Min stock: {formatNumber(minimumStock)} {unit}
        </span>
      )}
    </div>
  );
}

export function ProductThumbnail({
  imageUrl,
  name,
  size = "md",
  className,
}: {
  imageUrl: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "h-10 w-10 rounded-xl"
      : size === "lg"
      ? "h-28 w-28 sm:h-36 sm:w-36 rounded-2xl"
      : "h-12 w-12 rounded-xl";

  if (imageUrl) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden border border-slate-200 bg-slate-50",
          sizeClass,
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={name}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center border border-blue-100 bg-blue-50/80 text-blue-600",
        sizeClass,
        className
      )}
    >
      <Package
        className={size === "lg" ? "h-10 w-10" : "h-5 w-5"}
        aria-hidden="true"
      />
    </div>
  );
}
