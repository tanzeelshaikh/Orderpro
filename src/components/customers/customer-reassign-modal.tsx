"use client";

import React, { useMemo, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import type { CityWithStats } from "@/services/city.service";
import type { CustomerDTO } from "@/services/customer.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";
import type { SalesmanOptionItem } from "./customer-form-modal";

export interface CustomerReassignModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: CustomerDTO | null;
  cities: CityWithStats[];
  salesmen: SalesmanOptionItem[];
  onSaved: (updated: CustomerDTO) => void;
}

export function CustomerReassignModal(props: CustomerReassignModalProps) {
  if (!props.isOpen || !props.customer) return null;

  return (
    <CustomerReassignModalContent
      key={`reassign-customer-${props.customer.id}-${props.customer.cityId ?? "none"}-${
        props.customer.salesmanId ?? "none"
      }`}
      {...props}
      customer={props.customer}
    />
  );
}

function CustomerReassignModalContent({
  isOpen,
  onClose,
  customer,
  cities,
  salesmen,
  onSaved,
}: Omit<CustomerReassignModalProps, "customer"> & { customer: CustomerDTO }) {
  const toast = useToast();
  const [cityId, setCityId] = useState<string>(
    customer.cityId ? String(customer.cityId) : ""
  );
  const [salesmanId, setSalesmanId] = useState<string>(
    customer.salesmanId ? String(customer.salesmanId) : ""
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const salesmanSelectOptions = useMemo(() => {
    const selectedCityNum = cityId ? Number(cityId) : null;
    const sorted = [...salesmen].sort((a, b) => {
      const aMatch = selectedCityNum && a.cityId === selectedCityNum ? 1 : 0;
      const bMatch = selectedCityNum && b.cityId === selectedCityNum ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.name.localeCompare(b.name);
    });
    return sorted.map((rep) => ({
      value: String(rep.id),
      label: `${rep.name} (${rep.code})${
        rep.cityName ? ` — ${rep.cityName}` : ""
      }${
        selectedCityNum && rep.cityId === selectedCityNum ? " ★ City Match" : ""
      }`,
    }));
  }, [salesmen, cityId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSaving(true);
    try {
      const response = await fetch(`/api/customers/${customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cityId: cityId ? Number(cityId) : null,
          salesmanId: salesmanId ? Number(salesmanId) : null,
        }),
      });

      const payload = (await response.json()) as ApiResponse<CustomerDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to update territory/salesman."
        );
      }

      toast.success(
        "Territory & Salesman Updated",
        `"${payload.data.name}" updated without affecting historical orders.`
      );
      onSaved(payload.data);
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
      title="Change Customer City & Salesman"
      description={`Update territory and assigned salesman for "${customer.name}"${
        customer.shopName ? ` (${customer.shopName})` : ""
      }.`}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="customer-reassign-form"
            variant="primary"
            isLoading={isSaving}
          >
            Save Assignment
          </Button>
        </>
      }
    >
      <form
        id="customer-reassign-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {errorMsg && <ErrorAlert message={errorMsg} />}

        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-slate-700">
          <ArrowRightLeft className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
          <p>
            Reassigning a customer&apos;s city or salesman applies to their
            profile and future orders while preserving historical order records.
          </p>
        </div>

        <FormField label="City" htmlFor="reassign-cust-city">
          <Select
            id="reassign-cust-city"
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
            options={[
              { value: "", label: "Unassigned City" },
              ...cities.map((c) => ({
                value: String(c.id),
                label: `${c.name}${c.isActive ? "" : " (Inactive)"}`,
              })),
            ]}
          />
        </FormField>

        <FormField
          label="Assigned Salesman (Optional)"
          htmlFor="reassign-cust-salesman"
        >
          <Select
            id="reassign-cust-salesman"
            value={salesmanId}
            onChange={(e) => setSalesmanId(e.target.value)}
            options={[
              { value: "", label: "No Salesman Assigned" },
              ...salesmanSelectOptions,
            ]}
          />
        </FormField>
      </form>
    </Modal>
  );
}
