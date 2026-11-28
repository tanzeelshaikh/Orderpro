"use client";

import React, { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import type { CityWithStats } from "@/services/city.service";
import type { SalesmanDTO } from "@/services/salesman.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

export interface SalesmanCityModalProps {
  isOpen: boolean;
  onClose: () => void;
  salesman: SalesmanDTO | null;
  cities: CityWithStats[];
  onSaved: (updated: SalesmanDTO) => void;
}

export function SalesmanCityModal(props: SalesmanCityModalProps) {
  if (!props.isOpen || !props.salesman) return null;

  return (
    <SalesmanCityModalContent
      key={`reassign-salesman-city-${props.salesman.id}-${props.salesman.cityId ?? "none"}`}
      {...props}
      salesman={props.salesman}
    />
  );
}

function SalesmanCityModalContent({
  isOpen,
  onClose,
  salesman,
  cities,
  onSaved,
}: Omit<SalesmanCityModalProps, "salesman"> & { salesman: SalesmanDTO }) {
  const toast = useToast();
  const [cityId, setCityId] = useState<string>(
    salesman.cityId ? String(salesman.cityId) : ""
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSaving(true);

    try {
      const response = await fetch(`/api/salesmen/${salesman.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cityId: cityId ? Number(cityId) : null,
        }),
      });

      const payload = (await response.json()) as ApiResponse<SalesmanDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to update assigned city."
        );
      }

      toast.success(
        "Assigned City Updated",
        `"${payload.data.name}" is now assigned to ${payload.data.cityName || "Unassigned"}.`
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
      title="Change Assigned City"
      description={`Reassign "${salesman.name}" (${salesman.code}) to a new city territory.`}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="salesman-reassign-city-form"
            variant="primary"
            isLoading={isSaving}
          >
            Update City
          </Button>
        </>
      }
    >
      <form
        id="salesman-reassign-city-form"
        onSubmit={handleSave}
        className="space-y-4"
      >
        {errorMsg && <ErrorAlert message={errorMsg} />}

        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-slate-700">
          <ArrowRightLeft className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
          <p>
            Current city:{" "}
            <strong className="text-slate-900">
              {salesman.cityName || "Unassigned"}
            </strong>
            . Changing city preserves all historical order records.
          </p>
        </div>

        <FormField label="New Assigned City" htmlFor="quick-salesman-city">
          <Select
            id="quick-salesman-city"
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
      </form>
    </Modal>
  );
}
