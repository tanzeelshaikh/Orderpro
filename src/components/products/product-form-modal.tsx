"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Barcode, Plus, Wand2 } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CategoryWithStats } from "@/services/category.service";
import type {
  DuplicateCheckResult,
  ProductDTO,
} from "@/services/product.service";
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
  ImageUploader,
} from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { formatCurrency, getErrorMessage } from "@/lib/utils";

const CUSTOM_UNIT_SENTINEL = "__CUSTOM_UNIT__";

export interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingProduct: ProductDTO | null;
  categories: CategoryWithStats[];
  unitOptions?: string[];
  defaultUnit?: string;
  defaultMinimumStock?: number;
  onCategoryCreated?: (created: CategoryWithStats) => void;
  onSaved: (saved: ProductDTO) => void;
}

export function ProductFormModal(props: ProductFormModalProps) {
  if (!props.isOpen) return null;

  return (
    <ProductFormModalContent
      key={
        props.editingProduct
          ? `edit-product-${props.editingProduct.id}-${props.editingProduct.updatedAt}`
          : "new-product"
      }
      {...props}
    />
  );
}

function ProductFormModalContent({
  isOpen,
  onClose,
  editingProduct,
  categories,
  unitOptions,
  defaultUnit,
  defaultMinimumStock,
  onCategoryCreated,
  onSaved,
}: ProductFormModalProps) {
  const toast = useToast();
  const isEditing = Boolean(editingProduct);
  const standardUnits: readonly string[] =
    unitOptions && unitOptions.length > 0
      ? unitOptions
      : APP_CONFIG.products.standardUnits;
  const resolvedDefaultUnit =
    defaultUnit && standardUnits.includes(defaultUnit)
      ? defaultUnit
      : standardUnits[0] ?? APP_CONFIG.products.defaultUnit;

  const initialIsStandardUnit = editingProduct
    ? standardUnits.includes(editingProduct.unit)
    : true;

  const [name, setName] = useState(editingProduct?.name ?? "");
  const [sku, setSku] = useState(editingProduct?.sku ?? "");
  const [barcode, setBarcode] = useState(editingProduct?.barcode ?? "");
  const [categoryId, setCategoryId] = useState<string>(
    editingProduct?.categoryId ? String(editingProduct.categoryId) : ""
  );
  const [unitSelection, setUnitSelection] = useState<string>(
    editingProduct
      ? initialIsStandardUnit
        ? editingProduct.unit
        : CUSTOM_UNIT_SENTINEL
      : resolvedDefaultUnit
  );
  const [customUnit, setCustomUnit] = useState<string>(
    editingProduct && !initialIsStandardUnit ? editingProduct.unit : ""
  );
  const [purchasePrice, setPurchasePrice] = useState<string>(
    editingProduct ? editingProduct.purchasePrice.toFixed(2) : "0.00"
  );
  const [wholesalePrice, setWholesalePrice] = useState<string>(
    editingProduct ? editingProduct.wholesalePrice.toFixed(2) : "0.00"
  );
  const [retailPrice, setRetailPrice] = useState<string>(
    editingProduct ? editingProduct.retailPrice.toFixed(2) : "0.00"
  );
  const [currentStock, setCurrentStock] = useState<string>(
    editingProduct ? String(editingProduct.currentStock) : "0"
  );
  const [minimumStock, setMinimumStock] = useState<string>(
    editingProduct
      ? String(editingProduct.minimumStock)
      : String(
          defaultMinimumStock ?? APP_CONFIG.inventory.defaultLowStockThreshold
        )
  );
  const [description, setDescription] = useState(
    editingProduct?.description ?? ""
  );
  const [imageUrl, setImageUrl] = useState(editingProduct?.imageUrl ?? "");
  const [isActive, setIsActive] = useState(editingProduct?.isActive ?? true);

  // Quick inline category creator
  const [showInlineCat, setShowInlineCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState("");
  const [isCreatingCat, setIsCreatingCat] = useState(false);

  // Duplicate detection state
  const [duplicateState, setDuplicateState] =
    useState<DuplicateCheckResult | null>(null);

  // Submission & validation
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const hasQueryFields = Boolean(
    name.trim() || sku.trim() || barcode.trim()
  );

  // Real-time debounced duplicate product check
  useEffect(() => {
    const cleanName = name.trim();
    const cleanSku = sku.trim();
    const cleanBarcode = barcode.trim();

    if (!cleanName && !cleanSku && !cleanBarcode) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const url = new URL(
          "/api/products/check-duplicate",
          window.location.origin
        );
        if (cleanName) url.searchParams.set("name", cleanName);
        if (cleanSku) url.searchParams.set("sku", cleanSku);
        if (cleanBarcode) url.searchParams.set("barcode", cleanBarcode);
        if (editingProduct?.id) {
          url.searchParams.set("excludeId", String(editingProduct.id));
        }

        const res = await fetch(url.toString(), { signal: controller.signal });
        const payload = (await res.json()) as ApiResponse<DuplicateCheckResult>;
        if (res.ok && payload.success && payload.data) {
          setDuplicateState(payload.data);
        }
      } catch {
        // Ignore aborted duplicate check requests
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [name, sku, barcode, editingProduct?.id]);

  const activeDuplicateState = hasQueryFields ? duplicateState : null;

  const pricingPreview = useMemo(() => {
    const cost = Number.parseFloat(purchasePrice) || 0;
    const wholesale = Number.parseFloat(wholesalePrice) || 0;
    const retail = Number.parseFloat(retailPrice) || 0;
    const retailProfit = retail - cost;
    const wholesaleProfit = wholesale - cost;
    return { cost, wholesale, retail, retailProfit, wholesaleProfit };
  }, [purchasePrice, wholesalePrice, retailPrice]);

  const handleGenerateSku = () => {
    const prefix = name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 4);
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    setSku(`${prefix || "PRD"}-${randomNum}`);
  };

  const handleQuickCreateCategory = async () => {
    if (!inlineCatName.trim()) return;
    setIsCreatingCat(true);
    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: inlineCatName.trim(), icon: "📦" }),
      });
      const payload = (await response.json()) as ApiResponse<CategoryWithStats>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to create category.");
      }
      onCategoryCreated?.(payload.data);
      setCategoryId(String(payload.data.id));
      setInlineCatName("");
      setShowInlineCat(false);
      toast.success("Category Added", `Selected "${payload.data.name}".`);
    } catch (err) {
      toast.error(
        "Category Error",
        getErrorMessage(err, "Unable to create category.")
      );
    } finally {
      setIsCreatingCat(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const resolvedUnit =
      unitSelection === CUSTOM_UNIT_SENTINEL
        ? customUnit.trim()
        : unitSelection;

    const clientErrors: Record<string, string> = {};
    if (!name.trim()) clientErrors.name = "Product name is required.";
    if (!sku.trim()) clientErrors.sku = "Product Code / SKU is required.";
    if (!resolvedUnit) {
      clientErrors.unit = "Please specify a custom unit name.";
    }
    if (activeDuplicateState?.skuConflict) {
      clientErrors.sku = `Duplicate SKU: already used by "${activeDuplicateState.skuConflict.name}".`;
    }
    if (activeDuplicateState?.barcodeConflict) {
      clientErrors.barcode = `Duplicate Barcode: already used by "${activeDuplicateState.barcodeConflict.name}".`;
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = editingProduct
        ? `/api/products/${editingProduct.id}`
        : "/api/products";
      const method = editingProduct ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          sku: sku.trim(),
          barcode: barcode.trim() || null,
          categoryId: categoryId ? Number(categoryId) : null,
          unit: resolvedUnit,
          purchasePrice: Number.parseFloat(purchasePrice || "0"),
          wholesalePrice: Number.parseFloat(wholesalePrice || "0"),
          retailPrice: Number.parseFloat(retailPrice || "0"),
          currentStock: Number.parseInt(currentStock || "0", 10),
          minimumStock: Number.parseInt(minimumStock || "0", 10),
          description: description.trim() || null,
          imageUrl: imageUrl.trim() || null,
          isActive,
        }),
      });

      const payload = (await response.json()) as ApiResponse<ProductDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        if (payload.error?.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(payload.error.details)) {
            mapped[k] = Array.isArray(v) ? v[0] : v;
          }
          setFieldErrors(mapped);
        }
        throw new Error(payload.error?.message ?? "Failed to save product.");
      }

      toast.success(
        isEditing ? "Product Updated" : "Product Added",
        `"${payload.data.name}" (${payload.data.sku}) saved successfully.`
      );
      onSaved(payload.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, "Unable to save product."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const skuError =
    fieldErrors.sku ||
    (activeDuplicateState?.skuConflict
      ? `Already assigned to "${activeDuplicateState.skuConflict.name}"`
      : undefined);

  const barcodeError =
    fieldErrors.barcode ||
    (activeDuplicateState?.barcodeConflict
      ? `Already assigned to "${activeDuplicateState.barcodeConflict.name}" (${activeDuplicateState.barcodeConflict.sku})`
      : undefined);

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? "Edit Product" : "Add New Product"}
      description={
        isEditing
          ? `Editing Product ID #${editingProduct?.id} — changes update this record in place.`
          : "Register a new product with SKU, barcode, multi-tier pricing, and stock thresholds."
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
            form="product-form"
            variant="primary"
            isLoading={isSubmitting}
            disabled={Boolean(activeDuplicateState?.hasBlockingConflict)}
          >
            {isEditing ? "Save Product Changes" : "Add Product"}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={handleSubmit} className="space-y-6">
        {formError && <ErrorAlert message={formError} />}

        {/* Duplicate Name Warning Banner (Advisory) */}
        {activeDuplicateState?.nameMatch &&
          !activeDuplicateState.hasBlockingConflict && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs sm:text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <span className="font-semibold">Duplicate Name Detected: </span>A
                product named &ldquo;{activeDuplicateState.nameMatch.name}&rdquo; (SKU:{" "}
                {activeDuplicateState.nameMatch.sku}) already exists. Verify you are
                not creating an unintended duplicate item.
              </div>
            </div>
          )}

        {/* Section 1: Core Identity & Classification */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Product Identity &amp; Category
            </h3>
            {isEditing && editingProduct && (
              <Badge variant="outline">ID #{editingProduct.id}</Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Product Name"
              htmlFor="prod-name"
              required
              error={fieldErrors.name}
              className="sm:col-span-2"
            >
              <Input
                id="prod-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                hasError={Boolean(fieldErrors.name)}
                placeholder="e.g., Organic Extra Virgin Olive Oil 1L"
                autoFocus
              />
            </FormField>

            <FormField
              label="Product Code / SKU"
              htmlFor="prod-sku"
              required
              error={skuError}
            >
              <div className="flex gap-2">
                <Input
                  id="prod-sku"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  hasError={Boolean(skuError)}
                  placeholder="e.g., OIL-EVO-001"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Auto-generate SKU code"
                  aria-label="Auto-generate SKU code"
                  onClick={handleGenerateSku}
                >
                  <Wand2 className="h-4 w-4 text-blue-600" />
                </Button>
              </div>
            </FormField>

            <FormField
              label="Barcode (EAN / UPC)"
              htmlFor="prod-barcode"
              error={barcodeError}
            >
              <Input
                id="prod-barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                hasError={Boolean(barcodeError)}
                leftIcon={<Barcode className="h-4 w-4" />}
                placeholder="Scan or type barcode..."
              />
            </FormField>

            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="prod-category"
                  className="block text-xs sm:text-sm font-semibold text-slate-700"
                >
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => setShowInlineCat((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {showInlineCat ? "Cancel new category" : "Quick Add Category"}
                  </span>
                </button>
              </div>

              {showInlineCat ? (
                <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/40 p-2.5">
                  <Input
                    value={inlineCatName}
                    onChange={(e) => setInlineCatName(e.target.value)}
                    placeholder="New category name (e.g., Dairy & Chilled)"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    isLoading={isCreatingCat}
                    onClick={handleQuickCreateCategory}
                  >
                    Create
                  </Button>
                </div>
              ) : (
                <Select
                  id="prod-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  options={[
                    { value: "", label: "Uncategorized" },
                    ...categories.map((cat) => ({
                      value: String(cat.id),
                      label: `${cat.icon ? `${cat.icon} ` : ""}${cat.name}`,
                    })),
                  ]}
                />
              )}
            </div>
          </div>
        </div>

        {/* Section 2: Pricing Tiers */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Pricing Tiers
            </h3>
            <span className="text-xs font-medium text-slate-500">
              Retail Margin:{" "}
              <strong
                className={
                  pricingPreview.retailProfit >= 0
                    ? "text-emerald-600"
                    : "text-red-600"
                }
              >
                {formatCurrency(pricingPreview.retailProfit)}
              </strong>{" "}
              • Wholesale Margin:{" "}
              <strong
                className={
                  pricingPreview.wholesaleProfit >= 0
                    ? "text-blue-600"
                    : "text-red-600"
                }
              >
                {formatCurrency(pricingPreview.wholesaleProfit)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField
              label="Purchase Price"
              htmlFor="prod-purchase-price"
              required
              error={fieldErrors.purchasePrice}
            >
              <Input
                id="prod-purchase-price"
                type="number"
                step="0.01"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                hasError={Boolean(fieldErrors.purchasePrice)}
              />
            </FormField>

            <FormField
              label="Wholesale Price"
              htmlFor="prod-wholesale-price"
              required
              error={fieldErrors.wholesalePrice}
            >
              <Input
                id="prod-wholesale-price"
                type="number"
                step="0.01"
                min="0"
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                hasError={Boolean(fieldErrors.wholesalePrice)}
              />
            </FormField>

            <FormField
              label="Retail Price"
              htmlFor="prod-retail-price"
              required
              error={fieldErrors.retailPrice}
            >
              <Input
                id="prod-retail-price"
                type="number"
                step="0.01"
                min="0"
                value={retailPrice}
                onChange={(e) => setRetailPrice(e.target.value)}
                hasError={Boolean(fieldErrors.retailPrice)}
              />
            </FormField>
          </div>
        </div>

        {/* Section 3: Stock & Units */}
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              3. Stock &amp; Unit of Measure
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField
              label="Unit"
              htmlFor="prod-unit"
              required
              error={fieldErrors.unit}
            >
              <Select
                id="prod-unit"
                value={unitSelection}
                onChange={(e) => setUnitSelection(e.target.value)}
                options={[
                  ...standardUnits.map((u) => ({ value: u, label: u })),
                  {
                    value: CUSTOM_UNIT_SENTINEL,
                    label: "Other (Customizable Unit)...",
                  },
                ]}
              />
            </FormField>

            <FormField
              label="Current Stock"
              htmlFor="prod-current-stock"
              required
              error={fieldErrors.currentStock}
            >
              <Input
                id="prod-current-stock"
                type="number"
                step="1"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                hasError={Boolean(fieldErrors.currentStock)}
              />
            </FormField>

            <FormField
              label="Minimum Stock"
              htmlFor="prod-min-stock"
              required
              hint="Triggers low-stock alerts"
              error={fieldErrors.minimumStock}
            >
              <Input
                id="prod-min-stock"
                type="number"
                step="1"
                min="0"
                value={minimumStock}
                onChange={(e) => setMinimumStock(e.target.value)}
                hasError={Boolean(fieldErrors.minimumStock)}
              />
            </FormField>

            {unitSelection === CUSTOM_UNIT_SENTINEL && (
              <FormField
                label="Custom Unit Name"
                htmlFor="prod-custom-unit"
                required
                error={fieldErrors.unit}
                className="sm:col-span-3"
                hint="Enter any custom unit such as Kg, Liter, Meter, Pallet, Bundle, or Tray."
              >
                <Input
                  id="prod-custom-unit"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  hasError={Boolean(fieldErrors.unit)}
                  placeholder="e.g., Kg, Liter, Pallet, Bundle"
                />
              </FormField>
            )}
          </div>
        </div>

        {/* Section 4: Media, Description & Status */}
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              4. Product Image, Description &amp; Status
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Product Image">
              <ImageUploader
                value={imageUrl}
                onChange={setImageUrl}
                label="Upload Product Image"
              />
            </FormField>

            <FormField
              label="Product Description"
              htmlFor="prod-description"
            >
              <Textarea
                id="prod-description"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Specifications, pack size, brand details, or storage notes..."
              />
            </FormField>
          </div>

          <Switch
            id="prod-active"
            checked={isActive}
            onChange={setIsActive}
            label="Active Product Status"
            description="Active products are visible for sales order creation and low-stock monitoring."
          />
        </div>
      </form>
    </Modal>
  );
}
