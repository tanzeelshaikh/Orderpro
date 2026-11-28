"use client";

import React, { useState } from "react";
import { Lock, MapPin, Phone, Store, UserCheck } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CityWithStats } from "@/services/city.service";
import type { CustomerDTO } from "@/services/customer.service";
import type { VerifiedSalesmanSession } from "@/services/salesman-auth.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Input, Select, Textarea } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

export interface SalesmanNewCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: VerifiedSalesmanSession;
  cities: CityWithStats[];
  selectedCityId: string;
  onCustomerCreated: (created: CustomerDTO) => void;
}

export function SalesmanNewCustomerModal(props: SalesmanNewCustomerModalProps) {
  if (!props.isOpen) return null;

  return (
    <SalesmanNewCustomerModalContent
      key={`salesman-new-cust-${props.session.salesman.id}-${props.selectedCityId}`}
      {...props}
    />
  );
}

function SalesmanNewCustomerModalContent({
  isOpen,
  onClose,
  session,
  cities,
  selectedCityId,
  onCustomerCreated,
}: SalesmanNewCustomerModalProps) {
  const toast = useToast();
  const { salesman, permissions } = session;

  const [name, setName] = useState("");
  const [shopName, setShopName] = useState("");
  const [phone, setPhone] = useState("");
  const [customerType, setCustomerType] = useState<string>(
    APP_CONFIG.customers.defaultType
  );
  const [cityId, setCityId] = useState<string>(
    permissions.effectiveAllowCitySelection
      ? selectedCityId || (salesman.cityId ? String(salesman.cityId) : "")
      : salesman.cityId
      ? String(salesman.cityId)
      : selectedCityId
  );
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const canChooseCity =
    permissions.effectiveAllowCitySelection || salesman.cityId === null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});

    if (!name.trim()) {
      setFieldErrors({ name: "Customer name is required." });
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/salesman-customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          shopName: shopName.trim() || null,
          phone: phone.trim() || null,
          cityId: cityId ? Number(cityId) : null,
          customerType,
          address: address.trim() || null,
          notes: notes.trim() || null,
        }),
      });

      const payload = (await response.json()) as ApiResponse<CustomerDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        if (payload.error?.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(payload.error.details)) {
            mapped[k] = Array.isArray(v) ? v[0] : v;
          }
          setFieldErrors(mapped);
        }
        throw new Error(payload.error?.message ?? "Failed to create customer.");
      }

      toast.success(
        "Customer Created Centrally",
        `"${payload.data.name}" saved and linked to ${salesman.name}.`
      );
      onCustomerCreated(payload.data);
      onClose();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to create customer."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSaving ? () => {} : onClose}
      title="Create New Customer"
      description="Saved centrally and automatically linked to your verified Salesman account."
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
            form="salesman-new-customer-form"
            variant="primary"
            isLoading={isSaving}
          >
            Save &amp; Select Customer
          </Button>
        </>
      }
    >
      <form
        id="salesman-new-customer-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {errorMsg && <ErrorAlert message={errorMsg} />}

        {/* Locked Identity & Territory Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/60 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <UserCheck className="h-3.5 w-3.5 text-blue-600" />
            Salesman: {salesman.name} ({salesman.code})
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600">
            <Lock className="h-3 w-3 text-emerald-600" />
            Verified Account
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField
            label="Customer Name"
            htmlFor="sm-cust-name"
            required
            error={fieldErrors.name}
          >
            <Input
              id="sm-cust-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              hasError={Boolean(fieldErrors.name)}
              placeholder="e.g., Omar Farooq"
              autoFocus
            />
          </FormField>

          <FormField
            label="Shop Name"
            htmlFor="sm-cust-shop"
            error={fieldErrors.shopName}
          >
            <Input
              id="sm-cust-shop"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              leftIcon={<Store className="h-4 w-4" />}
              placeholder="e.g., Al-Noor Mart"
            />
          </FormField>

          <FormField
            label="Phone Number"
            htmlFor="sm-cust-phone"
            error={fieldErrors.phone}
          >
            <Input
              id="sm-cust-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              leftIcon={<Phone className="h-4 w-4" />}
              placeholder="e.g., 555-349-2200"
            />
          </FormField>

          <FormField label="Customer Type" htmlFor="sm-cust-type">
            <Select
              id="sm-cust-type"
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value)}
              options={APP_CONFIG.customers.standardTypes.map((t) => ({
                value: t,
                label: t,
              }))}
            />
          </FormField>
        </div>

        {canChooseCity ? (
          <FormField
            label="City"
            htmlFor="sm-cust-city"
            error={fieldErrors.cityId}
          >
            <Select
              id="sm-cust-city"
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              options={[
                { value: "", label: "Select City..." },
                ...cities
                  .filter((c) => c.isActive)
                  .map((c) => ({
                    value: String(c.id),
                    label: c.name,
                  })),
              ]}
            />
          </FormField>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="text-slate-500 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-blue-600" />
              Assigned Territory City
            </span>
            <span className="font-bold text-slate-900">
              {salesman.cityName || "Assigned City"}
            </span>
          </div>
        )}

        <FormField label="Customer Address" htmlFor="sm-cust-address">
          <Textarea
            id="sm-cust-address"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street address, shop number, or landmark..."
          />
        </FormField>

        <FormField label="Notes (Optional)" htmlFor="sm-cust-notes">
          <Textarea
            id="sm-cust-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery preference or account notes..."
          />
        </FormField>
      </form>
    </Modal>
  );
}
