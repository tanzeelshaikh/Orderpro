"use client";

import React, { useState } from "react";
import { APP_CONFIG } from "@/config/app.config";
import type { CategoryWithStats } from "@/services/category.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import {
  FormField,
  Input,
  Textarea,
  Switch,
  ImageUploader,
} from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { cn, getErrorMessage } from "@/lib/utils";

export interface CategoryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCategory: CategoryWithStats | null;
  onSaved: (saved: CategoryWithStats) => void;
}

export function CategoryFormModal(props: CategoryFormModalProps) {
  if (!props.isOpen) return null;

  return (
    <CategoryFormModalContent
      key={props.editingCategory ? `edit-cat-${props.editingCategory.id}` : "new-cat"}
      {...props}
    />
  );
}

function CategoryFormModalContent({
  isOpen,
  onClose,
  editingCategory,
  onSaved,
}: CategoryFormModalProps) {
  const toast = useToast();
  const isEditing = Boolean(editingCategory);

  const [name, setName] = useState(editingCategory?.name ?? "");
  const [description, setDescription] = useState(
    editingCategory?.description ?? ""
  );
  const [icon, setIcon] = useState(
    editingCategory ? editingCategory.icon ?? "" : "📦"
  );
  const [imageUrl, setImageUrl] = useState(editingCategory?.imageUrl ?? "");
  const [isActive, setIsActive] = useState(editingCategory?.isActive ?? true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (!name.trim()) {
      setFieldErrors({ name: "Category name is required." });
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = editingCategory
        ? `/api/categories/${editingCategory.id}`
        : "/api/categories";
      const method = editingCategory ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          icon: icon.trim() || null,
          imageUrl: imageUrl.trim() || null,
          isActive,
        }),
      });

      const payload = (await response.json()) as ApiResponse<CategoryWithStats>;
      if (!response.ok || !payload.success || !payload.data) {
        if (payload.error?.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(payload.error.details)) {
            mapped[k] = Array.isArray(v) ? v[0] : v;
          }
          setFieldErrors(mapped);
        }
        throw new Error(payload.error?.message ?? "Failed to save category.");
      }

      toast.success(
        isEditing ? "Category Updated" : "Category Created",
        `"${payload.data.name}" has been saved.`
      );
      onSaved(payload.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, "Unable to save category."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? "Edit Category" : "Add New Category"}
      description={
        isEditing
          ? `Update details for "${editingCategory?.name}".`
          : "Create a product category to organize your catalog and filter inventory."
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
            form="category-form"
            variant="primary"
            isLoading={isSubmitting}
          >
            {isEditing ? "Save Changes" : "Create Category"}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && <ErrorAlert message={formError} />}

        <FormField
          label="Category Name"
          htmlFor="category-name"
          required
          error={fieldErrors.name}
        >
          <Input
            id="category-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            hasError={Boolean(fieldErrors.name)}
            placeholder="e.g., Beverages, Electronics, Personal Care"
            autoFocus
          />
        </FormField>

        <FormField
          label="Description"
          htmlFor="category-description"
          hint="Optional summary describing items grouped under this category."
        >
          <Textarea
            id="category-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what products belong in this category..."
          />
        </FormField>

        <FormField
          label="Category Icon (Optional)"
          htmlFor="category-icon"
          hint="Select a quick visual icon or enter a custom symbol/emoji."
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {APP_CONFIG.categories.presetIcons.map((preset) => {
                const selected = icon === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setIcon(selected ? "" : preset)}
                    className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition-all cursor-pointer",
                      selected
                        ? "border-blue-600 bg-blue-50 ring-2 ring-blue-500/20"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    )}
                    aria-label={`Select icon ${preset}`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <Input
              id="category-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="Optional icon or emoji (e.g., 📦)"
            />
          </div>
        </FormField>

        <FormField label="Category Image (Optional)">
          <ImageUploader
            value={imageUrl}
            onChange={setImageUrl}
            label="Upload Category Image"
          />
        </FormField>

        <Switch
          id="category-active"
          checked={isActive}
          onChange={setIsActive}
          label="Active Category"
          description="Active categories are prioritized in product creation and catalog filters."
        />
      </form>
    </Modal>
  );
}
