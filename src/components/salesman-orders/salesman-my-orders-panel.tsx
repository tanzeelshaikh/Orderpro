"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  ClipboardList,
  Eye,
  Lock,
  RefreshCw,
  Store,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderStatus } from "@/db/schema";
import type {
  OrderDetailsDTO,
  OrderListItemDTO,
  OrderListResponse,
} from "@/services/order.service";
import type { VerifiedSalesmanSession } from "@/services/salesman-auth.service";
import type { ApiResponse } from "@/lib/errors";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListRowsSkeleton } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/forms";
import { SearchInput } from "@/components/search";
import { WhatsAppShareButton } from "@/components/orders/whatsapp-share-button";
import { useToast } from "@/providers/toast-provider";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";

export interface SalesmanMyOrdersPanelProps {
  session: VerifiedSalesmanSession;
}

export function SalesmanMyOrdersPanel({ session }: SalesmanMyOrdersPanelProps) {
  const toast = useToast();
  const { permissions } = session;

  const [ordersData, setOrdersData] = useState<OrderListResponse | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [inspectingOrder, setInspectingOrder] =
    useState<OrderDetailsDTO | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [updatingStatusOrderId, setUpdatingStatusOrderId] = useState<
    number | null
  >(null);

  const fetchMyOrders = useCallback(
    async (opts?: {
      search?: string;
      status?: "all" | OrderStatus;
      background?: boolean;
    }) => {
      if (opts?.background) {
        setIsSyncing(true);
      } else {
        setIsLoading(true);
      }
      setSyncError(null);

      try {
        const qSearch = opts?.search !== undefined ? opts.search : search;
        const qStatus = opts?.status ?? statusFilter;

        const url = new URL("/api/salesman-orders", window.location.origin);
        url.searchParams.set("pageSize", "30");
        if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
        if (qStatus !== "all") url.searchParams.set("status", qStatus);

        const res = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<OrderListResponse>;
        if (!res.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Failed to synchronize salesman orders."
          );
        }

        setOrdersData(payload.data);
        setLastSyncedAt(payload.data.summary.lastSyncedAt);
      } catch (err) {
        setSyncError(
          getErrorMessage(err, "Could not sync order status updates.")
        );
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [search, statusFilter]
  );

  useEffect(() => {
    const controller = new AbortController();

    async function initialSync() {
      try {
        const res = await fetch("/api/salesman-orders?pageSize=30", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload =
          (await res.json()) as ApiResponse<OrderListResponse>;
        if (!controller.signal.aborted) {
          if (!res.ok || !payload.success || !payload.data) {
            setSyncError(
              payload.error?.message ?? "Failed to synchronize salesman orders."
            );
          } else {
            setOrdersData(payload.data);
            setLastSyncedAt(payload.data.summary.lastSyncedAt);
            setSyncError(null);
          }
          setIsLoading(false);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setSyncError(
            getErrorMessage(err, "Could not sync order status updates.")
          );
          setIsLoading(false);
        }
      }
    }

    void initialSync();
    return () => controller.abort();
  }, [session.salesman.id]);

  // Automatic 15s background polling + tab focus sync so Owner/Admin status changes appear immediately
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchMyOrders({ background: true });
      }
    }, 15_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchMyOrders({ background: true });
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchMyOrders]);

  const handleInspectOrder = async (ord: OrderListItemDTO) => {
    setIsLoadingDetail(true);
    try {
      const res = await fetch(`/api/salesman-orders/${ord.id}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Unable to load order.");
      }
      setInspectingOrder(payload.data);
    } catch (err) {
      toast.error("Sync Error", getErrorMessage(err));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handlePermittedStatusChange = async (
    orderId: number,
    nextStatus: OrderStatus
  ) => {
    setUpdatingStatusOrderId(orderId);
    try {
      const res = await fetch(`/api/salesman-orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await res.json()) as ApiResponse<OrderDetailsDTO>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Status update not permitted."
        );
      }
      toast.success(
        "Status Synchronized",
        `Order ${payload.data.orderNumber} updated.`
      );
      await fetchMyOrders({ background: true });
    } catch (err) {
      toast.error("Not Authorized", getErrorMessage(err));
    } finally {
      setUpdatingStatusOrderId(null);
    }
  };

  const items = ordersData?.items ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-blue-600" />
              <span>My Submitted Orders &amp; Live Status</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Owner/Admin approvals, dispatches, deliveries, and rejections
              synchronize automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!permissions.allowSalesmanStatusModify && (
              <Badge variant="outline">
                <Lock className="h-3 w-3 mr-1 text-slate-500" />
                Status Controlled by Owner/Admin
              </Badge>
            )}
            <Button
              size="sm"
              variant="outline"
              isLoading={isLoading || isSyncing}
              onClick={() => void fetchMyOrders()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Sync Status
            </Button>
          </div>
        </div>

        {/* Search & Status Filter */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-center">
          <div className="sm:col-span-7">
            <SearchInput
              value={search}
              onChange={setSearch}
              onDebouncedChange={(val) =>
                void fetchMyOrders({ search: val })
              }
              isLoading={isLoading}
              placeholder="Search order #, customer, or shop name..."
            />
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter by synchronized status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | OrderStatus;
                setStatusFilter(next);
                void fetchMyOrders({ status: next });
              }}
              options={[
                { value: "all", label: "Status: All" },
                { value: "pending", label: "Pending" },
                { value: "confirmed", label: "Confirmed" },
                { value: "processing", label: "Processing" },
                { value: "dispatched", label: "Dispatched" },
                { value: "delivered", label: "Delivered" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ]}
            />
          </div>
          <div className="sm:col-span-2 text-right text-[11px] text-slate-400">
            {lastSyncedAt
              ? `Synced ${formatDateTime(lastSyncedAt)}`
              : "Syncing..."}
          </div>
        </div>
      </Card>

      {/* Sync Error + Retry */}
      {syncError && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-2xl border border-red-200 bg-red-50/85 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-xs text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <span>{syncError}</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void fetchMyOrders()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry Sync
          </Button>
        </div>
      )}

      {isLoading && !ordersData ? (
        <Card className="p-4">
          <ListRowsSkeleton rows={4} />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardList}
            compact
            title="No submitted orders found"
            description="Orders you submit from this terminal will appear here with live Owner/Admin approval and delivery statuses."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((ord) => {
            const statusMeta =
              APP_CONFIG.orders.statuses[ord.status] ??
              APP_CONFIG.orders.statuses.pending;
            const isLockedFinal =
              ord.status === "rejected" ||
              ord.status === "cancelled" ||
              ord.status === "delivered" ||
              ord.status === "completed";

            return (
              <Card
                key={ord.id}
                className="p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-slate-900">
                        {ord.orderNumber}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Placed: {formatDateTime(ord.orderDate)}
                      </p>
                    </div>
                    <Badge variant={statusMeta.variant} dot>
                      {statusMeta.label}
                    </Badge>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {ord.customerName}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Store className="h-3 w-3 text-slate-400 shrink-0" />
                      <span>
                        {ord.shopName || "—"} • {ord.cityName || "Unassigned"}
                      </span>
                    </p>
                  </div>

                  {(ord.status === "rejected" || ord.status === "cancelled") &&
                    ord.rejectionReason && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-800">
                        <Ban className="h-3.5 w-3.5 shrink-0 text-red-600 mt-0.5" />
                        <span>
                          <strong>Admin Note:</strong> {ord.rejectionReason}
                        </span>
                      </div>
                    )}

                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/85 px-3 py-2 text-xs">
                    <span className="text-slate-600">
                      {formatNumber(ord.itemCount)} products (
                      {formatNumber(ord.totalUnits)} units)
                    </span>
                    <span className="text-sm font-extrabold text-blue-700 tabular-nums">
                      {formatCurrency(ord.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  {permissions.allowSalesmanStatusModify && !isLockedFinal ? (
                    <Select
                      aria-label={`Update status for ${ord.orderNumber}`}
                      disabled={updatingStatusOrderId === ord.id}
                      value={ord.status}
                      onChange={(e) =>
                        void handlePermittedStatusChange(
                          ord.id,
                          e.target.value as OrderStatus
                        )
                      }
                      options={[
                        { value: "pending", label: "Pending" },
                        { value: "confirmed", label: "Confirmed" },
                        { value: "processing", label: "Processing" },
                        { value: "dispatched", label: "Dispatched" },
                        { value: "delivered", label: "Delivered" },
                      ]}
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400 truncate">
                      Status synced: {formatDateTime(ord.statusUpdatedAt)}
                    </span>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={isLoadingDetail}
                    onClick={() => void handleInspectOrder(ord)}
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                  >
                    Inspect
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Synchronized Order Details Modal for Salesman */}
      <Modal
        isOpen={Boolean(inspectingOrder)}
        onClose={() => setInspectingOrder(null)}
        title={
          inspectingOrder
            ? `Order ${inspectingOrder.orderNumber}`
            : "Order Details"
        }
        description={
          inspectingOrder
            ? `Live Status: ${
                APP_CONFIG.orders.statuses[inspectingOrder.status]?.label ??
                inspectingOrder.status
              } • Updated ${formatDateTime(inspectingOrder.statusUpdatedAt)}`
            : undefined
        }
        size="lg"
        footer={
          <>
            {inspectingOrder && (
              <WhatsAppShareButton
                order={inspectingOrder}
                showCopyAction
                label="Share WhatsApp"
              />
            )}
            <Button variant="navy" onClick={() => setInspectingOrder(null)}>
              Close
            </Button>
          </>
        }
      >
        {inspectingOrder && (
          <div className="space-y-4">
            {inspectingOrder.rejectionReason && (
              <div className="rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs text-red-800">
                <strong>Owner / Admin Reason:</strong>{" "}
                {inspectingOrder.rejectionReason}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 text-xs space-y-1">
              <p className="text-sm font-bold text-slate-900">
                {inspectingOrder.customerName}
              </p>
              <p className="text-slate-600">
                {inspectingOrder.shopName
                  ? `${inspectingOrder.shopName} • `
                  : ""}
                {inspectingOrder.customerPhone || "No phone"} •{" "}
                {inspectingOrder.cityName || "Unassigned"}
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm">
              {inspectingOrder.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {it.productName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {it.quantity} {it.unit} × {formatCurrency(it.unitPrice)}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatCurrency(it.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-[#0F172A] p-4 text-white flex items-center justify-between">
              <span className="text-sm font-bold">Grand Total</span>
              <span className="text-lg font-extrabold text-blue-400 tabular-nums">
                {formatCurrency(inspectingOrder.totalAmount)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
