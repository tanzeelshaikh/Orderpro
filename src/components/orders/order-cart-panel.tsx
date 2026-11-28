"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Eye,
  Lock,
  MessageSquarePlus,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  OrderItemPriceType,
  OrderStatus,
  PaymentStatus,
} from "@/db/schema";
import type {
  OrderCalculationSummary,
  OverallDiscountMode,
} from "@/lib/order-calculations";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, Input, Select, Textarea } from "@/components/forms";
import { ProductThumbnail } from "@/components/products/product-badges";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import type { OrderCartItem } from "./order-types";

export interface OrderCartPanelProps {
  items: OrderCartItem[];
  calculations: OrderCalculationSummary;
  onUpdateQuantity: (cartKey: string, nextQty: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onChangeItemPrice: (
    cartKey: string,
    nextPrice: number,
    priceType: OrderItemPriceType
  ) => void;
  onChangeItemDiscount: (cartKey: string, nextDiscount: number) => void;
  onChangeItemNotes: (cartKey: string, nextNotes: string) => void;
  overallDiscountValue: string;
  onOverallDiscountValueChange: (val: string) => void;
  overallDiscountMode: OverallDiscountMode;
  onOverallDiscountModeChange: (mode: OverallDiscountMode) => void;
  additionalCharges: string;
  onAdditionalChargesChange: (val: string) => void;
  orderNotes: string;
  onOrderNotesChange: (val: string) => void;
  status: OrderStatus;
  onStatusChange: (status: OrderStatus) => void;
  paymentStatus: PaymentStatus;
  onPaymentStatusChange: (paymentStatus: PaymentStatus) => void;
  onOpenReview: () => void;
  isEditing: boolean;
  taxLabel?: string;
}

export function OrderCartPanel({
  items,
  calculations,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onChangeItemPrice,
  onChangeItemDiscount,
  onChangeItemNotes,
  overallDiscountValue,
  onOverallDiscountValueChange,
  overallDiscountMode,
  onOverallDiscountModeChange,
  additionalCharges,
  onAdditionalChargesChange,
  orderNotes,
  onOrderNotesChange,
  status,
  onStatusChange,
  paymentStatus,
  onPaymentStatusChange,
  onOpenReview,
  isEditing,
  taxLabel = "Tax",
}: OrderCartPanelProps) {
  const [permitPriceEdit, setPermitPriceEdit] = useState(true);
  const [expandedNoteKeys, setExpandedNoteKeys] = useState<
    Record<string, boolean>
  >({});

  const toggleNoteEditor = (cartKey: string) => {
    setExpandedNoteKeys((prev) => ({
      ...prev,
      [cartKey]: !prev[cartKey],
    }));
  };

  return (
    <Card className="p-4 sm:p-5 space-y-5">
      {/* Cart Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <ShoppingCart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Order Cart ({formatNumber(calculations.totalItemsCount)})
            </h2>
            <p className="text-xs text-slate-500">
              {formatNumber(calculations.totalUnitsQuantity)} total units
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPermitPriceEdit((prev) => !prev)}
            className={cn(
              "inline-flex items-center gap-1.5 min-h-[36px] rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
              permitPriceEdit
                ? "border-blue-200 bg-blue-50 text-blue-700"
                : "border-slate-200 bg-slate-50 text-slate-600"
            )}
            title="Toggle permission to edit unit prices manually"
          >
            {permitPriceEdit ? (
              <Unlock className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>{permitPriceEdit ? "Price Edit On" : "Price Locked"}</span>
          </button>

          {items.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClearCart}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Cart Line Items */}
      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          compact
          title="Your order cart is empty"
          description="Tap Wholesale or Retail on any product in the catalog to add items to this order."
        />
      ) : (
        <div className="space-y-3 max-h-[460px] overflow-y-auto pr-0.5">
          {items.map((item, idx) => {
            const line = calculations.lines[idx];
            if (!line) return null;

            const exceedsStock =
              item.availableStock !== null &&
              line.quantity > item.availableStock;
            const showExtraFields =
              Boolean(expandedNoteKeys[item.cartKey]) ||
              Boolean(item.notes.trim()) ||
              item.discountAmount > 0;

            return (
              <div
                key={item.cartKey}
                className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-3 transition-colors hover:border-blue-200"
              >
                {/* Row 1: Product Identity + Remove */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ProductThumbnail
                      imageUrl={item.imageUrl}
                      name={item.productName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 leading-snug">
                        {item.productName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-mono font-semibold text-slate-700">
                          {item.sku}
                        </span>
                        <span>• {item.unit}</span>
                        {item.availableStock !== null ? (
                          <span
                            className={cn(
                              "font-semibold",
                              exceedsStock
                                ? "text-amber-700"
                                : "text-emerald-700"
                            )}
                          >
                            • Stock: {formatNumber(item.availableStock)}
                          </span>
                        ) : (
                          <span className="italic text-slate-400">
                            • Snapshot item
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.cartKey)}
                    aria-label={`Remove ${item.productName}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {exceedsStock && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      Quantity ({line.quantity}) exceeds available stock (
                      {item.availableStock}).
                    </span>
                  </div>
                )}

                {/* Row 2: Price Tier Switcher + Unit Price Input */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeItemPrice(
                          item.cartKey,
                          item.wholesalePrice,
                          "wholesale"
                        )
                      }
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                        item.priceType === "wholesale"
                          ? "bg-blue-600 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      W: {formatCurrency(item.wholesalePrice)}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeItemPrice(
                          item.cartKey,
                          item.retailPrice,
                          "retail"
                        )
                      }
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                        item.priceType === "retail"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      R: {formatCurrency(item.retailPrice)}
                    </button>
                  </div>

                  {/* Editable Unit Price when permitted */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500">
                      Price:
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={!permitPriceEdit}
                      aria-label={`Unit price for ${item.productName}`}
                      value={item.unitPrice}
                      onChange={(e) => {
                        const parsed = Number.parseFloat(e.target.value);
                        onChangeItemPrice(
                          item.cartKey,
                          Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                          "custom"
                        );
                      }}
                      className={cn(
                        "w-24 min-h-[36px] rounded-lg border px-2.5 py-1 text-right text-xs font-bold tabular-nums",
                        permitPriceEdit
                          ? "border-slate-200 bg-white text-slate-900 focus:border-blue-600 focus:outline-none"
                          : "border-slate-200/70 bg-slate-100 text-slate-500 cursor-not-allowed"
                      )}
                    />
                  </div>
                </div>

                {/* Row 3: Touch Quantity Stepper + Item Subtotal */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQuantity(
                          item.cartKey,
                          Math.max(1, item.quantity - 1)
                        )
                      }
                      aria-label={`Decrease quantity for ${item.productName}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      aria-label={`Quantity for ${item.productName}`}
                      value={item.quantity}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        onUpdateQuantity(
                          item.cartKey,
                          Number.isFinite(val) && val > 0 ? val : 1
                        );
                      }}
                      className="w-14 text-center text-sm font-bold text-slate-900 tabular-nums focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQuantity(item.cartKey, item.quantity + 1)
                      }
                      aria-label={`Increase quantity for ${item.productName}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="text-right">
                    {line.discountAmount > 0 && (
                      <span className="block text-[11px] text-slate-400 line-through tabular-nums">
                        {formatCurrency(line.lineGross)}
                      </span>
                    )}
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {formatCurrency(line.lineTotal)}
                    </span>
                  </div>
                </div>

                {/* Row 4: Toggleable Item Discount & Product Note */}
                <div className="pt-1 border-t border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => toggleNoteEditor(item.cartKey)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>
                      {showExtraFields
                        ? "Item discount & note"
                        : "Add item discount or product note"}
                    </span>
                  </button>

                  {showExtraFields && (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Item Discount ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max={line.lineGross}
                          value={item.discountAmount || ""}
                          placeholder="0.00"
                          onChange={(e) => {
                            const val = Number.parseFloat(e.target.value);
                            onChangeItemDiscount(
                              item.cartKey,
                              Number.isFinite(val) && val >= 0 ? val : 0
                            );
                          }}
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-7">
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Product Note
                        </label>
                        <input
                          type="text"
                          value={item.notes}
                          placeholder="e.g., Pack separately..."
                          onChange={(e) =>
                            onChangeItemNotes(item.cartKey, e.target.value)
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Discounts, Additional Charges, Status & Order Notes */}
      <div className="space-y-3.5 pt-2 border-t border-slate-200/80">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="overall-discount-input"
                className="text-xs font-semibold text-slate-700"
              >
                Overall Discount
              </label>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => onOverallDiscountModeChange("fixed")}
                  className={cn(
                    "rounded-md px-2 py-0.5 cursor-pointer",
                    overallDiscountMode === "fixed"
                      ? "bg-white text-blue-600 shadow-2xs"
                      : "text-slate-500"
                  )}
                >
                  $
                </button>
                <button
                  type="button"
                  onClick={() => onOverallDiscountModeChange("percent")}
                  className={cn(
                    "rounded-md px-2 py-0.5 cursor-pointer",
                    overallDiscountMode === "percent"
                      ? "bg-white text-blue-600 shadow-2xs"
                      : "text-slate-500"
                  )}
                >
                  %
                </button>
              </div>
            </div>
            <Input
              id="overall-discount-input"
              type="number"
              step="0.01"
              min="0"
              max={overallDiscountMode === "percent" ? 100 : undefined}
              value={overallDiscountValue}
              onChange={(e) => onOverallDiscountValueChange(e.target.value)}
              placeholder={overallDiscountMode === "percent" ? "0%" : "0.00"}
            />
          </div>

          <FormField
            label="Additional Charges"
            htmlFor="additional-charges-input"
          >
            <Input
              id="additional-charges-input"
              type="number"
              step="0.01"
              min="0"
              value={additionalCharges}
              onChange={(e) => onAdditionalChargesChange(e.target.value)}
              placeholder="0.00"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Order Status" htmlFor="order-status-select">
            <Select
              id="order-status-select"
              value={status}
              onChange={(e) => onStatusChange(e.target.value as OrderStatus)}
              options={[
                { value: "pending", label: "Pending" },
                { value: "confirmed", label: "Confirmed" },
                { value: "processing", label: "Processing" },
                { value: "dispatched", label: "Dispatched" },
                { value: "delivered", label: "Delivered" },
                ...(status === "completed"
                  ? [{ value: "completed", label: "Completed" }]
                  : []),
                ...(isEditing
                  ? [
                      { value: "rejected", label: "Rejected" },
                      { value: "cancelled", label: "Cancelled" },
                    ]
                  : []),
              ]}
            />
          </FormField>

          <FormField label="Payment Status" htmlFor="order-payment-select">
            <Select
              id="order-payment-select"
              value={paymentStatus}
              onChange={(e) =>
                onPaymentStatusChange(e.target.value as PaymentStatus)
              }
              options={[
                { value: "unpaid", label: "Unpaid (On Account)" },
                { value: "partial", label: "Partial Payment" },
                { value: "paid", label: "Paid in Full" },
              ]}
            />
          </FormField>
        </div>

        <FormField label="Order Notes" htmlFor="order-notes-textarea">
          <Textarea
            id="order-notes-textarea"
            rows={2}
            value={orderNotes}
            onChange={(e) => onOrderNotesChange(e.target.value)}
            placeholder="Delivery instructions, dispatch window, or special remarks..."
          />
        </FormField>
      </div>

      {/* Live Totals Summary Box */}
      <div className="rounded-2xl bg-[#0F172A] p-4 text-white space-y-2 shadow-md shadow-slate-900/10">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span>Items Gross ({calculations.totalUnitsQuantity} units)</span>
          <span className="tabular-nums">
            {formatCurrency(calculations.itemsGrossTotal)}
          </span>
        </div>

        {calculations.itemDiscountTotal > 0 && (
          <div className="flex items-center justify-between text-xs text-amber-300">
            <span>Item Discounts</span>
            <span className="tabular-nums">
              -{formatCurrency(calculations.itemDiscountTotal)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs font-semibold text-white pt-1.5 border-t border-slate-800">
          <span>Order Subtotal</span>
          <span className="tabular-nums">
            {formatCurrency(calculations.subtotal)}
          </span>
        </div>

        {calculations.overallDiscountAmount > 0 && (
          <div className="flex items-center justify-between text-xs text-amber-300">
            <span>
              Overall Discount
              {overallDiscountMode === "percent"
                ? ` (${overallDiscountValue || 0}%)`
                : ""}
            </span>
            <span className="tabular-nums">
              -{formatCurrency(calculations.overallDiscountAmount)}
            </span>
          </div>
        )}

        {calculations.taxAmount > 0 && (
          <div className="flex items-center justify-between text-xs text-slate-200">
            <span>{taxLabel}</span>
            <span className="tabular-nums">
              +{formatCurrency(calculations.taxAmount)}
            </span>
          </div>
        )}

        {calculations.additionalCharges > 0 && (
          <div className="flex items-center justify-between text-xs text-sky-300">
            <span>Additional Charges</span>
            <span className="tabular-nums">
              +{formatCurrency(calculations.additionalCharges)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between pt-2.5 border-t border-slate-700">
          <span className="text-sm font-bold">Final Order Total</span>
          <span className="text-xl font-extrabold text-blue-400 tabular-nums">
            {formatCurrency(calculations.grandTotal)}
          </span>
        </div>
      </div>

      {/* Review & Save Button */}
      <Button
        type="button"
        variant="primary"
        size="lg"
        fullWidth
        disabled={items.length === 0}
        onClick={onOpenReview}
        leftIcon={<Eye className="h-5 w-5" />}
      >
        {isEditing ? "Review & Update Order" : "Review & Save Order"}
      </Button>
    </Card>
  );
}
