"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  UploadCloud,
} from "lucide-react";
import type { BulkImportResult } from "@/services/product.service";
import type { ApiResponse } from "@/lib/errors";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { cn, getErrorMessage } from "@/lib/utils";

export interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function BulkImportModal({
  isOpen,
  onClose,
  onImported,
}: BulkImportModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<"skip" | "update">(
    "skip"
  );
  const [isImporting, setIsImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(
    null
  );

  const handleClose = () => {
    if (isImporting) return;
    setSelectedFile(null);
    setErrorMessage(null);
    setImportResult(null);
    onClose();
  };

  const handleRunImport = async () => {
    if (!selectedFile) {
      setErrorMessage("Please select a CSV or Excel (.xlsx / .xls) file first.");
      return;
    }

    setErrorMessage(null);
    setIsImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("duplicateStrategy", duplicateStrategy);

      const response = await fetch("/api/products/import", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as ApiResponse<BulkImportResult>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to import product file."
        );
      }

      setImportResult(payload.data);
      toast.success(
        "Bulk Import Completed",
        `Imported ${payload.data.importedCount} new, updated ${payload.data.updatedCount}, skipped ${payload.data.skippedCount}.`
      );
      onImported();
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Unable to process import file."));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Bulk Product Import (CSV / Excel)"
      description="Upload a .csv, .xlsx, or .xls spreadsheet to add or update products in bulk."
      size="lg"
      footer={
        <>
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={isImporting}
          >
            {importResult ? "Done" : "Cancel"}
          </Button>
          {!importResult && (
            <Button
              variant="primary"
              isLoading={isImporting}
              disabled={!selectedFile}
              onClick={handleRunImport}
            >
              Start Bulk Import
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {errorMessage && <ErrorAlert message={errorMessage} />}

        {/* Step 1: Download Sample Templates */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Need a ready-to-fill spreadsheet template?
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Includes all supported columns: Name, SKU, Barcode, Category, Unit,
              Prices, and Stock.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/api/products/export?format=csv&template=true"
              download
              className="inline-flex"
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                CSV Template
              </Button>
            </a>
            <a
              href="/api/products/export?format=xlsx&template=true"
              download
              className="inline-flex"
            >
              <Button
                type="button"
                size="sm"
                variant="secondary"
                leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              >
                Excel (.xlsx) Template
              </Button>
            </a>
          </div>
        </div>

        {/* Step 2: File Upload & Duplicate Strategy */}
        {!importResult ? (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSelectedFile(file);
                setErrorMessage(null);
              }}
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0] ?? null;
                if (file) {
                  setSelectedFile(file);
                  setErrorMessage(null);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all cursor-pointer",
                selectedFile
                  ? "border-blue-500 bg-blue-50/40"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
              )}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-100">
                <UploadCloud className="h-6 w-6" />
              </div>
              {selectedFile ? (
                <>
                  <p className="mt-3 text-sm font-bold text-slate-900">
                    {selectedFile.name}
                  </p>
                  <p className="mt-0.5 text-xs text-blue-600 font-medium">
                    {(selectedFile.size / 1024).toFixed(1)} KB • Click to choose
                    a different file
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    Click to select or drag &amp; drop CSV / Excel file
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Supports .csv, .xlsx, and .xls up to 2,000 rows per batch
                  </p>
                </>
              )}
            </div>

            <FormField
              label="Duplicate Product Handling"
              htmlFor="import-dup-strategy"
              hint="Choose how rows matching an existing Product Code / SKU are processed."
            >
              <Select
                id="import-dup-strategy"
                value={duplicateStrategy}
                onChange={(e) =>
                  setDuplicateStrategy(
                    e.target.value === "update" ? "update" : "skip"
                  )
                }
                options={[
                  {
                    value: "skip",
                    label: "Skip existing SKUs (Prevent overwriting existing products)",
                  },
                  {
                    value: "update",
                    label: "Update existing products in-place by matching SKU",
                  },
                ]}
              />
            </FormField>
          </div>
        ) : (
          /* Import Result Summary */
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-900">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold">Spreadsheet Processed</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Missing categories in your file were matched or created
                  automatically.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <p className="text-xs text-slate-500">Imported</p>
                <p className="mt-1 text-xl font-bold text-emerald-600">
                  {importResult.importedCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <p className="text-xs text-slate-500">Updated</p>
                <p className="mt-1 text-xl font-bold text-blue-600">
                  {importResult.updatedCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <p className="text-xs text-slate-500">New Categories</p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {importResult.categoriesCreatedCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <p className="text-xs text-slate-500">Skipped</p>
                <p className="mt-1 text-xl font-bold text-amber-600">
                  {importResult.skippedCount}
                </p>
              </div>
            </div>

            {importResult.rowErrors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Skipped / Duplicate Rows ({importResult.rowErrors.length})
                  </p>
                  <Badge variant="warning">Review</Badge>
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs">
                  {importResult.rowErrors.map((errItem, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-white"
                    >
                      <span className="font-semibold text-slate-800">
                        Row #{errItem.rowNumber} • {errItem.sku} ({errItem.name})
                      </span>
                      <span className="text-amber-700">{errItem.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
