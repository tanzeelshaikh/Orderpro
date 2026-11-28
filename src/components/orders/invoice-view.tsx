"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  MapPin,
  Phone,
  Printer,
  Store,
  UserCheck,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { OrderProSettings } from "@/services/settings.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate, formatNumber } from "@/lib/utils";
import { useIsNativeApp } from "@/lib/native";
import { WhatsAppShareButton } from "./whatsapp-share-button";

export interface InvoiceViewProps {
  order: OrderDetailsDTO;
  settings: OrderProSettings;
  customerOutstandingBalance: number | null;
}

function formatWithSymbol(amount: number, symbol: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function InvoiceView({
  order,
  settings,
  customerOutstandingBalance,
}: InvoiceViewProps) {
  const isNativeApp = useIsNativeApp();
  const sym = settings.currency.currencySymbol || "$";
  const invoiceNumber = `${settings.invoice.invoicePrefix || "INV-"}${String(
    order.id
  ).padStart(4, "0")}`;

  const statusMeta =
    APP_CONFIG.orders.statuses[order.status] ??
    APP_CONFIG.orders.statuses.pending;
  const payMeta =
    APP_CONFIG.orders.paymentStatuses[order.paymentStatus] ??
    APP_CONFIG.orders.paymentStatuses.unpaid;

  const balanceDue =
    order.status === "cancelled" ||
    order.status === "rejected" ||
    order.paymentStatus === "paid"
      ? 0
      : Math.max(0, order.totalAmount - order.paidAmount);

  return (
    <div className="space-y-5">
      {/* Non-Printable Action Toolbar */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href={`/orders/${order.id}`}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Back to Order {order.orderNumber}
          </Button>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <WhatsAppShareButton
            order={order}
            settings={settings}
            showCopyAction
            label="Share on WhatsApp"
          />

          <a
            href={`/api/orders/${order.id}/invoice`}
            download
            className="inline-flex"
          >
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-4 w-4 text-blue-600" />}
            >
              Download PDF
            </Button>
          </a>

          {isNativeApp ? null : (
            <Button
              size="sm"
              variant="primary"
              onClick={() => window.print()}
              leftIcon={<Printer className="h-4 w-4" />}
            >
              Print Invoice
            </Button>
          )}
        </div>
      </div>

      {/* Printable Invoice Sheet */}
      <Card
        noPadding
        className="mx-auto max-w-4xl overflow-hidden border-slate-200 shadow-lg print:border-0 print:shadow-none"
      >
        {/* Top Branded Header */}
        <div className="bg-[#0F172A] px-6 py-7 sm:px-8 text-white flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {settings.invoice.showLogoOnInvoice && settings.company.logoUrl && (
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-white p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={settings.company.logoUrl}
                  alt={settings.company.companyName}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {settings.company.companyName || "OrderPro"}
              </h1>
              {settings.company.address && (
                <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                  {settings.company.address}
                </p>
              )}
              {(settings.company.phone || settings.company.email) && (
                <p className="text-xs text-slate-400">
                  {[settings.company.phone, settings.company.email]
                    .filter(Boolean)
                    .join(" • ")}
                </p>
              )}
            </div>
          </div>

          <div className="sm:text-right space-y-1">
            <p className="text-base sm:text-lg font-extrabold tracking-wider uppercase text-blue-400">
              {settings.invoice.invoiceTitle || "SALES INVOICE"}
            </p>
            <p className="font-mono text-sm font-bold text-white">
              {invoiceNumber}
            </p>
            <p className="text-xs text-slate-300">
              Order Ref: <span className="font-mono">{order.orderNumber}</span>
            </p>
            <p className="text-xs text-slate-400">
              Date: {formatDate(order.orderDate)}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6 bg-white">
          {/* Bill-To & Order Metadata */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 pb-5 border-b border-slate-200/80">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Bill To
              </p>
              <p className="text-base font-bold text-slate-900">
                {order.customerName}
              </p>
              {order.shopName && (
                <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <Store className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {order.shopName}
                </p>
              )}
              {order.customerPhone && (
                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {order.customerPhone}
                </p>
              )}
              {order.customerAddress && (
                <p className="text-xs text-slate-500 leading-relaxed">
                  {order.customerAddress}
                </p>
              )}
            </div>

            <div className="space-y-2 sm:text-right text-xs sm:text-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Dispatch &amp; Status
              </p>
              <div className="flex sm:justify-end items-center gap-2">
                <Badge variant={statusMeta.variant} dot>
                  {statusMeta.label}
                </Badge>
                <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
              </div>
              <p className="text-slate-600 flex sm:justify-end items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-blue-600" />
                <span>City: {order.cityName || "Unassigned"}</span>
              </p>
              <p className="text-slate-600 flex sm:justify-end items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                <span>Salesman: {order.salesmanName || "Direct"}</span>
              </p>
            </div>
          </div>

          {/* Itemized Invoice Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-4 pr-2">#</th>
                  <th className="px-3 py-3">Product &amp; SKU</th>
                  <th className="px-3 py-3">Unit</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Unit Price</th>
                  <th className="px-3 py-3 text-right">Discount</th>
                  <th className="py-3 pl-3 pr-4 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="py-3 pl-4 pr-2 text-slate-400 font-mono">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">
                        {item.productName}
                      </p>
                      <p className="text-xs text-slate-500">
                        SKU: <span className="font-mono">{item.sku}</span>
                        {item.notes ? ` • ${item.notes}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{item.unit}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-700 tabular-nums">
                      {formatWithSymbol(item.unitPrice, sym)}
                    </td>
                    <td className="px-3 py-3 text-right text-amber-700 tabular-nums">
                      {item.discountAmount > 0
                        ? `-${formatWithSymbol(item.discountAmount, sym)}`
                        : "—"}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatWithSymbol(item.lineTotal, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Notes + Financial Summary */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 items-start">
            <div className="sm:col-span-6 space-y-3">
              {order.notes && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs space-y-1">
                  <span className="font-bold uppercase tracking-wider text-slate-400 block">
                    Order Notes
                  </span>
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {order.notes}
                  </p>
                </div>
              )}

              {settings.invoice.termsAndConditions && (
                <div className="text-xs text-slate-500 space-y-1">
                  <span className="font-bold uppercase tracking-wider text-slate-400 block text-[10px]">
                    Terms &amp; Conditions
                  </span>
                  <p className="leading-relaxed">
                    {settings.invoice.termsAndConditions}
                  </p>
                </div>
              )}
            </div>

            <div className="sm:col-span-6 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between text-slate-600">
                <span>
                  Items Gross ({formatNumber(order.totalUnits)} units)
                </span>
                <span className="tabular-nums">
                  {formatWithSymbol(order.itemsGrossTotal, sym)}
                </span>
              </div>

              {order.itemDiscountTotal > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Item Discounts</span>
                  <span className="tabular-nums">
                    -{formatWithSymbol(order.itemDiscountTotal, sym)}
                  </span>
                </div>
              )}

              <div className="flex justify-between font-semibold text-slate-900 pt-1.5 border-t border-slate-200">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatWithSymbol(order.subtotal, sym)}
                </span>
              </div>

              {order.discountAmount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Overall Discount</span>
                  <span className="tabular-nums">
                    -{formatWithSymbol(order.discountAmount, sym)}
                  </span>
                </div>
              )}

              {order.taxAmount > 0 && (
                <div className="flex justify-between text-slate-700">
                  <span>
                    {settings.tax.taxLabel || "Tax"}
                    {settings.tax.taxInclusivePricing ? " (Incl.)" : ""}
                  </span>
                  <span className="tabular-nums">
                    {formatWithSymbol(order.taxAmount, sym)}
                  </span>
                </div>
              )}

              {order.additionalCharges > 0 && (
                <div className="flex justify-between text-slate-700">
                  <span>Additional Charges</span>
                  <span className="tabular-nums">
                    +{formatWithSymbol(order.additionalCharges, sym)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-2.5 border-t border-slate-300 text-base font-extrabold text-slate-900">
                <span>Grand Total</span>
                <span className="text-xl text-blue-700 tabular-nums">
                  {formatWithSymbol(order.totalAmount, sym)}
                </span>
              </div>

              <div className="flex justify-between text-xs text-slate-600 pt-1">
                <span>Amount Paid</span>
                <span className="tabular-nums font-semibold">
                  {formatWithSymbol(order.paidAmount, sym)}
                </span>
              </div>

              <div className="flex justify-between text-xs font-bold text-slate-900">
                <span>Invoice Balance Due</span>
                <span className="tabular-nums">
                  {formatWithSymbol(balanceDue, sym)}
                </span>
              </div>

              {settings.invoice.showCustomerBalanceOnInvoice &&
                customerOutstandingBalance !== null && (
                  <div className="flex justify-between text-xs font-semibold text-amber-800 pt-1.5 border-t border-slate-200/80">
                    <span>Customer Account Balance</span>
                    <span className="tabular-nums">
                      {formatWithSymbol(customerOutstandingBalance, sym)}
                    </span>
                  </div>
                )}
            </div>
          </div>

          {settings.invoice.invoiceFooterNote && (
            <div className="pt-4 border-t border-slate-100 text-center text-xs font-semibold text-blue-700">
              {settings.invoice.invoiceFooterNote}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
