"use client";

import React, { useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, RefreshCw } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select, Textarea } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

export type OrderStatusModalMode = "reject" | "cancel" | "change";

export interface OrderStatusActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: number | null;
  orderNumber: string;
  currentStatus: OrderStatus;
  currentPaymentStatus?: PaymentStatus;
  initialInternalNotes?: string | null;
  mode: OrderStatusModalMode;
  onUpdated: (updated: OrderDetailsDTO) => void;
}

export function OrderStatusActionModal(props: OrderStatusActionModalProps) {
  if (!props.isOpen || !props.orderId) return null;

  return (
    <OrderStatusActionModalContent
      key={`status-modal-${props.orderId}-${props.mode}-${props.currentStatus}`}
      {...props}
      orderId={props.orderId}
    />
  );
}

function OrderStatusActionModalContent({
  isOpen,
  onClose,
  orderId,
  orderNumber,
  currentStatus,
  currentPaymentStatus = "unpaid",
  initialInternalNotes,
  mode,
  onUpdated,
}: Omit<OrderStatusActionModalProps, "orderId"> & { orderId: number }) {
  const toast = useToast();

  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>(
    mode === "reject"
      ? "rejected"
      : mode === "cancel"
      ? "cancelled"
      : currentStatus
  );
  const [paymentStatus, setPaymentStatus] =
    useState<PaymentStatus>(currentPaymentStatus);
  const [reason, setReason] = useState("");
  const [internalNotes, setInternalNotes] = useState(
    initialInternalNotes ?? ""
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isRejectOrCancel =
    mode === "reject" ||
    mode === "cancel" ||
    selectedStatus === "rejected" ||
    selectedStatus === "cancelled";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: selectedStatus,
          paymentStatus,
          ...(isRejectOrCancel
            ? { rejectionReason: reason.trim() || null }
            : {}),
          internalNotes: internalNotes.trim() || null,
        }),
      });

      const payload = (await response.json()) as ApiResponse<OrderDetailsDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to update order status."
        );
      }

      const statusLabel =
        APP_CONFIG.orders.statuses[payload.data.status]?.label ??
        payload.data.status;

      toast.success(
        `Order ${orderNumber} → ${statusLabel}`,
        "Order status synchronized across Owner & Salesman terminals."
      );
      onUpdated(payload.data);
      onClose();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to update order status."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTitle =
    mode === "reject"
      ? `Reject Order ${orderNumber}`
      : mode === "cancel"
      ? `Cancel Order ${orderNumber}`
      : `Change Status — ${orderNumber}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={modalTitle}
      description={
        isRejectOrCancel
          ? "Allocated product stock will be automatically restored and unpaid customer receivables reversed."
          : "Update fulfillment and payment status. The assigned salesman will immediately see the synchronized status."
      }
      size="md"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Back
          </Button>
          <Button
            type="submit"
            form="order-status-transition-form"
            variant={isRejectOrCancel ? "danger" : "primary"}
            isLoading={isSubmitting}
            leftIcon={
              mode === "reject" || mode === "cancel" ? (
                <Ban className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )
            }
          >
            {mode === "reject"
              ? "Confirm Rejection"
              : mode === "cancel"
              ? "Confirm Cancellation"
              : "Apply Status Update"}
          </Button>
        </>
      }
    >
      <form
        id="order-status-transition-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {errorMsg && <ErrorAlert message={errorMsg} />}

        {isRejectOrCancel && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <span>
              Marking an order as{" "}
              <strong>
                {selectedStatus === "rejected" ? "Rejected" : "Cancelled"}
              </strong>{" "}
              restores deducted warehouse stock and updates the salesman&apos;s
              live order feed.
            </span>
          </div>
        )}

        {mode === "change" && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField
              label="Target Order Status"
              htmlFor="modal-target-status"
            >
              <Select
                id="modal-target-status"
                value={selectedStatus}
                onChange={(e) =>
                  setSelectedStatus(e.target.value as OrderStatus)
                }
                options={[
                  { value: "pending", label: "Pending" },
                  { value: "confirmed", label: "Confirmed (Approved)" },
                  { value: "processing", label: "Processing" },
                  { value: "dispatched", label: "Dispatched" },
                  { value: "delivered", label: "Delivered" },
                  { value: "rejected", label: "Rejected" },
                  { value: "cancelled", label: "Cancelled" },
                ]}
              />
            </FormField>

            <FormField label="Payment Status" htmlFor="modal-payment-status">
              <Select
                id="modal-payment-status"
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as PaymentStatus)
                }
                options={[
                  { value: "unpaid", label: "Unpaid" },
                  { value: "partial", label: "Partial" },
                  { value: "paid", label: "Paid" },
                ]}
              />
            </FormField>
          </div>
        )}

        {isRejectOrCancel && (
          <FormField
            label={
              selectedStatus === "rejected"
                ? "Rejection Reason (Shared with Salesman)"
                : "Cancellation Reason (Shared with Salesman)"
            }
            htmlFor="modal-rejection-reason"
            hint="Visible to the assigned salesman on their mobile order terminal."
          >
            <Textarea
              id="modal-rejection-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                selectedStatus === "rejected"
                  ? "e.g., Credit limit exceeded or pricing verification required..."
                  : "e.g., Customer requested cancellation prior to dispatch..."
              }
              autoFocus
            />
          </FormField>
        )}

        <FormField
          label="Owner / Admin Internal Notes (Optional)"
          htmlFor="modal-internal-notes"
          hint="Private back-office notes — never shown to salesmen or customers."
        >
          <Textarea
            id="modal-internal-notes"
            rows={2}
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="Internal dispatch, credit, or warehouse note..."
          />
        </FormField>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <RefreshCw className="h-3 w-3" />
          <span>Synchronizes immediately with central database &amp; team devices</span>
        </div>
      </form>
    </Modal>
  );
}
