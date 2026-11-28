"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRightLeft } from "lucide-react";
import type { CityWithStats } from "@/services/city.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { cn, getErrorMessage } from "@/lib/utils";

export interface CityDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  cityToDelete: CityWithStats | null;
  availableCities: CityWithStats[];
  onDeleted: () => void;
}

export function CityDeleteModal({
  isOpen,
  onClose,
  cityToDelete,
  availableCities,
  onDeleted,
}: CityDeleteModalProps) {
  const toast = useToast();
  const [mode, setMode] = useState<"reassign" | "unassign">("reassign");
  const [targetCityId, setTargetCityId] = useState<string>("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!cityToDelete) return null;

  const destinationOptions = availableCities.filter(
    (c) => c.id !== cityToDelete.id
  );
  const effectiveMode = destinationOptions.length === 0 ? "unassign" : mode;

  const handleConfirmDelete = async () => {
    setErrorMessage(null);

    if (effectiveMode === "reassign" && !targetCityId) {
      setErrorMessage("Please select a destination city for reassignment.");
      return;
    }

    setIsDeleting(true);
    try {
      const response = await fetch(`/api/cities/${cityToDelete.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          effectiveMode === "reassign"
            ? { reassignToCityId: Number(targetCityId) }
            : { unassignEntities: true }
        ),
      });

      const payload = (await response.json()) as ApiResponse<{
        deletedId: number;
      }>;

      if (!response.ok || !payload.success) {
        throw new Error(
          payload.error?.message ?? "Failed to reassign and delete city."
        );
      }

      toast.success(
        "City Safely Deleted",
        `Updated linked records and deleted "${cityToDelete.name}" without corrupting historical orders.`
      );
      setTargetCityId("");
      onDeleted();
      onClose();
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Unable to delete city."));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isDeleting ? () => {} : onClose}
      title="Safe City Deletion & Territory Reassignment"
      description={`"${cityToDelete.name}" has ${cityToDelete.customerCount} customer(s) and ${cityToDelete.salesmanCount} salesman/salesmen assigned.`}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={isDeleting}
            onClick={handleConfirmDelete}
          >
            Reassign &amp; Delete City
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-semibold">Territory Records Protected</p>
            <p className="mt-1 text-xs sm:text-sm text-amber-800 leading-relaxed">
              Choose how to handle the{" "}
              <strong>{cityToDelete.customerCount}</strong> customer(s) and{" "}
              <strong>{cityToDelete.salesmanCount}</strong> salesman/salesmen
              assigned to <strong>{cityToDelete.name}</strong>. Historical orders
              will retain their original city snapshot.
            </p>
          </div>
        </div>

        {errorMessage && <ErrorAlert message={errorMessage} />}

        <div className="space-y-2.5">
          {destinationOptions.length > 0 && (
            <button
              type="button"
              onClick={() => setMode("reassign")}
              className={cn(
                "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer",
                effectiveMode === "reassign"
                  ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/15"
                  : "border-slate-200 bg-white hover:border-slate-300"
              )}
            >
              <ArrowRightLeft className="h-5 w-5 shrink-0 text-blue-600 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Reassign customers &amp; salesmen to another city
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Transfer all assigned customers and salesmen to a selected
                  city before deleting.
                </p>
              </div>
            </button>
          )}

          {effectiveMode === "reassign" && destinationOptions.length > 0 && (
            <div className="pl-2 pt-1">
              <FormField
                label="Destination City"
                htmlFor="reassign-city-select"
                required
              >
                <Select
                  id="reassign-city-select"
                  value={targetCityId}
                  onChange={(e) => setTargetCityId(e.target.value)}
                  placeholder="Select destination city..."
                  options={destinationOptions.map((c) => ({
                    value: String(c.id),
                    label: `${c.name} (${c.customerCount} customers, ${c.salesmanCount} salesmen)`,
                  }))}
                />
              </FormField>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMode("unassign")}
            className={cn(
              "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer",
              effectiveMode === "unassign"
                ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/15"
                : "border-slate-200 bg-white hover:border-slate-300"
            )}
          >
            <div className="h-5 w-5 shrink-0 rounded-full border-2 border-slate-400 mt-0.5 flex items-center justify-center">
              {effectiveMode === "unassign" && (
                <div className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Leave customers &amp; salesmen unassigned
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Keep all customer and salesman profiles active without a city
                assignment, then delete &ldquo;{cityToDelete.name}&rdquo;.
              </p>
            </div>
          </button>
        </div>
      </div>
    </Modal>
  );
}
