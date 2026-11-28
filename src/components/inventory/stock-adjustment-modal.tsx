"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, SlidersHorizontal } from "lucide-react";
import type {
  InventoryStockItemDTO,
  StockOperationMode,
} from "@/services/inventory.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Input, Textarea } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { cn, formatNumber, getErrorMessage } from "@/lib/utils";

export interface StockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: InventoryStockItemDTO | null;
  defaultMode?: StockOperationMode;
  onAdjusted: () => void;
}

export function StockAdjustmentModal(props: StockAdjustmentModalProps) {
  if (!props.isOpen || !props.product) return null;

  return (
    <StockAdjustmentModalContent
      key={`adj-${props.product.id}-${props.defaultMode ?? "restock"}-${props.product.updatedAt}`}
      {...props}
      product={props.product}
    />
  );
}

function StockAdjustmentModalContent({
  isOpen,
  onClose,
  product,
  defaultMode = "restock",
  onAdjusted,
}: Omit<StockAdjustmentModalProps, "product"> & {
  product: InventoryStockItemDTO;
}) {
  const toast = useToast();

  const [operation, setOperation] = useState<StockOperationMode>(defaultMode);
  const [quantity, setQuantity] = useState<string>(
    defaultMode === "set_exact" ? String(product.currentStock) : "10"
  );
  const [minimumStock, setMinimumStock] = useState<string>(
    String(product.minimumStock)
  );
  const [referenceId, setReferenceId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewNewStock = useMemo(() => {
    const parsed = Number.parseInt(quantity || "0", 10);
    const safe = Number.isFinite(parsed) ? parsed : 0;
    if (operation === "restock") return product.currentStock + Math.max(0, safe);
    if (operation === "deduct") return product.currentStock - Math.max(0, safe);
    return Math.max(0, safe);
  }, [operation, quantity, product.currentStock]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (previewNewStock < 0) {
      setErrorMsg(
        `Resulting stock (${previewNewStock}) cannot be negative. Current stock is ${product.currentStock} ${product.unit}.`
      );
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          operation,
          quantity: Number.parseInt(quantity || "0", 10),
          minimumStock: Number.parseInt(minimumStock || "0", 10),
          referenceId: referenceId.trim() || null,
          notes: notes.trim() || null,
        }),
      });

      const payload = (await res.json()) as ApiResponse<{
        newStock: number;
        previousStock: number;
      }>;

      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to update product stock."
        );
      }

      toast.success(
        "Stock Updated",
        `"${product.name}" updated from ${payload.data.previousStock} to ${payload.data.newStock} ${product.unit}.`
      );
      onAdjusted();
      onClose();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to adjust stock."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSaving ? () => {} : onClose}
      title={`Update Stock — ${product.name}`}
      description={`SKU: ${product.sku} • Current Stock: ${formatNumber(
        product.currentStock
      )} ${product.unit}`}
      size="md"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="stock-adjust-form"
            variant="primary"
            isLoading={isSaving}
          >
            Confirm Stock Update
          </Button>
        </>
      }
    >
      <form id="stock-adjust-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && <ErrorAlert message={errorMsg} />}

        {/* Operation Selector */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                id: "restock",
                label: "Restock (+)",
                icon: ArrowUpCircle,
                activeClass: "border-emerald-600 bg-emerald-50 text-emerald-800",
              },
              {
                id: "deduct",
                label: "Deduct (-)",
                icon: ArrowDownCircle,
                activeClass: "border-amber-600 bg-amber-50 text-amber-800",
              },
              {
                id: "set_exact",
                label: "Set Exact (=)",
                icon: SlidersHorizontal,
                activeClass: "border-blue-600 bg-blue-50 text-blue-800",
              },
            ] as const
          ).map((op) => {
            const Icon = op.icon;
            const selected = operation === op.id;
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  setOperation(op.id);
                  if (op.id === "set_exact") {
                    setQuantity(String(product.currentStock));
                  } else if (quantity === "0") {
                    setQuantity("1");
                  }
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 min-h-[60px] rounded-xl border p-2 text-xs font-bold transition-all cursor-pointer",
                  selected
                    ? op.activeClass
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{op.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Stock Preview Strip */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs sm:text-sm">
          <div>
            <span className="text-slate-500 block text-xs">Current Stock</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatNumber(product.currentStock)} {product.unit}
            </span>
          </div>
          <span className="text-slate-400 font-bold">→</span>
          <div className="text-right">
            <span className="text-slate-500 block text-xs">
              Resulting Stock
            </span>
            <span
              className={cn(
                "font-extrabold text-base tabular-nums",
                previewNewStock < 0
                  ? "text-red-600"
                  : previewNewStock <= Number(minimumStock || 0)
                  ? "text-amber-600"
                  : "text-emerald-700"
              )}
            >
              {formatNumber(previewNewStock)} {product.unit}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField
            label={
              operation === "restock"
                ? `Quantity to Add (${product.unit})`
                : operation === "deduct"
                ? `Quantity to Deduct (${product.unit})`
                : `Exact Physical Stock (${product.unit})`
            }
            htmlFor="adj-qty"
            required
          >
            <Input
              id="adj-qty"
              type="number"
              step="1"
              min={operation === "set_exact" ? "0" : "1"}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              autoFocus
            />
          </FormField>

          <FormField
            label={`Minimum Alert Stock (${product.unit})`}
            htmlFor="adj-min-stock"
          >
            <Input
              id="adj-min-stock"
              type="number"
              step="1"
              min="0"
              value={minimumStock}
              onChange={(e) => setMinimumStock(e.target.value)}
            />
          </FormField>
        </div>

        <FormField
          label="Reference / Batch / PO # (Optional)"
          htmlFor="adj-ref"
        >
          <Input
            id="adj-ref"
            value={referenceId}
            onChange={(e) => setReferenceId(e.target.value)}
            placeholder="e.g., PO-2026-084 or Stock Count"
          />
        </FormField>

        <FormField label="Adjustment Notes (Optional)" htmlFor="adj-notes">
          <Textarea
            id="adj-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Supplier shipment received, damaged units write-off, or audit note..."
          />
        </FormField>
      </form>
    </Modal>
  );
}
