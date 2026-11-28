"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, ExternalLink } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CustomerDTO } from "@/services/customer.service";
import type { OrderListResponse } from "@/services/order.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListRowsSkeleton } from "@/components/ui/loading-state";
import { ErrorAlert } from "@/components/ui/error-state";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";

export interface CustomerPreviousOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: CustomerDTO | null;
}

export function CustomerPreviousOrdersModal(
  props: CustomerPreviousOrdersModalProps
) {
  if (!props.isOpen || !props.customer) return null;

  return (
    <CustomerPreviousOrdersModalContent
      key={`prev-orders-cust-${props.customer.id}`}
      {...props}
      customer={props.customer}
    />
  );
}

function CustomerPreviousOrdersModalContent({
  isOpen,
  onClose,
  customer,
}: Omit<CustomerPreviousOrdersModalProps, "customer"> & {
  customer: CustomerDTO;
}) {
  const [data, setData] = useState<OrderListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOrders() {
      try {
        const res = await fetch(
          `/api/orders?customerId=${customer.id}&pageSize=15`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );
        const payload =
          (await res.json()) as ApiResponse<OrderListResponse>;
        if (!res.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Failed to load previous orders."
          );
        }
        setData(payload.data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg(getErrorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadOrders();
    return () => controller.abort();
  }, [customer.id]);

  const orders = data?.items ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Previous Orders — ${customer.name}`}
      description={`${
        customer.shopName ? `${customer.shopName} • ` : ""
      }Outstanding Balance: ${formatCurrency(customer.outstandingBalance)}`}
      size="lg"
      footer={
        <Button variant="navy" onClick={onClose}>
          Return to Order
        </Button>
      }
    >
      <div className="space-y-4">
        {errorMsg && <ErrorAlert message={errorMsg} />}

        {isLoading ? (
          <ListRowsSkeleton rows={4} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            compact
            title="No previous orders found"
            description={`${customer.name} does not have any recorded orders yet. This will be their first order.`}
          />
        ) : (
          <div className="space-y-2.5 max-h-[400px] overflow-y-auto pr-1">
            {orders.map((ord) => {
              const statusMeta =
                APP_CONFIG.orders.statuses[ord.status] ??
                APP_CONFIG.orders.statuses.pending;
              const payMeta =
                APP_CONFIG.orders.paymentStatuses[ord.paymentStatus] ??
                APP_CONFIG.orders.paymentStatuses.unpaid;

              return (
                <div
                  key={ord.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {ord.orderNumber}
                      </span>
                      <Badge variant={statusMeta.variant} dot>
                        {statusMeta.label}
                      </Badge>
                      <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {formatNumber(ord.itemCount)} item
                      {ord.itemCount === 1 ? "" : "s"} (
                      {formatNumber(ord.totalUnits)} units)
                      {ord.salesmanName ? ` • Rep: ${ord.salesmanName}` : ""}
                      {ord.cityName ? ` • ${ord.cityName}` : ""}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatDateTime(ord.orderDate)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(ord.totalAmount)}
                    </span>
                    <Link
                      href={`/orders/${ord.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
                      >
                        Inspect
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
