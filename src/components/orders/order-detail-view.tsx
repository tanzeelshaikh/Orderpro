"use client";

import React, { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Lock,
  MapPin,
  PackageCheck,
  Download,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Settings2,
  Smartphone,
  Store,
  Trash2,
  Truck,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderStatus } from "@/db/schema";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/forms";
import { ProductThumbnail } from "@/components/products/product-badges";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import {
  OrderStatusActionModal,
  type OrderStatusModalMode,
} from "./order-status-action-modal";
import { WhatsAppShareButton } from "./whatsapp-share-button";

export interface OrderDetailViewProps {
  order: OrderDetailsDTO;
}

const PIPELINE_STEPS: Array<{
  status: OrderStatus;
  label: string;
  icon: typeof CheckCircle2;
}> = [
  { status: "pending", label: "Pending", icon: Calendar },
  { status: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { status: "processing", label: "Processing", icon: Settings2 },
  { status: "dispatched", label: "Dispatched", icon: Truck },
  { status: "delivered", label: "Delivered", icon: PackageCheck },
];

export function OrderDetailView({ order: initialOrder }: OrderDetailViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { confirm } = useConfirm();

  const [order, setOrder] = useState<OrderDetailsDTO>(initialOrder);
  const [internalNotesDraft, setInternalNotesDraft] = useState<string>(
    initialOrder.internalNotes ?? ""
  );
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [statusModalMode, setStatusModalMode] =
    useState<OrderStatusModalMode | null>(null);
  const dupGuardRef = useRef<boolean>(false);

  const statusMeta =
    APP_CONFIG.orders.statuses[order.status] ??
    APP_CONFIG.orders.statuses.pending;
  const payMeta =
    APP_CONFIG.orders.paymentStatuses[order.paymentStatus] ??
    APP_CONFIG.orders.paymentStatuses.unpaid;

  const handleSyncOrder = useCallback(async () => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to sync order.");
      }
      setOrder(payload.data);
      setInternalNotesDraft(payload.data.internalNotes ?? "");
    } catch (err) {
      setSyncError(getErrorMessage(err, "Unable to sync latest order state."));
    } finally {
      setIsSyncing(false);
    }
  }, [order.id]);

  const handleDirectStatusTransition = async (targetStatus: OrderStatus) => {
    if (targetStatus === order.status) return;

    if (targetStatus === "rejected") {
      setStatusModalMode("reject");
      return;
    }
    if (targetStatus === "cancelled") {
      setStatusModalMode("cancel");
      return;
    }

    setIsTransitioning(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to change status.");
      }

      setOrder(payload.data);
      const label =
        APP_CONFIG.orders.statuses[payload.data.status]?.label ??
        payload.data.status;
      toast.success(
        `Status → ${label}`,
        `Order ${order.orderNumber} updated and synchronized.`
      );
    } catch (err) {
      toast.error("Status Update Failed", getErrorMessage(err));
    } finally {
      setIsTransitioning(false);
    }
  };

  const handleSaveInternalNotes = async () => {
    setIsSavingNotes(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          internalNotes: internalNotesDraft.trim() || null,
        }),
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to save internal notes."
        );
      }
      setOrder(payload.data);
      setInternalNotesDraft(payload.data.internalNotes ?? "");
      toast.success(
        "Internal Notes Saved",
        "Private Owner/Admin notes stored securely."
      );
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err));
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleDuplicateOrder = async () => {
    if (dupGuardRef.current) return;
    dupGuardRef.current = true;
    setIsDuplicating(true);

    try {
      const idempotencyKey = `dup-detail-${order.id}-${Date.now()}`;
      const res = await fetch(`/api/orders/${order.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey }),
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to duplicate order.");
      }

      toast.success(
        "Order Duplicated",
        `Created new order ${payload.data.orderNumber}.`
      );
      router.push(`/orders/${payload.data.id}`);
    } catch (err) {
      toast.error("Duplicate Failed", getErrorMessage(err));
    } finally {
      setIsDuplicating(false);
      dupGuardRef.current = false;
    }
  };

  const handleDeleteOrder = async () => {
    const approved = await confirm({
      title: `Delete Order ${order.orderNumber}?`,
      description:
        "Deleting this order will restore any deducted product stock and reverse its outstanding customer balance impact.",
      confirmLabel: "Delete Order",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!approved) return;

    try {
      const res = await fetch(`/api/orders/${order.id}`, { method: "DELETE" });
      const payload = (await res.json()) as ApiResponse<{
        deletedId: number;
      }>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Unable to delete order.");
      }
      toast.success(
        "Order Deleted",
        `Order ${order.orderNumber} has been removed.`
      );
      router.push("/orders");
      router.refresh();
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err));
    }
  };

  const effectiveStepStatus: OrderStatus =
    order.status === "completed" ? "delivered" : order.status;
  const activeStepIndex = PIPELINE_STEPS.findIndex(
    (s) => s.status === effectiveStepStatus
  );
  const isVoidStatus =
    order.status === "rejected" || order.status === "cancelled";

  return (
    <div className="space-y-6">
      <PageHeader
        title={order.orderNumber}
        description={`Order ID #${order.id} • Placed ${formatDateTime(
          order.orderDate
        )} • Status synced ${formatDateTime(order.statusUpdatedAt)}`}
        badge={{
          label: statusMeta.label,
          variant: statusMeta.variant,
        }}
        actions={
          <>
            <Link href="/orders">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                All Orders
              </Button>
            </Link>

            <Button
              variant="outline"
              size="sm"
              isLoading={isSyncing}
              onClick={() => void handleSyncOrder()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Sync
            </Button>

            <Button
              variant="outline"
              size="sm"
              isLoading={isDuplicating}
              onClick={() => void handleDuplicateOrder()}
              leftIcon={<Copy className="h-3.5 w-3.5" />}
            >
              Duplicate
            </Button>

            <WhatsAppShareButton order={order} showCopyAction />

            <Link href={`/orders/${order.id}/invoice`}>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Receipt className="h-4 w-4" />}
              >
                Invoice
              </Button>
            </Link>

            <a
              href={`/api/orders/${order.id}/invoice`}
              download
              className="hidden sm:inline-flex"
            >
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-4 w-4 text-blue-600" />}
              >
                PDF
              </Button>
            </a>

            <Link href={`/orders/${order.id}/edit`}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Pencil className="h-4 w-4" />}
              >
                Edit Order
              </Button>
            </Link>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleDeleteOrder()}
              leftIcon={<Trash2 className="h-4 w-4 text-red-600" />}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Delete
            </Button>
          </>
        }
      />

      {syncError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/80 p-3.5 text-xs text-red-800">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            {syncError}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleSyncOrder()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Owner / Admin Order Lifecycle & Approval Control Bar */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3.5">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Owner / Admin Order Control &amp; Status Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Status changes synchronize automatically with the assigned
              salesman&apos;s Android terminal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.status === "pending" && (
              <Button
                size="sm"
                variant="primary"
                isLoading={isTransitioning}
                onClick={() => void handleDirectStatusTransition("confirmed")}
                leftIcon={<Check className="h-4 w-4" />}
              >
                Approve Order
              </Button>
            )}

            <Button
              size="sm"
              variant="secondary"
              disabled={isTransitioning}
              onClick={() => setStatusModalMode("change")}
            >
              Change Status
            </Button>

            {order.status !== "rejected" && (
              <Button
                size="sm"
                variant="outline"
                disabled={isTransitioning}
                onClick={() => setStatusModalMode("reject")}
                leftIcon={<Ban className="h-3.5 w-3.5 text-red-600" />}
                className="text-red-600 hover:bg-red-50"
              >
                Reject Order
              </Button>
            )}

            {order.status !== "cancelled" && (
              <Button
                size="sm"
                variant="ghost"
                disabled={isTransitioning}
                onClick={() => setStatusModalMode("cancel")}
                leftIcon={<XCircle className="h-4 w-4 text-slate-600" />}
              >
                Cancel Order
              </Button>
            )}
          </div>
        </div>

        {/* Interactive Pipeline Steps */}
        {isVoidStatus ? (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/75 p-4 text-xs sm:text-sm text-red-900">
            <Ban className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">
                This order is marked as {statusMeta.label}
              </p>
              {order.rejectionReason && (
                <p className="text-red-800">
                  Reason: <strong>{order.rejectionReason}</strong>
                </p>
              )}
              <p className="text-xs text-red-700">
                Allocated warehouse stock has been restored and customer
                receivables adjusted. Use &ldquo;Change Status&rdquo; if you need to
                reactivate it.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PIPELINE_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isCompleted = activeStepIndex >= idx;
              const isCurrent = effectiveStepStatus === step.status;

              return (
                <button
                  key={step.status}
                  type="button"
                  disabled={isTransitioning}
                  onClick={() => void handleDirectStatusTransition(step.status)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer",
                    isCurrent
                      ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                      : isCompleted
                      ? "border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:border-emerald-300"
                      : "border-slate-200 bg-slate-50/60 text-slate-600 hover:border-blue-200 hover:bg-white"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{step.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Customer, Territory & Metadata Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-blue-600" />
              Customer
            </span>
            {order.customerType && (
              <Badge variant="primary">{order.customerType}</Badge>
            )}
          </div>
          <Link
            href={`/customers/${order.customerId}`}
            className="text-base font-bold text-slate-900 hover:text-blue-600 transition-colors block"
          >
            {order.customerName}
          </Link>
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
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Territory &amp; Salesman
            </span>
            {order.createdByRole === "salesman" ? (
              <Badge variant="primary">
                <Smartphone className="h-3 w-3 mr-1" />
                Salesman App
              </Badge>
            ) : (
              <Badge variant="outline">Admin Entry</Badge>
            )}
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-blue-600" />
              City
            </span>
            {order.cityId && order.cityName ? (
              <Link
                href={`/cities/${order.cityId}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {order.cityName}
              </Link>
            ) : (
              <span className="font-semibold text-slate-800">
                {order.cityName || "Unassigned"}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-blue-600" />
              Salesman
            </span>
            {order.salesmanId && order.salesmanName ? (
              <Link
                href={`/salesmen/${order.salesmanId}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {order.salesmanName}
              </Link>
            ) : (
              <span className="font-semibold text-slate-800">
                {order.salesmanName || "Direct / Unassigned"}
              </span>
            )}
          </div>
        </Card>

        <Card className="space-y-2.5 text-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
            Status &amp; Sync Timestamps
          </span>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-500">Order Status</span>
            <Badge variant={statusMeta.variant} dot>
              {statusMeta.label}
            </Badge>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-500">Payment Status</span>
            <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-500">Submitted</span>
            <span className="font-semibold text-slate-800">
              {formatDateTime(order.orderDate)}
            </span>
          </div>
          {order.approvedAt && (
            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-500">Approved</span>
              <span className="font-semibold text-blue-700">
                {formatDateTime(order.approvedAt)}
              </span>
            </div>
          )}
          {order.dispatchedAt && (
            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-500">Dispatched</span>
              <span className="font-semibold text-slate-800">
                {formatDateTime(order.dispatchedAt)}
              </span>
            </div>
          )}
          {order.deliveredAt && (
            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-500">Delivered</span>
              <span className="font-semibold text-emerald-700">
                {formatDateTime(order.deliveredAt)}
              </span>
            </div>
          )}
        </Card>
      </div>

      {/* Itemized Order Lines */}
      <Card noPadding className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Ordered Products ({order.itemCount})</CardTitle>
            <CardDescription>
              {formatNumber(order.totalUnits)} total units • Preserved product
              snapshots at time of order
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/orders/new">
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                New Order
              </Button>
            </Link>
            <Link href={`/orders/${order.id}/edit`}>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
              >
                Modify Items
              </Button>
            </Link>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-6 pr-4">Product Snapshot</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Quantity</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Item Discount</th>
                <th className="py-3 pl-4 pr-6 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  <td className="py-3.5 pl-6 pr-4">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail
                        imageUrl={item.imageUrlSnapshot}
                        name={item.productName}
                        size="sm"
                      />
                      <div>
                        {item.productId ? (
                          <Link
                            href={`/products/${item.productId}`}
                            className="font-semibold text-slate-900 hover:text-blue-600 transition-colors"
                          >
                            {item.productName}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {item.productName}
                          </span>
                        )}
                        <p className="text-xs text-slate-500">
                          SKU: <span className="font-mono">{item.sku}</span>
                          {item.barcodeSnapshot
                            ? ` • Barcode: ${item.barcodeSnapshot}`
                            : ""}
                          {" • "}
                          <span className="capitalize">{item.priceType}</span>
                        </p>
                        {item.notes && (
                          <p className="mt-1 text-xs text-blue-700 bg-blue-50/80 inline-block rounded-md px-2 py-0.5">
                            Note: {item.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {item.categoryNameSnapshot || "Uncategorized"}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatNumber(item.quantity)} {item.unit}
                  </td>
                  <td className="px-4 py-3.5 text-right text-slate-700 tabular-nums whitespace-nowrap">
                    {formatCurrency(item.unitPrice)}
                  </td>
                  <td className="px-4 py-3.5 text-right text-amber-700 tabular-nums whitespace-nowrap">
                    {item.discountAmount > 0
                      ? `-${formatCurrency(item.discountAmount)}`
                      : "—"}
                  </td>
                  <td className="py-3.5 pl-4 pr-6 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatCurrency(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Item Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {order.items.map((item) => (
            <div key={item.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ProductThumbnail
                    imageUrl={item.imageUrlSnapshot}
                    name={item.productName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {item.productName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.sku} • {formatNumber(item.quantity)} {item.unit} ×{" "}
                      {formatCurrency(item.unitPrice)}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                  {formatCurrency(item.lineTotal)}
                </span>
              </div>
              {item.discountAmount > 0 && (
                <p className="text-xs text-amber-700">
                  Item Discount: -{formatCurrency(item.discountAmount)}
                </p>
              )}
              {item.notes && (
                <p className="text-xs text-blue-700 bg-blue-50/75 rounded-md px-2.5 py-1">
                  Note: {item.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Bottom Notes, Internal Owner Notes + Financial Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 space-y-4">
          {/* Public / Salesman Order Notes */}
          <Card className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              Order &amp; Delivery Notes
            </span>
            <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
              {order.notes || (
                <span className="text-slate-400 italic">
                  No delivery or salesman notes attached.
                </span>
              )}
            </p>
          </Card>

          {/* Owner / Admin Private Internal Notes (Task 4) */}
          <Card className="space-y-3 border-blue-200/80 bg-blue-50/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-blue-600" />
                Owner / Admin Internal Notes
              </span>
              <Badge variant="outline">Private to Admin</Badge>
            </div>

            <Textarea
              rows={3}
              value={internalNotesDraft}
              onChange={(e) => setInternalNotesDraft(e.target.value)}
              placeholder="Add private internal notes (credit verification, warehouse dispatch instructions, follow-up remarks)..."
            />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Hidden from salesman field terminals
              </span>
              <Button
                size="sm"
                variant="primary"
                isLoading={isSavingNotes}
                onClick={() => void handleSaveInternalNotes()}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Internal Notes
              </Button>
            </div>
          </Card>
        </div>

        {/* Financial Breakdown */}
        <Card className="lg:col-span-6 bg-[#0F172A] border-slate-800 text-white space-y-2.5">
          <div className="flex items-center justify-between text-xs sm:text-sm text-slate-300">
            <span>Items Gross Total</span>
            <span className="tabular-nums">
              {formatCurrency(order.itemsGrossTotal)}
            </span>
          </div>

          {order.itemDiscountTotal > 0 && (
            <div className="flex items-center justify-between text-xs sm:text-sm text-amber-300">
              <span>Item Discounts</span>
              <span className="tabular-nums">
                -{formatCurrency(order.itemDiscountTotal)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-white pt-2 border-t border-slate-800">
            <span>Order Subtotal</span>
            <span className="tabular-nums">
              {formatCurrency(order.subtotal)}
            </span>
          </div>

          {order.discountAmount > 0 && (
            <div className="flex items-center justify-between text-xs sm:text-sm text-amber-300">
              <span>Overall Discount</span>
              <span className="tabular-nums">
                -{formatCurrency(order.discountAmount)}
              </span>
            </div>
          )}

          {order.taxAmount > 0 && (
            <div className="flex items-center justify-between text-xs sm:text-sm text-slate-200">
              <span>Tax</span>
              <span className="tabular-nums">
                +{formatCurrency(order.taxAmount)}
              </span>
            </div>
          )}

          {order.additionalCharges > 0 && (
            <div className="flex items-center justify-between text-xs sm:text-sm text-sky-300">
              <span>Additional Charges</span>
              <span className="tabular-nums">
                +{formatCurrency(order.additionalCharges)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-700">
            <span className="text-base font-bold text-white">Grand Total</span>
            <span className="text-2xl font-extrabold text-blue-400 tabular-nums">
              {formatCurrency(order.totalAmount)}
            </span>
          </div>
        </Card>
      </div>

      {/* Status / Reject / Cancel Modal */}
      <OrderStatusActionModal
        isOpen={Boolean(statusModalMode)}
        onClose={() => setStatusModalMode(null)}
        orderId={order.id}
        orderNumber={order.orderNumber}
        currentStatus={order.status}
        currentPaymentStatus={order.paymentStatus}
        initialInternalNotes={order.internalNotes}
        mode={statusModalMode ?? "change"}
        onUpdated={(updated) => {
          setOrder(updated);
          setInternalNotesDraft(updated.internalNotes ?? "");
        }}
      />
    </div>
  );
}
