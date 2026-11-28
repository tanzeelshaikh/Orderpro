"use client";

import React, { useState } from "react";
import { Phone, Plus } from "lucide-react";
import type { CityWithStats } from "@/services/city.service";
import type { SalesmanDTO } from "@/services/salesman.service";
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

export interface SalesmanFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingSalesman: SalesmanDTO | null;
  cities: CityWithStats[];
  defaultCityId?: number | null;
  onCityCreated?: (created: CityWithStats) => void;
  onSaved: (saved: SalesmanDTO) => void;
}

export function SalesmanFormModal(props: SalesmanFormModalProps) {
  if (!props.isOpen) return null;

  return (
    <SalesmanFormModalContent
      key={
        props.editingSalesman
          ? `edit-salesman-${props.editingSalesman.id}-${props.editingSalesman.updatedAt}`
          : `new-salesman-${props.defaultCityId ?? "none"}`
      }
      {...props}
    />
  );
}

function SalesmanFormModalContent({
  isOpen,
  onClose,
  editingSalesman,
  cities,
  defaultCityId,
  onCityCreated,
  onSaved,
}: SalesmanFormModalProps) {
  const toast = useToast();
  const isEditing = Boolean(editingSalesman);

  const [name, setName] = useState(editingSalesman?.name ?? "");
  const [phone, setPhone] = useState(editingSalesman?.phone ?? "");
  const [cityId, setCityId] = useState<string>(
    editingSalesman
      ? editingSalesman.cityId
        ? String(editingSalesman.cityId)
        : ""
      : defaultCityId
      ? String(defaultCityId)
      : ""
  );
  const [address, setAddress] = useState(editingSalesman?.address ?? "");
  const [notes, setNotes] = useState(editingSalesman?.notes ?? "");
  const [pin, setPin] = useState("");
  const [canSelectAnyCity, setCanSelectAnyCity] = useState(
    editingSalesman?.canSelectAnyCity ?? false
  );
  const [maxItemDiscountPercent, setMaxItemDiscountPercent] = useState<string>(
    editingSalesman?.maxItemDiscountPercent !== null &&
      editingSalesman?.maxItemDiscountPercent !== undefined
      ? String(editingSalesman.maxItemDiscountPercent)
      : ""
  );
  const [maxOrderDiscountPercent, setMaxOrderDiscountPercent] =
    useState<string>(
      editingSalesman?.maxOrderDiscountPercent !== null &&
        editingSalesman?.maxOrderDiscountPercent !== undefined
        ? String(editingSalesman.maxOrderDiscountPercent)
        : ""
    );
  const [isActive, setIsActive] = useState(editingSalesman?.isActive ?? true);

  // Inline quick city creation
  const [showInlineCity, setShowInlineCity] = useState(false);
  const [inlineCityName, setInlineCityName] = useState("");
  const [isCreatingCity, setIsCreatingCity] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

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
      toast.success("City Added", `Assigned city set to "${payload.data.name}".`);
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

    if (!name.trim()) {
      setFieldErrors({ name: "Salesman name is required." });
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = editingSalesman
        ? `/api/salesmen/${editingSalesman.id}`
        : "/api/salesmen";
      const method = editingSalesman ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          cityId: cityId ? Number(cityId) : null,
          address: address.trim() || null,
          notes: notes.trim() || null,
          ...(pin.trim() ? { pin: pin.trim() } : {}),
          canSelectAnyCity,
          maxItemDiscountPercent: maxItemDiscountPercent.trim()
            ? Number.parseFloat(maxItemDiscountPercent)
            : null,
          maxOrderDiscountPercent: maxOrderDiscountPercent.trim()
            ? Number.parseFloat(maxOrderDiscountPercent)
            : null,
          isActive,
        }),
      });

      const payload = (await response.json()) as ApiResponse<SalesmanDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        if (payload.error?.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(payload.error.details)) {
            mapped[k] = Array.isArray(v) ? v[0] : v;
          }
          setFieldErrors(mapped);
        }
        throw new Error(payload.error?.message ?? "Failed to save salesman.");
      }

      toast.success(
        isEditing ? "Salesman Updated" : "Salesman Added",
        `"${payload.data.name}" (${payload.data.code}) saved.`
      );
      onSaved(payload.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, "Unable to save salesman."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? "Edit Salesman" : "Add New Salesman"}
      description={
        isEditing
          ? `Update profile or territory for "${editingSalesman?.name}". Historical orders remain preserved.`
          : "Register a field sales representative and assign their operating city."
      }
      size="lg"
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
            form="salesman-form"
            variant="primary"
            isLoading={isSubmitting}
          >
            {isEditing ? "Save Changes" : "Add Salesman"}
          </Button>
        </>
      }
    >
      <form id="salesman-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && <ErrorAlert message={formError} />}

        {isEditing && editingSalesman && (
          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5 text-xs text-slate-600">
            <span>
              Staff Code:{" "}
              <strong className="font-mono text-slate-900">
                {editingSalesman.code}
              </strong>
            </span>
            <Badge variant="outline">
              {editingSalesman.totalOrders} Historical Orders Preserved
            </Badge>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Salesman Name"
            htmlFor="salesman-name"
            required
            error={fieldErrors.name}
          >
            <Input
              id="salesman-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              hasError={Boolean(fieldErrors.name)}
              placeholder="e.g., Michael Carter"
              autoFocus
            />
          </FormField>

          <FormField
            label="Phone Number"
            htmlFor="salesman-phone"
            error={fieldErrors.phone}
          >
            <Input
              id="salesman-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              hasError={Boolean(fieldErrors.phone)}
              leftIcon={<Phone className="h-4 w-4" />}
              placeholder="e.g., +1 (555) 234-5678"
            />
          </FormField>
        </div>

        {/* Assigned City with Quick Add City */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="salesman-city"
              className="block text-xs sm:text-sm font-semibold text-slate-700"
            >
              Assigned City
            </label>
            <button
              type="button"
              onClick={() => setShowInlineCity((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showInlineCity ? "Cancel new city" : "Quick Add City"}</span>
            </button>
          </div>

          {showInlineCity ? (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/40 p-2.5">
              <Input
                value={inlineCityName}
                onChange={(e) => setInlineCityName(e.target.value)}
                placeholder="New city name (e.g., Seattle)"
              />
              <Button
                type="button"
                size="sm"
                variant="primary"
                isLoading={isCreatingCity}
                onClick={handleQuickCreateCity}
              >
                Create
              </Button>
            </div>
          ) : (
            <Select
              id="salesman-city"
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

        <FormField label="Address" htmlFor="salesman-address">
          <Textarea
            id="salesman-address"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street address, office branch, or residential base..."
          />
        </FormField>

        <FormField
          label="Notes"
          htmlFor="salesman-notes"
          hint="Optional notes regarding route days, vehicle, or territory focus."
        >
          <Textarea
            id="salesman-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional salesman notes..."
          />
        </FormField>

        {/* Field App Credentials & Authorization Overrides */}
        <div className="rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Salesman Order Login &amp; Authorization
            </h4>
            <Badge variant="outline">
              {isEditing && editingSalesman?.hasCustomPin
                ? "Custom PIN Set"
                : "Default PIN: 1234"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField
              label={isEditing ? "New Access PIN (Optional)" : "Access PIN"}
              htmlFor="salesman-pin"
              hint="4–24 chars (blank uses 1234)"
              error={fieldErrors.pin}
            >
              <Input
                id="salesman-pin"
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                hasError={Boolean(fieldErrors.pin)}
                placeholder={isEditing ? "Leave blank to keep" : "Default: 1234"}
              />
            </FormField>

            <FormField
              label="Max Item Disc. % Override"
              htmlFor="salesman-max-item-disc"
              hint="Blank inherits Admin policy"
              error={fieldErrors.maxItemDiscountPercent}
            >
              <Input
                id="salesman-max-item-disc"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={maxItemDiscountPercent}
                onChange={(e) => setMaxItemDiscountPercent(e.target.value)}
                hasError={Boolean(fieldErrors.maxItemDiscountPercent)}
                placeholder="Inherit Global"
              />
            </FormField>

            <FormField
              label="Max Order Disc. % Override"
              htmlFor="salesman-max-order-disc"
              hint="Blank inherits Admin policy"
              error={fieldErrors.maxOrderDiscountPercent}
            >
              <Input
                id="salesman-max-order-disc"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={maxOrderDiscountPercent}
                onChange={(e) => setMaxOrderDiscountPercent(e.target.value)}
                hasError={Boolean(fieldErrors.maxOrderDiscountPercent)}
                placeholder="Inherit Global"
              />
            </FormField>
          </div>

          <Switch
            id="salesman-any-city"
            checked={canSelectAnyCity}
            onChange={setCanSelectAnyCity}
            label="Permit Multi-City Selection"
            description="Allow this salesman to select cities beyond their assigned city on the Salesman Order screen."
          />
        </div>

        <Switch
          id="salesman-active"
          checked={isActive}
          onChange={setIsActive}
          label="Active Salesman Status"
          description="Active salesmen can sign in, create customers, and submit field orders."
        />
      </form>
    </Modal>
  );
}
