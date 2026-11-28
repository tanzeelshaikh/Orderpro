"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRightLeft } from "lucide-react";
import type { CategoryWithStats } from "@/services/category.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { cn, getErrorMessage } from "@/lib/utils";

export interface CategoryDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  categoryToDelete: CategoryWithStats | null;
  availableCategories: CategoryWithStats[];
  onDeleted: () => void;
}

export function CategoryDeleteModal({
  isOpen,
  onClose,
  categoryToDelete,
  availableCategories,
  onDeleted,
}: CategoryDeleteModalProps) {
  const toast = useToast();
  const [mode, setMode] = useState<"reassign" | "unassign">("reassign");
  const [targetCategoryId, setTargetCategoryId] = useState<string>("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!categoryToDelete) return null;

  const destinationOptions = availableCategories.filter(
    (c) => c.id !== categoryToDelete.id
  );
  const effectiveMode =
    destinationOptions.length === 0 ? "unassign" : mode;

  const handleConfirmDelete = async () => {
    setErrorMessage(null);

    if (effectiveMode === "reassign" && !targetCategoryId) {
      setErrorMessage("Please select a destination category for reassignment.");
      return;
    }

    setIsDeleting(true);
    try {
      const response = await fetch(`/api/categories/${categoryToDelete.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          effectiveMode === "reassign"
            ? { reassignToCategoryId: Number(targetCategoryId) }
            : { unassignProducts: true }
        ),
      });

      const payload = (await response.json()) as ApiResponse<{
        deletedId: number;
        reassignedProducts: number;
      }>;

      if (!response.ok || !payload.success) {
        throw new Error(
          payload.error?.message ?? "Failed to reassign and delete category."
        );
      }

      toast.success(
        "Category Safely Deleted",
        `Moved ${categoryToDelete.productCount} product(s) and deleted "${categoryToDelete.name}".`
      );
      setTargetCategoryId("");
      onDeleted();
      onClose();
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Unable to delete category."));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isDeleting ? () => {} : onClose}
      title="Safe Category Deletion & Product Reassignment"
      description={`"${categoryToDelete.name}" currently contains ${categoryToDelete.productCount} product(s).`}
      size="md"
      footer={
        <>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={isDeleting}
            onClick={handleConfirmDelete}
          >
            Reassign &amp; Delete Category
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-semibold">Accidental Deletion Prevented</p>
            <p className="mt-1 text-xs sm:text-sm text-amber-800 leading-relaxed">
              To preserve catalog integrity, choose how to handle the{" "}
              <strong>{categoryToDelete.productCount}</strong> product(s) currently
              assigned to <strong>{categoryToDelete.name}</strong> before removing it.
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
                  Move products to another category
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Transfer all {categoryToDelete.productCount} product(s) to a
                  selected category before deleting.
                </p>
              </div>
            </button>
          )}

          {effectiveMode === "reassign" && destinationOptions.length > 0 && (
            <div className="pl-2 pt-1">
              <FormField
                label="Destination Category"
                htmlFor="reassign-target-select"
                required
              >
                <Select
                  id="reassign-target-select"
                  value={targetCategoryId}
                  onChange={(e) => setTargetCategoryId(e.target.value)}
                  placeholder="Select destination category..."
                  options={destinationOptions.map((cat) => ({
                    value: String(cat.id),
                    label: `${cat.icon ? `${cat.icon} ` : ""}${cat.name} (${cat.productCount} items)`,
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
                Move products to Uncategorized
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Keep all {categoryToDelete.productCount} product(s) in your catalog
                without an assigned category, then delete &ldquo;{categoryToDelete.name}&rdquo;.
              </p>
            </div>
          </button>
        </div>
      </div>
    </Modal>
  );
}
