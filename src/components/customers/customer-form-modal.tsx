"use client";

import React, { useMemo, useState } from "react";
import { Phone, Plus, Store } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CityWithStats } from "@/services/city.service";
import type { CustomerDTO } from "@/services/customer.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ErrorAlert } from "@/components/ui/error-state";
import {
  FormField,
  Input,
  Select,
  Textarea,
  Switch,
} from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

const CUSTOM_CUSTOMER_TYPE = "__CUSTOM_TYPE__";

export interface SalesmanOptionItem {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  isActive: boolean;
}

export interface CustomerFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCustomer: CustomerDTO | null;
  cities: CityWithStats[];
  salesmen: SalesmanOptionItem[];
  defaultCityId?: number | null;
  defaultSalesmanId?: number | null;
  onCityCreated?: (created: CityWithStats) => void;
  onSaved: (saved: CustomerDTO) => void;
}

export function CustomerFormModal(props: CustomerFormModalProps) {
  if (!props.isOpen) return null;

  return (
    <CustomerFormModalContent
      key={
        props.editingCustomer
          ? `edit-customer-${props.editingCustomer.id}-${props.editingCustomer.updatedAt}`
          : `new-customer-${props.defaultCityId ?? "none"}-${
              props.defaultSalesmanId ?? "none"
            }`
      }
      {...props}
    />
  );
}

function CustomerFormModalContent({
  isOpen,
  onClose,
  editingCustomer,
  cities,
  salesmen,
  defaultCityId,
  defaultSalesmanId,
  onCityCreated,
  onSaved,
}: CustomerFormModalProps) {
  const toast = useToast();
  const isEditing = Boolean(editingCustomer);
  const standardTypes: readonly string[] = APP_CONFIG.customers.standardTypes;

  const initialIsStandardType = editingCustomer
    ? standardTypes.includes(editingCustomer.customerType)
    : true;

  const [name, setName] = useState(editingCustomer?.name ?? "");
  const [shopName, setShopName] = useState(editingCustomer?.shopName ?? "");
  const [phone, setPhone] = useState(editingCustomer?.phone ?? "");
  const [cityId, setCityId] = useState<string>(
    editingCustomer
      ? editingCustomer.cityId
        ? String(editingCustomer.cityId)
        : ""
      : defaultCityId
      ? String(defaultCityId)
      : ""
  );
  const [salesmanId, setSalesmanId] = useState<string>(
    editingCustomer
      ? editingCustomer.salesmanId
        ? String(editingCustomer.salesmanId)
        : ""
      : defaultSalesmanId
      ? String(defaultSalesmanId)
      : ""
  );
  const [typeSelection, setTypeSelection] = useState<string>(
    editingCustomer
      ? initialIsStandardType
        ? editingCustomer.customerType
        : CUSTOM_CUSTOMER_TYPE
      : APP_CONFIG.customers.defaultType
  );
  const [customType, setCustomType] = useState<string>(
    editingCustomer && !initialIsStandardType ? editingCustomer.customerType : ""
  );
  const [openingBalance, setOpeningBalance] = useState<string>(
    editingCustomer ? editingCustomer.openingBalance.toFixed(2) : "0.00"
  );
  const [address, setAddress] = useState(editingCustomer?.address ?? "");
  const [notes, setNotes] = useState(editingCustomer?.notes ?? "");
  const [isActive, setIsActive] = useState(editingCustomer?.isActive ?? true);

  // Inline quick city creation
  const [showInlineCity, setShowInlineCity] = useState(false);
  const [inlineCityName, setInlineCityName] = useState("");
  const [isCreatingCity, setIsCreatingCity] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Prioritize salesmen matching the selected city at top of dropdown
  const sortedSalesmenOptions = useMemo(() => {
    const selectedCityNum = cityId ? Number(cityId) : null;
    const sorted = [...salesmen].sort((a, b) => {
      const aMatch = selectedCityNum && a.cityId === selectedCityNum ? 1 : 0;
      const bMatch = selectedCityNum && b.cityId === selectedCityNum ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.name.localeCompare(b.name);
    });

    return sorted.map((rep) => {
      const cityTag = rep.cityName ? ` — ${rep.cityName}` : "";
      const matchTag =
        selectedCityNum && rep.cityId === selectedCityNum ? " ★ City Match" : "";
      const inactiveTag = rep.isActive ? "" : " (Inactive)";
      return {
        value: String(rep.id),
        label: `${rep.name} (${rep.code})${cityTag}${matchTag}${inactiveTag}`,
      };
    });
  }, [salesmen, cityId]);

  const handleQuickCreateCity = async () => {
    if (!inlineCityName.trim()) return;
    setIsCreatingCity(true);
    try {
      const response = await fetch("/api/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: inlineCityName.trim(), isActive: true }),
      });
      const payload = (await response.json()) as ApiResponse<CityWithStats>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to create city.");
      }
      onCityCreated?.(payload.data);
      setCityId(String(payload.data.id));
      setInlineCityName("");
      setShowInlineCity(false);
      toast.success("City Added", `Selected "${payload.data.name}".`);
    } catch (err) {
      toast.error("City Error", getErrorMessage(err));
    } finally {
      setIsCreatingCity(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const resolvedType =
      typeSelection === CUSTOM_CUSTOMER_TYPE
        ? customType.trim()
        : typeSelection;

    const clientErrors: Record<string, string> = {};
    if (!name.trim()) clientErrors.name = "Customer name is required.";
    if (!resolvedType) {
      clientErrors.customerType = "Please specify a customer type.";
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = editingCustomer
        ? `/api/customers/${editingCustomer.id}`
        : "/api/customers";
      const method = editingCustomer ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          shopName: shopName.trim() || null,
          phone: phone.trim() || null,
          cityId: cityId ? Number(cityId) : null,
          salesmanId: salesmanId ? Number(salesmanId) : null,
          customerType: resolvedType,
          openingBalance: Number.parseFloat(openingBalance || "0"),
          address: address.trim() || null,
          notes: notes.trim() || null,
          isActive,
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
        throw new Error(payload.error?.message ?? "Failed to save customer.");
      }

      toast.success(
        isEditing ? "Customer Updated" : "Customer Added",
        `"${payload.data.name}" (${payload.data.code}) saved.`
      );
      onSaved(payload.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, "Unable to save customer."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? "Edit Customer" : "Add New Customer"}
      description={
        isEditing
          ? `Update details, territory, or salesman for "${editingCustomer?.name}". Historical orders remain preserved.`
          : "Register a customer account with shop name, territory, optional salesman, and opening balance."
      }
      size="xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="customer-form"
            variant="primary"
            isLoading={isSubmitting}
          >
            {isEditing ? "Save Customer Changes" : "Add Customer"}
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && <ErrorAlert message={formError} />}

        {/* Section 1: Customer & Shop Identity */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Customer &amp; Shop Information
            </h3>
            {isEditing && editingCustomer && (
              <Badge variant="outline">{editingCustomer.code}</Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Customer Name"
              htmlFor="cust-name"
              required
              error={fieldErrors.name}
            >
              <Input
                id="cust-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                hasError={Boolean(fieldErrors.name)}
                placeholder="e.g., David Reynolds"
                autoFocus
              />
            </FormField>

            <FormField
              label="Shop Name"
              htmlFor="cust-shop-name"
              error={fieldErrors.shopName}
            >
              <Input
                id="cust-shop-name"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                hasError={Boolean(fieldErrors.shopName)}
                leftIcon={<Store className="h-4 w-4" />}
                placeholder="e.g., Reynolds Fresh Mart"
              />
            </FormField>

            <FormField
              label="Phone Number"
              htmlFor="cust-phone"
              error={fieldErrors.phone}
            >
              <Input
                id="cust-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                hasError={Boolean(fieldErrors.phone)}
                leftIcon={<Phone className="h-4 w-4" />}
                placeholder="e.g., +1 (555) 890-1234"
              />
            </FormField>

            <FormField
              label="Customer Type"
              htmlFor="cust-type"
              required
              error={fieldErrors.customerType}
            >
              <Select
                id="cust-type"
                value={typeSelection}
                onChange={(e) => setTypeSelection(e.target.value)}
                options={[
                  ...standardTypes.map((t) => ({ value: t, label: t })),
                  {
                    value: CUSTOM_CUSTOMER_TYPE,
                    label: "Other (Custom Customer Type)...",
                  },
                ]}
              />
            </FormField>

            {typeSelection === CUSTOM_CUSTOMER_TYPE && (
              <FormField
                label="Custom Customer Type"
                htmlFor="cust-custom-type"
                required
                error={fieldErrors.customerType}
                className="sm:col-span-2"
              >
                <Input
                  id="cust-custom-type"
                  value={customType}
                  onChange={(e) => setCustomType(e.target.value)}
                  hasError={Boolean(fieldErrors.customerType)}
                  placeholder="e.g., Supermarket, HORECA, Pharmacy, Franchise"
                />
              </FormField>
            )}
          </div>
        </div>

        {/* Section 2: Territory, Salesman & Balance */}
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. City, Assigned Salesman &amp; Opening Balance
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="cust-city"
                  className="block text-xs sm:text-sm font-semibold text-slate-700"
                >
                  City
                </label>
                <button
                  type="button"
                  onClick={() => setShowInlineCity((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>{showInlineCity ? "Cancel" : "Add City"}</span>
                </button>
              </div>

              {showInlineCity ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/40 p-2">
                  <Input
                    value={inlineCityName}
                    onChange={(e) => setInlineCityName(e.target.value)}
                    placeholder="City name..."
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    isLoading={isCreatingCity}
                    onClick={handleQuickCreateCity}
                  >
                    Add
                  </Button>
                </div>
              ) : (
                <Select
                  id="cust-city"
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
              )}
            </div>

            <FormField
              label="Assigned Salesman (Optional)"
              htmlFor="cust-salesman"
              error={fieldErrors.salesmanId}
            >
              <Select
                id="cust-salesman"
                value={salesmanId}
                onChange={(e) => setSalesmanId(e.target.value)}
                options={[
                  { value: "", label: "No Salesman Assigned" },
                  ...sortedSalesmenOptions,
                ]}
              />
            </FormField>

            <FormField
              label="Opening Balance"
              htmlFor="cust-opening-balance"
              hint="Initial receivable balance"
              error={fieldErrors.openingBalance}
            >
              <Input
                id="cust-opening-balance"
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                hasError={Boolean(fieldErrors.openingBalance)}
              />
            </FormField>
          </div>
        </div>

        {/* Section 3: Address, Notes & Status */}
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              3. Delivery Address, Notes &amp; Status
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Address" htmlFor="cust-address">
              <Textarea
                id="cust-address"
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop street address, landmark, or delivery dock..."
              />
            </FormField>

            <FormField label="Notes" htmlFor="cust-notes">
              <Textarea
                id="cust-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Payment terms, preferred delivery hours, or account notes..."
              />
            </FormField>
          </div>

          <Switch
            id="cust-active"
            checked={isActive}
            onChange={setIsActive}
            label="Active Customer Status"
            description="Active customers are selectable during sales order creation."
          />
        </div>
      </form>
    </Modal>
  );
}
