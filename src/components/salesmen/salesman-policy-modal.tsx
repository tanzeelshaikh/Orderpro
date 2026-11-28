"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { OrderStatus } from "@/db/schema";
import type { SalesmanOrderPolicy } from "@/services/salesman-policy.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Input, Select, Switch } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

export interface SalesmanPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (policy: SalesmanOrderPolicy) => void;
}

export function SalesmanPolicyModal({
  isOpen,
  onClose,
  onSaved,
}: SalesmanPolicyModalProps) {
  const toast = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [allowCitySelection, setAllowCitySelection] = useState(false);
  const [allowCustomPrice, setAllowCustomPrice] = useState(false);
  const [allowItemDiscount, setAllowItemDiscount] = useState(true);
  const [maxItemDiscountPercent, setMaxItemDiscountPercent] = useState("10");
  const [allowOrderDiscount, setAllowOrderDiscount] = useState(true);
  const [maxOrderDiscountPercent, setMaxOrderDiscountPercent] = useState("10");
  const [maxOrderDiscountAmount, setMaxOrderDiscountAmount] = useState("100");
  const [enforceStockLimit, setEnforceStockLimit] = useState(true);
  const [defaultOrderStatus, setDefaultOrderStatus] =
    useState<OrderStatus>("pending");
  const [allowSalesmanStatusModify, setAllowSalesmanStatusModify] =
    useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    async function loadPolicy() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/salesman-policy", { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<SalesmanOrderPolicy>;
        if (!res.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Unable to load Owner/Admin policy."
          );
        }
        if (!active) return;
        const p = payload.data;
        setAllowCitySelection(p.allowCitySelection);
        setAllowCustomPrice(p.allowCustomPrice);
        setAllowItemDiscount(p.allowItemDiscount);
        setMaxItemDiscountPercent(String(p.maxItemDiscountPercent));
        setAllowOrderDiscount(p.allowOrderDiscount);
        setMaxOrderDiscountPercent(String(p.maxOrderDiscountPercent));
        setMaxOrderDiscountAmount(String(p.maxOrderDiscountAmount));
        setEnforceStockLimit(p.enforceStockLimit);
        setDefaultOrderStatus(p.defaultOrderStatus);
        setAllowSalesmanStatusModify(Boolean(p.allowSalesmanStatusModify));
      } catch (err) {
        if (active) setErrorMsg(getErrorMessage(err));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadPolicy();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSaving(true);

    try {
      const res = await fetch("/api/salesman-policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowCitySelection,
          allowCustomPrice,
          allowItemDiscount,
          maxItemDiscountPercent: Number.parseFloat(
            maxItemDiscountPercent || "0"
          ),
          allowOrderDiscount,
          maxOrderDiscountPercent: Number.parseFloat(
            maxOrderDiscountPercent || "0"
          ),
          maxOrderDiscountAmount: Number.parseFloat(
            maxOrderDiscountAmount || "0"
          ),
          enforceStockLimit,
          defaultOrderStatus,
          allowSalesmanStatusModify,
        }),
      });

      const payload =
        (await res.json()) as ApiResponse<SalesmanOrderPolicy>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to update Owner/Admin policy."
        );
      }

      toast.success(
        "Salesman Order Policy Saved",
        "Discount limits, stock enforcement, and territory rules updated."
      );
      onSaved?.(payload.data);
      onClose();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSaving ? () => {} : onClose}
      title="Owner / Admin — Salesman Order & Discount Policy"
      description="Control discount limits, stock validation, territory selection, and default status enforced on all Salesman orders."
      size="lg"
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
            form="salesman-policy-form"
            variant="primary"
            isLoading={isSaving}
            disabled={isLoading}
            leftIcon={<ShieldCheck className="h-4 w-4" />}
          >
            Save Policy
          </Button>
        </>
      }
    >
      <form
        id="salesman-policy-form"
        onSubmit={handleSave}
        className="space-y-4"
      >
        {errorMsg && <ErrorAlert message={errorMsg} />}

        <div className="space-y-3">
          <Switch
            id="policy-item-disc"
            checked={allowItemDiscount}
            onChange={setAllowItemDiscount}
            label="Authorize Product-Level Discounts"
            description="Allow salesmen to enter per-product discounts within the configured percentage limit."
          />

          {allowItemDiscount && (
            <FormField
              label="Max Product-Level Discount (%)"
              htmlFor="policy-max-item-pct"
              hint="Any product discount exceeding this % of line gross is rejected by the backend."
            >
              <Input
                id="policy-max-item-pct"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={maxItemDiscountPercent}
                onChange={(e) => setMaxItemDiscountPercent(e.target.value)}
              />
            </FormField>
          )}

          <Switch
            id="policy-order-disc"
            checked={allowOrderDiscount}
            onChange={setAllowOrderDiscount}
            label="Authorize Order-Level Discounts"
            description="Allow salesmen to apply an overall order discount within Owner/Admin limits."
          />

          {allowOrderDiscount && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                label="Max Order Discount (%)"
                htmlFor="policy-max-order-pct"
              >
                <Input
                  id="policy-max-order-pct"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={maxOrderDiscountPercent}
                  onChange={(e) => setMaxOrderDiscountPercent(e.target.value)}
                />
              </FormField>

              <FormField
                label="Max Order Discount Amount ($)"
                htmlFor="policy-max-order-amt"
                hint="Absolute dollar cap per order"
              >
                <Input
                  id="policy-max-order-amt"
                  type="number"
                  min="0"
                  step="1"
                  value={maxOrderDiscountAmount}
                  onChange={(e) => setMaxOrderDiscountAmount(e.target.value)}
                />
              </FormField>
            </div>
          )}

          <Switch
            id="policy-city-select"
            checked={allowCitySelection}
            onChange={setAllowCitySelection}
            label="Allow Global Multi-City Selection"
            description="When off, salesmen are locked to their assigned city unless individually authorized."
          />

          <Switch
            id="policy-custom-price"
            checked={allowCustomPrice}
            onChange={setAllowCustomPrice}
            label="Allow Custom Unit Price Override"
            description="When off, salesmen must strictly choose catalog Wholesale or Retail prices."
          />

          <Switch
            id="policy-stock-limit"
            checked={enforceStockLimit}
            onChange={setEnforceStockLimit}
            label="Enforce Available Stock Validation"
            description="Reject salesman order submissions if requested quantities exceed available stock."
          />

          <Switch
            id="policy-salesman-status-modify"
            checked={allowSalesmanStatusModify}
            onChange={setAllowSalesmanStatusModify}
            label="Permit Salesman Status Modification"
            description="When off (recommended), only Owner/Admin can approve, dispatch, deliver, reject, or cancel orders."
          />

          <FormField
            label="Default Salesman Order Status"
            htmlFor="policy-default-status"
          >
            <Select
              id="policy-default-status"
              value={defaultOrderStatus}
              onChange={(e) =>
                setDefaultOrderStatus(e.target.value as OrderStatus)
              }
              options={[
                { value: "pending", label: "Pending (Recommended)" },
                { value: "confirmed", label: "Confirmed" },
              ]}
            />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
