"use client";

import React from "react";
import {
  CheckCircle2,
  FileText,
  MapPin,
  Phone,
  Store,
  UserCheck,
  Users,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import type { CustomerDTO } from "@/services/customer.service";
import type { OrderCalculationSummary } from "@/lib/order-calculations";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ErrorAlert } from "@/components/ui/error-state";
import { formatCurrency, formatNumber } from "@/lib/utils";
import type { OrderCartItem } from "./order-types";

export interface OrderPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmSave: () => void;
  isSaving: boolean;
  isEditing: boolean;
  orderNumber?: string;
  customer: CustomerDTO | null;
  cityName: string | null;
  salesmanName: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  notes: string;
  items: OrderCartItem[];
  calculations: OrderCalculationSummary;
  saveError: string | null;
}

export function OrderPreviewModal({
  isOpen,
  onClose,
  onConfirmSave,
  isSaving,
  isEditing,
  orderNumber,
  customer,
  cityName,
  salesmanName,
  status,
  paymentStatus,
  notes,
  items,
  calculations,
  saveError,
}: OrderPreviewModalProps) {
  if (!isOpen || !customer) return null;

  const statusMeta =
    APP_CONFIG.orders.statuses[status] ?? APP_CONFIG.orders.statuses.pending;
  const payMeta =
    APP_CONFIG.orders.paymentStatuses[paymentStatus] ??
    APP_CONFIG.orders.paymentStatuses.unpaid;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSaving ? () => {} : onClose}
      title={
        isEditing
          ? `Review Order Changes (${orderNumber ?? "Order"})`
          : "Order Preview & Confirmation"
      }
      description="Verify customer information, territory, product quantities, pricing, discounts, and final total before saving."
      size="xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
          >
            Back to Edit
          </Button>
          <Button
            type="button"
            variant="primary"
            isLoading={isSaving}
            onClick={onConfirmSave}
            leftIcon={<CheckCircle2 className="h-4 w-4" />}
          >
            {isEditing ? "Confirm & Update Order" : "Confirm & Save Order"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {saveError && <ErrorAlert message={saveError} />}

        {/* Top Header: Customer, City, Salesman & Status */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-blue-600" />
                Customer Information
              </span>
              <Badge variant="primary">{customer.customerType}</Badge>
            </div>
            <p className="text-base font-bold text-slate-900">{customer.name}</p>
            {customer.shopName && (
              <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                <Store className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                {customer.shopName}
              </p>
            )}
            {customer.phone && (
              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                {customer.phone}
              </p>
            )}
            {customer.address && (
              <p className="text-xs text-slate-500 leading-relaxed pt-0.5">
                {customer.address}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Territory, Salesman &amp; Status
              </span>

              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-blue-600" />
                  City
                </span>
                <span className="font-semibold text-slate-900">
                  {cityName || "Unassigned"}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                  Salesman
                </span>
                <span className="font-semibold text-slate-900">
                  {salesmanName || "Direct / Unassigned"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
              <Badge variant={statusMeta.variant} dot>
                Order: {statusMeta.label}
              </Badge>
              <Badge variant={payMeta.variant}>Payment: {payMeta.label}</Badge>
            </div>
          </div>
        </div>

        {/* Itemized Products Review Table / Cards */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Order Items ({formatNumber(calculations.totalItemsCount)} products •{" "}
              {formatNumber(calculations.totalUnitsQuantity)} total units)
            </h4>
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-hidden rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pl-4 pr-3">Product</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Unit Price</th>
                  <th className="px-3 py-2.5 text-right">Item Disc.</th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {items.map((item, idx) => {
                  const line = calculations.lines[idx];
                  if (!line) return null;
                  return (
                    <tr key={item.cartKey}>
                      <td className="py-3 pl-4 pr-3">
                        <p className="font-semibold text-slate-900">
                          {item.productName}
                        </p>
                        <p className="text-xs text-slate-500">
                          SKU: {item.sku} • {item.unit} •{" "}
                          <span className="capitalize">{item.priceType}</span>
                        </p>
                        {item.notes.trim() && (
                          <p className="mt-1 text-xs text-blue-700 bg-blue-50/70 inline-block rounded-md px-2 py-0.5">
                            Note: {item.notes.trim()}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatNumber(line.quantity)} {item.unit}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(line.unitPrice)}
                      </td>
                      <td className="px-3 py-3 text-right text-amber-700 tabular-nums whitespace-nowrap">
                        {line.discountAmount > 0
                          ? `-${formatCurrency(line.discountAmount)}`
                          : "—"}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(line.lineTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Item List */}
          <div className="space-y-2 sm:hidden">
            {items.map((item, idx) => {
              const line = calculations.lines[idx];
              if (!line) return null;
              return (
                <div
                  key={item.cartKey}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {item.productName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.sku} • {formatNumber(line.quantity)} {item.unit} ×{" "}
                        {formatCurrency(line.unitPrice)}
                      </p>
                    </div>
                    <p className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(line.lineTotal)}
                    </p>
                  </div>
                  {line.discountAmount > 0 && (
                    <p className="text-xs text-amber-700">
                      Item Discount: -{formatCurrency(line.discountAmount)}
                    </p>
                  )}
                  {item.notes.trim() && (
                    <p className="text-xs text-blue-700 bg-blue-50/70 rounded-md px-2 py-1">
                      Note: {item.notes.trim()}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Notes + Financial Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-start">
          <div className="sm:col-span-6 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              Order Notes
            </span>
            <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
              {notes.trim() || (
                <span className="text-slate-400 italic">
                  No additional order notes.
                </span>
              )}
            </p>
          </div>

          <div className="sm:col-span-6 rounded-2xl border border-slate-200 bg-[#0F172A] text-white p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Items Gross Total</span>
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

            <div className="flex items-center justify-between text-xs font-semibold text-white pt-1 border-t border-slate-800">
              <span>Order Subtotal</span>
              <span className="tabular-nums">
                {formatCurrency(calculations.subtotal)}
              </span>
            </div>

            {calculations.overallDiscountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-amber-300">
                <span>Overall Discount</span>
                <span className="tabular-nums">
                  -{formatCurrency(calculations.overallDiscountAmount)}
                </span>
              </div>
            )}

            {calculations.taxAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-200">
                <span>Tax</span>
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
              <span className="text-sm font-bold text-white">Grand Total</span>
              <span className="text-xl font-extrabold text-blue-400 tabular-nums">
                {formatCurrency(calculations.grandTotal)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
