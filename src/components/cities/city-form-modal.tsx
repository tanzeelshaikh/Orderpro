"use client";

import React, { useState } from "react";
import type { CityWithStats } from "@/services/city.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Input, Textarea, Switch } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

export interface CityFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCity: CityWithStats | null;
  onSaved: (saved: CityWithStats) => void;
}

export function CityFormModal(props: CityFormModalProps) {
  if (!props.isOpen) return null;

  return (
    <CityFormModalContent
      key={
        props.editingCity
          ? `edit-city-${props.editingCity.id}-${props.editingCity.updatedAt}`
          : "new-city"
      }
      {...props}
    />
  );
}

function CityFormModalContent({
  isOpen,
  onClose,
  editingCity,
  onSaved,
}: CityFormModalProps) {
  const toast = useToast();
  const isEditing = Boolean(editingCity);

  const [name, setName] = useState(editingCity?.name ?? "");
  const [description, setDescription] = useState(
    editingCity?.description ?? ""
  );
  const [isActive, setIsActive] = useState(editingCity?.isActive ?? true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (!name.trim()) {
      setFieldErrors({ name: "City name is required." });
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = editingCity
        ? `/api/cities/${editingCity.id}`
        : "/api/cities";
      const method = editingCity ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          isActive,
        }),
      });

      const payload = (await response.json()) as ApiResponse<CityWithStats>;
      if (!response.ok || !payload.success || !payload.data) {
        if (payload.error?.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(payload.error.details)) {
            mapped[k] = Array.isArray(v) ? v[0] : v;
          }
          setFieldErrors(mapped);
        }
        throw new Error(payload.error?.message ?? "Failed to save city.");
      }

      toast.success(
        isEditing ? "City Updated" : "City Created",
        `"${payload.data.name}" saved successfully.`
      );
      onSaved(payload.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, "Unable to save city."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? "Edit City" : "Add New City"}
      description={
        isEditing
          ? `Update territory details for "${editingCity?.name}".`
          : "Add a city territory to organize customers, salesmen, and regional orders."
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
            Cancel
          </Button>
          <Button
            type="submit"
            form="city-form"
            variant="primary"
            isLoading={isSubmitting}
          >
            {isEditing ? "Save Changes" : "Add City"}
          </Button>
        </>
      }
    >
      <form id="city-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && <ErrorAlert message={formError} />}

        <FormField
          label="City Name"
          htmlFor="city-name"
          required
          error={fieldErrors.name}
        >
          <Input
            id="city-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            hasError={Boolean(fieldErrors.name)}
            placeholder="e.g., New York, Chicago, Austin"
            autoFocus
          />
        </FormField>

        <FormField
          label="City Description (Optional)"
          htmlFor="city-description"
          hint="Optional notes on delivery schedule, regional zone, or territory coverage."
        >
          <Textarea
            id="city-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g., Central metro distribution territory (Tue/Thu dispatch)..."
          />
        </FormField>

        <Switch
          id="city-active"
          checked={isActive}
          onChange={setIsActive}
          label="Active City Status"
          description="Active cities are available for customer and salesman territory assignments."
        />
      </form>
    </Modal>
  );
}
