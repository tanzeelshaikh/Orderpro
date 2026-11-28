"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  Percent,
  Plus,
  Receipt,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  UploadCloud,
  Warehouse,
} from "lucide-react";
import type { OrderStatus } from "@/db/schema";
import type { OrderProSettings } from "@/services/settings.service";
import type { BackupRestoreResult } from "@/services/backup.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import {
  FormField,
  ImageUploader,
  Input,
  Select,
  Switch,
  Textarea,
} from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import { cn, formatDateTime, getErrorMessage } from "@/lib/utils";

type SettingsTabId =
  | "company"
  | "invoice_tax"
  | "discount_order"
  | "stock_units"
  | "backup";

export interface SettingsViewProps {
  initialSettings: OrderProSettings;
}

const CURRENCY_PRESETS = [
  { code: "USD", symbol: "$", label: "USD ($) — US Dollar" },
  { code: "EUR", symbol: "€", label: "EUR (€) — Euro" },
  { code: "GBP", symbol: "£", label: "GBP (£) — British Pound" },
  { code: "AED", symbol: "AED ", label: "AED — UAE Dirham" },
  { code: "SAR", symbol: "SAR ", label: "SAR — Saudi Riyal" },
  { code: "PKR", symbol: "Rs ", label: "PKR (Rs) — Pakistani Rupee" },
  { code: "INR", symbol: "₹", label: "INR (₹) — Indian Rupee" },
];

export function SettingsView({ initialSettings }: SettingsViewProps) {
  const toast = useToast();
  const { confirm } = useConfirm();
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<SettingsTabId>("company");
  const [settings, setSettings] = useState<OrderProSettings>(initialSettings);

  // Company & Currency state
  const [companyName, setCompanyName] = useState(
    initialSettings.company.companyName
  );
  const [logoUrl, setLogoUrl] = useState(
    initialSettings.company.logoUrl ?? ""
  );
  const [address, setAddress] = useState(initialSettings.company.address);
  const [phone, setPhone] = useState(initialSettings.company.phone);
  const [email, setEmail] = useState(initialSettings.company.email);
  const [currencyCode, setCurrencyCode] = useState(
    initialSettings.currency.currencyCode
  );
  const [currencySymbol, setCurrencySymbol] = useState(
    initialSettings.currency.currencySymbol
  );
  const [locale, setLocale] = useState(initialSettings.currency.locale);

  // Invoice & Tax state
  const [invoiceTitle, setInvoiceTitle] = useState(
    initialSettings.invoice.invoiceTitle
  );
  const [invoicePrefix, setInvoicePrefix] = useState(
    initialSettings.invoice.invoicePrefix
  );
  const [showLogoOnInvoice, setShowLogoOnInvoice] = useState(
    initialSettings.invoice.showLogoOnInvoice
  );
  const [showCustomerBalanceOnInvoice, setShowCustomerBalanceOnInvoice] =
    useState(initialSettings.invoice.showCustomerBalanceOnInvoice);
  const [invoiceFooterNote, setInvoiceFooterNote] = useState(
    initialSettings.invoice.invoiceFooterNote
  );
  const [termsAndConditions, setTermsAndConditions] = useState(
    initialSettings.invoice.termsAndConditions
  );
  const [enableTax, setEnableTax] = useState(initialSettings.tax.enableTax);
  const [taxLabel, setTaxLabel] = useState(initialSettings.tax.taxLabel);
  const [defaultTaxPercent, setDefaultTaxPercent] = useState(
    String(initialSettings.tax.defaultTaxPercent)
  );
  const [taxInclusivePricing, setTaxInclusivePricing] = useState(
    initialSettings.tax.taxInclusivePricing
  );

  // Discount & Order Settings state
  const [allowItemDiscount, setAllowItemDiscount] = useState(
    initialSettings.discount.allowItemDiscount
  );
  const [maxItemDiscountPercent, setMaxItemDiscountPercent] = useState(
    String(initialSettings.discount.maxItemDiscountPercent)
  );
  const [allowOrderDiscount, setAllowOrderDiscount] = useState(
    initialSettings.discount.allowOrderDiscount
  );
  const [maxOrderDiscountPercent, setMaxOrderDiscountPercent] = useState(
    String(initialSettings.discount.maxOrderDiscountPercent)
  );
  const [maxOrderDiscountAmount, setMaxOrderDiscountAmount] = useState(
    String(initialSettings.discount.maxOrderDiscountAmount)
  );
  const [orderNumberPrefix, setOrderNumberPrefix] = useState(
    initialSettings.order.orderNumberPrefix
  );
  const [defaultOrderStatus, setDefaultOrderStatus] = useState<OrderStatus>(
    initialSettings.order.defaultOrderStatus
  );
  const [allowCitySelection, setAllowCitySelection] = useState(
    initialSettings.order.allowCitySelection
  );
  const [allowCustomPrice, setAllowCustomPrice] = useState(
    initialSettings.order.allowCustomPrice
  );
  const [allowSalesmanStatusModify, setAllowSalesmanStatusModify] = useState(
    initialSettings.order.allowSalesmanStatusModify
  );

  // Stock & Units Settings state
  const [defaultLowStockThreshold, setDefaultLowStockThreshold] = useState(
    String(initialSettings.stock.defaultLowStockThreshold)
  );
  const [criticalStockThreshold, setCriticalStockThreshold] = useState(
    String(initialSettings.stock.criticalStockThreshold)
  );
  const [enforceStockLimit, setEnforceStockLimit] = useState(
    initialSettings.stock.enforceStockLimit
  );
  const [autoDeductStockOnOrder, setAutoDeductStockOnOrder] = useState(
    initialSettings.stock.autoDeductStockOnOrder
  );
  const [customUnits, setCustomUnits] = useState<string[]>(
    initialSettings.units.customUnits
  );
  const [defaultUnit, setDefaultUnit] = useState(
    initialSettings.units.defaultUnit
  );
  const [newUnitName, setNewUnitName] = useState("");

  // Save & Backup/Restore status
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selectedBackupFile, setSelectedBackupFile] = useState<File | null>(
    null
  );
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] =
    useState<BackupRestoreResult | null>(null);

  const handleSaveAllSettings = async () => {
    setSaveError(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: {
            companyName,
            logoUrl: logoUrl.trim() || null,
            address,
            phone,
            email,
          },
          currency: {
            currencyCode,
            currencySymbol,
            locale,
          },
          invoice: {
            invoiceTitle,
            invoicePrefix,
            showLogoOnInvoice,
            showCustomerBalanceOnInvoice,
            invoiceFooterNote,
            termsAndConditions,
          },
          tax: {
            enableTax,
            taxLabel,
            defaultTaxPercent: Number.parseFloat(defaultTaxPercent || "0"),
            taxInclusivePricing,
          },
          discount: {
            allowItemDiscount,
            maxItemDiscountPercent: Number.parseFloat(
              maxItemDiscountPercent || "0"
            ),
            allowOrderDiscount,
            maxOrderDiscountPercent: Number.parseFloat(
              maxOrderDiscountPercent || "0"
            ),
            maxOrderDiscountAmount: Number.parseFloat(
              maxOrderDiscountAmount || "0"
            ),
          },
          stock: {
            defaultLowStockThreshold: Number.parseInt(
              defaultLowStockThreshold || "10",
              10
            ),
            criticalStockThreshold: Number.parseInt(
              criticalStockThreshold || "3",
              10
            ),
            enforceStockLimit,
            autoDeductStockOnOrder,
          },
          order: {
            orderNumberPrefix,
            defaultOrderStatus,
            allowCitySelection,
            allowCustomPrice,
            allowSalesmanStatusModify,
          },
          units: {
            defaultUnit,
            customUnits,
          },
        }),
      });

      const payload = (await res.json()) as ApiResponse<OrderProSettings>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to save settings.");
      }

      setSettings(payload.data);
      toast.success(
        "Settings Saved",
        "All company, invoice, tax, discount, stock, order & unit preferences updated."
      );
    } catch (err) {
      setSaveError(getErrorMessage(err, "Unable to save settings."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddUnit = () => {
    const trimmed = newUnitName.trim();
    if (!trimmed) return;
    if (customUnits.some((u) => u.toLowerCase() === trimmed.toLowerCase())) {
      toast.warning("Duplicate Unit", `"${trimmed}" already exists.`);
      return;
    }
    setCustomUnits((prev) => [...prev, trimmed]);
    setNewUnitName("");
  };

  const handleRemoveUnit = (unitToRemove: string) => {
    if (customUnits.length <= 1) {
      toast.warning("Cannot Remove", "At least one product unit must remain.");
      return;
    }
    const next = customUnits.filter((u) => u !== unitToRemove);
    setCustomUnits(next);
    if (defaultUnit === unitToRemove) {
      setDefaultUnit(next[0]);
    }
  };

  const handleRestoreBackup = async () => {
    if (!selectedBackupFile) {
      setRestoreError("Please select an OrderPro .json backup file first.");
      return;
    }

    const ok = await confirm({
      title: "Restore Business Backup?",
      description:
        "OrderPro will safely merge and restore categories, cities, salesmen, customers, products, orders, order items, and settings from this backup WITHOUT deleting any existing database records.",
      confirmLabel: "Restore Safely",
      cancelLabel: "Cancel",
      tone: "primary",
    });

    if (!ok) return;

    setIsRestoring(true);
    setRestoreError(null);
    setRestoreResult(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedBackupFile);

      const res = await fetch("/api/backup", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json()) as ApiResponse<BackupRestoreResult>;
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Failed to restore backup file."
        );
      }

      setRestoreResult(payload.data);
      setSelectedBackupFile(null);
      if (backupFileRef.current) backupFileRef.current.value = "";
      toast.success(
        "Backup Restored Safely",
        "Business data, relationships & order history restored without data loss."
      );
    } catch (err) {
      setRestoreError(getErrorMessage(err, "Unable to restore backup."));
    } finally {
      setIsRestoring(false);
    }
  };

  const tabs: Array<{
    id: SettingsTabId;
    label: string;
    icon: typeof Building2;
  }> = [
    { id: "company", label: "Company & Currency", icon: Building2 },
    { id: "invoice_tax", label: "Invoice & Tax", icon: Receipt },
    { id: "discount_order", label: "Discount & Order", icon: Percent },
    { id: "stock_units", label: "Stock & Units", icon: Warehouse },
    { id: "backup", label: "Backup, Restore & Export", icon: Database },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings & Data Management"
        description="Configure company branding, currency, invoices, taxes, discounts, stock rules, product units, and safe business backups."
        badge={{ label: "Central Configuration", variant: "primary" }}
        actions={
          activeTab !== "backup" ? (
            <Button
              variant="primary"
              size="sm"
              isLoading={isSaving}
              onClick={() => void handleSaveAllSettings()}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Settings
            </Button>
          ) : undefined
        }
      />

      {saveError && <ErrorAlert message={saveError} />}

      {/* Responsive Settings Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Application settings sections"
        className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex shrink-0 items-center gap-2 min-h-[42px] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer",
                active
                  ? "bg-[#0F172A] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Company Profile & Currency */}
      {activeTab === "company" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7 space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Company Profile &amp; Branding</CardTitle>
                <CardDescription>
                  Displayed on invoices, exported PDF reports, and order headers
                </CardDescription>
              </div>
            </CardHeader>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Company Name"
                htmlFor="set-company-name"
                required
                className="sm:col-span-2"
              >
                <Input
                  id="set-company-name"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="OrderPro Enterprises"
                />
              </FormField>

              <FormField label="Business Phone" htmlFor="set-company-phone">
                <Input
                  id="set-company-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 010-9900"
                />
              </FormField>

              <FormField label="Business Email" htmlFor="set-company-email">
                <Input
                  id="set-company-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sales@orderpro.example"
                />
              </FormField>

              <FormField
                label="Business Address"
                htmlFor="set-company-address"
                className="sm:col-span-2"
              >
                <Textarea
                  id="set-company-address"
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Headquarter street address, city, postal code..."
                />
              </FormField>
            </div>

            <FormField label="Company Logo">
              <ImageUploader
                value={logoUrl}
                onChange={setLogoUrl}
                label="Upload Company Logo"
              />
            </FormField>
          </Card>

          <Card className="lg:col-span-5 space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Currency &amp; Regional Formatting</CardTitle>
                <CardDescription>
                  Currency code and symbol used across reports and exports
                </CardDescription>
              </div>
            </CardHeader>

            <FormField label="Quick Currency Preset" htmlFor="set-curr-preset">
              <Select
                id="set-curr-preset"
                value={
                  CURRENCY_PRESETS.some((p) => p.code === currencyCode)
                    ? currencyCode
                    : ""
                }
                placeholder="Custom Currency..."
                onChange={(e) => {
                  const found = CURRENCY_PRESETS.find(
                    (p) => p.code === e.target.value
                  );
                  if (found) {
                    setCurrencyCode(found.code);
                    setCurrencySymbol(found.symbol);
                  }
                }}
                options={CURRENCY_PRESETS.map((p) => ({
                  value: p.code,
                  label: p.label,
                }))}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Currency Code"
                htmlFor="set-curr-code"
                required
              >
                <Input
                  id="set-curr-code"
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                  placeholder="USD"
                />
              </FormField>

              <FormField
                label="Currency Symbol"
                htmlFor="set-curr-symbol"
                required
              >
                <Input
                  id="set-curr-symbol"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  placeholder="$"
                />
              </FormField>
            </div>

            <FormField label="Number & Date Locale" htmlFor="set-locale">
              <Select
                id="set-locale"
                value={locale}
                onChange={(e) => setLocale(e.target.value)}
                options={[
                  { value: "en-US", label: "English (United States)" },
                  { value: "en-GB", label: "English (United Kingdom)" },
                  { value: "en-AE", label: "English (UAE)" },
                ]}
              />
            </FormField>

            <div className="pt-2">
              <Button
                variant="primary"
                fullWidth
                isLoading={isSaving}
                onClick={() => void handleSaveAllSettings()}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Save Company &amp; Currency
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: Invoice & Tax Settings */}
      {activeTab === "invoice_tax" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Invoice Settings</CardTitle>
                <CardDescription>
                  Customize printed &amp; exported invoice headers and terms
                </CardDescription>
              </div>
            </CardHeader>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Invoice Header Title" htmlFor="set-inv-title">
                <Input
                  id="set-inv-title"
                  value={invoiceTitle}
                  onChange={(e) => setInvoiceTitle(e.target.value)}
                />
              </FormField>

              <FormField label="Invoice Number Prefix" htmlFor="set-inv-prefix">
                <Input
                  id="set-inv-prefix"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value)}
                />
              </FormField>
            </div>

            <Switch
              id="set-inv-logo"
              checked={showLogoOnInvoice}
              onChange={setShowLogoOnInvoice}
              label="Show Company Logo on Invoices"
              description="Display uploaded company logo on printable order invoices."
            />

            <Switch
              id="set-inv-bal"
              checked={showCustomerBalanceOnInvoice}
              onChange={setShowCustomerBalanceOnInvoice}
              label="Show Customer Outstanding Balance"
              description="Include customer receivable summary on printed invoices."
            />

            <FormField label="Invoice Footer Note" htmlFor="set-inv-footer">
              <Input
                id="set-inv-footer"
                value={invoiceFooterNote}
                onChange={(e) => setInvoiceFooterNote(e.target.value)}
              />
            </FormField>

            <FormField
              label="Invoice Terms & Conditions"
              htmlFor="set-inv-terms"
            >
              <Textarea
                id="set-inv-terms"
                rows={3}
                value={termsAndConditions}
                onChange={(e) => setTermsAndConditions(e.target.value)}
              />
            </FormField>
          </Card>

          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Tax Settings</CardTitle>
                <CardDescription>
                  Configure VAT / GST / Sales Tax calculation preferences
                </CardDescription>
              </div>
            </CardHeader>

            <Switch
              id="set-tax-enable"
              checked={enableTax}
              onChange={setEnableTax}
              label="Enable Tax on Sales Orders"
              description="Apply configured tax label and rate on applicable invoices."
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Tax Label" htmlFor="set-tax-label">
                <Input
                  id="set-tax-label"
                  value={taxLabel}
                  onChange={(e) => setTaxLabel(e.target.value)}
                  placeholder="VAT / Sales Tax"
                />
              </FormField>

              <FormField label="Default Tax Rate (%)" htmlFor="set-tax-rate">
                <Input
                  id="set-tax-rate"
                  type="number"
                  step="0.25"
                  min="0"
                  max="100"
                  value={defaultTaxPercent}
                  onChange={(e) => setDefaultTaxPercent(e.target.value)}
                />
              </FormField>
            </div>

            <Switch
              id="set-tax-inclusive"
              checked={taxInclusivePricing}
              onChange={setTaxInclusivePricing}
              label="Tax-Inclusive Catalog Prices"
              description="Indicate that product wholesale & retail prices already include tax."
            />

            <div className="pt-2">
              <Button
                variant="primary"
                fullWidth
                isLoading={isSaving}
                onClick={() => void handleSaveAllSettings()}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Save Invoice &amp; Tax Settings
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: Discount & Order Settings */}
      {activeTab === "discount_order" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Discount Settings</CardTitle>
                <CardDescription>
                  Synchronized with Salesman Order Terminal authorization rules
                </CardDescription>
              </div>
              <Badge variant="primary">Enforced Server-Side</Badge>
            </CardHeader>

            <Switch
              id="set-disc-item"
              checked={allowItemDiscount}
              onChange={setAllowItemDiscount}
              label="Allow Product-Level Discounts"
              description="Authorize salesmen to enter line-item discounts within cap."
            />

            <FormField
              label="Max Product-Level Discount (%)"
              htmlFor="set-max-item-disc"
            >
              <Input
                id="set-max-item-disc"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={maxItemDiscountPercent}
                onChange={(e) => setMaxItemDiscountPercent(e.target.value)}
              />
            </FormField>

            <Switch
              id="set-disc-order"
              checked={allowOrderDiscount}
              onChange={setAllowOrderDiscount}
              label="Allow Overall Order Discounts"
              description="Authorize overall order discounts within percentage and dollar caps."
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Max Order Discount (%)"
                htmlFor="set-max-ord-pct"
              >
                <Input
                  id="set-max-ord-pct"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={maxOrderDiscountPercent}
                  onChange={(e) => setMaxOrderDiscountPercent(e.target.value)}
                />
              </FormField>

              <FormField
                label="Max Order Discount Amount"
                htmlFor="set-max-ord-amt"
              >
                <Input
                  id="set-max-ord-amt"
                  type="number"
                  min="0"
                  step="1"
                  value={maxOrderDiscountAmount}
                  onChange={(e) => setMaxOrderDiscountAmount(e.target.value)}
                />
              </FormField>
            </div>
          </Card>

          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Order Workflow Settings</CardTitle>
                <CardDescription>
                  Control order numbering, default statuses, and team permissions
                </CardDescription>
              </div>
            </CardHeader>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Order Number Prefix"
                htmlFor="set-ord-prefix"
              >
                <Input
                  id="set-ord-prefix"
                  value={orderNumberPrefix}
                  onChange={(e) => setOrderNumberPrefix(e.target.value)}
                  placeholder="ORD-"
                />
              </FormField>

              <FormField
                label="Default New Order Status"
                htmlFor="set-ord-status"
              >
                <Select
                  id="set-ord-status"
                  value={defaultOrderStatus}
                  onChange={(e) =>
                    setDefaultOrderStatus(e.target.value as OrderStatus)
                  }
                  options={[
                    { value: "pending", label: "Pending" },
                    { value: "confirmed", label: "Confirmed" },
                    { value: "processing", label: "Processing" },
                  ]}
                />
              </FormField>
            </div>

            <Switch
              id="set-ord-city"
              checked={allowCitySelection}
              onChange={setAllowCitySelection}
              label="Allow Global Multi-City Selection for Salesmen"
              description="Permit salesmen to take orders across cities outside their primary city."
            />

            <Switch
              id="set-ord-price"
              checked={allowCustomPrice}
              onChange={setAllowCustomPrice}
              label="Allow Custom Unit Price Override"
              description="Permit salesmen to override catalog Wholesale / Retail prices."
            />

            <Switch
              id="set-ord-status-mod"
              checked={allowSalesmanStatusModify}
              onChange={setAllowSalesmanStatusModify}
              label="Allow Salesmen to Modify Order Status"
              description="When off, only Owner/Admin can change order fulfillment statuses."
            />

            <Button
              variant="primary"
              fullWidth
              isLoading={isSaving}
              onClick={() => void handleSaveAllSettings()}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Discount &amp; Order Settings
            </Button>
          </Card>
        </div>
      )}

      {/* TAB 4: Stock & Units Settings */}
      {activeTab === "stock_units" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Stock &amp; Inventory Settings</CardTitle>
                <CardDescription>
                  Configure low-stock alert thresholds and stock enforcement
                </CardDescription>
              </div>
            </CardHeader>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Default Low Stock Threshold"
                htmlFor="set-low-stock"
              >
                <Input
                  id="set-low-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={defaultLowStockThreshold}
                  onChange={(e) => setDefaultLowStockThreshold(e.target.value)}
                />
              </FormField>

              <FormField
                label="Critical Stock Threshold"
                htmlFor="set-crit-stock"
              >
                <Input
                  id="set-crit-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={criticalStockThreshold}
                  onChange={(e) => setCriticalStockThreshold(e.target.value)}
                />
              </FormField>
            </div>

            <Switch
              id="set-enforce-stock"
              checked={enforceStockLimit}
              onChange={setEnforceStockLimit}
              label="Block Salesman Orders Exceeding Stock"
              description="Reject field orders when requested quantities exceed available warehouse stock."
            />

            <Switch
              id="set-auto-deduct"
              checked={autoDeductStockOnOrder}
              onChange={setAutoDeductStockOnOrder}
              label="Auto-Deduct Stock on Active Orders"
              description="Automatically allocate stock and restore it if an order is cancelled or rejected."
            />
          </Card>

          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Units of Measure Settings</CardTitle>
                <CardDescription>
                  Manage standard &amp; custom units available across products
                </CardDescription>
              </div>
            </CardHeader>

            <FormField label="Default Product Unit" htmlFor="set-default-unit">
              <Select
                id="set-default-unit"
                value={defaultUnit}
                onChange={(e) => setDefaultUnit(e.target.value)}
                options={customUnits.map((u) => ({ value: u, label: u }))}
              />
            </FormField>

            <div className="flex items-center gap-2">
              <Input
                value={newUnitName}
                onChange={(e) => setNewUnitName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddUnit();
                  }
                }}
                placeholder="Add custom unit (e.g., Kg, Liter, Pallet, Bundle)..."
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddUnit}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              {customUnits.map((unitItem) => (
                <span
                  key={unitItem}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs"
                >
                  <span>{unitItem}</span>
                  {defaultUnit === unitItem && (
                    <Badge variant="primary" className="text-[10px] py-0 px-1.5">
                      Default
                    </Badge>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveUnit(unitItem)}
                    aria-label={`Remove unit ${unitItem}`}
                    className="ml-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>

            <Button
              variant="primary"
              fullWidth
              isLoading={isSaving}
              onClick={() => void handleSaveAllSettings()}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Stock &amp; Units Settings
            </Button>
          </Card>
        </div>
      )}

      {/* TAB 5: Backup, Restore, Import & Export (Task 5 & Task 6) */}
      {activeTab === "backup" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Complete Backup & Application Data Export */}
          <Card className="space-y-5">
            <CardHeader>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>Backup &amp; Full Data Export</CardTitle>
                  <Badge variant="success" dot>
                    Relational Snapshot
                  </Badge>
                </div>
                <CardDescription>
                  Export complete application data including relationships,
                  products, customers, salesmen, cities, settings, and full
                  order history.
                </CardDescription>
              </div>
            </CardHeader>

            <div className="rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <FileJson className="h-6 w-6 shrink-0 text-blue-600 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Complete OrderPro Backup (.json)
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Recommended for full disaster-recovery backup and one-click
                    restoration. Includes all foreign-key relationships, order
                    item snapshots, inventory movements, settings, and uploaded
                    media.
                  </p>
                </div>
              </div>
              <a
                href="/api/backup?format=json&download=true"
                download
                className="block"
              >
                <Button
                  type="button"
                  variant="primary"
                  fullWidth
                  leftIcon={<Download className="h-4 w-4" />}
                >
                  Download Complete JSON Backup
                </Button>
              </a>
            </div>

            <div className="rounded-2xl border border-slate-200/85 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="h-6 w-6 shrink-0 text-emerald-600 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Multi-Sheet Excel Application Export (.xlsx)
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Exports Orders, Order Items, Products, Customers, Salesmen,
                    Cities, and Categories into separate worksheets inside a
                    single Excel workbook.
                  </p>
                </div>
              </div>
              <a href="/api/backup?format=xlsx" download className="block">
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                >
                  Export Complete Excel Workbook (.xlsx)
                </Button>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500">
                Need catalog-only CSV/Excel import or export?
              </span>
              <div className="flex items-center gap-2">
                <Link href="/products">
                  <Button size="sm" variant="outline">
                    Product Import / Export
                  </Button>
                </Link>
                <Link href="/reports">
                  <Button size="sm" variant="outline">
                    Report Exports
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {/* Safe Non-Destructive Restore / Import */}
          <Card className="space-y-5">
            <CardHeader>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>Safe Backup Restore &amp; Import</CardTitle>
                  <Badge variant="primary">Non-Destructive</Badge>
                </div>
                <CardDescription>
                  Restore business data and order history safely without
                  deleting any existing database records.
                </CardDescription>
              </div>
            </CardHeader>

            {restoreError && <ErrorAlert message={restoreError} />}

            <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
              <span>
                <strong>Zero Data Loss Guarantee:</strong> Restoring a backup
                maps relational IDs automatically, updates matching records
                non-destructively, and inserts missing records &amp; historical
                orders without deleting existing data.
              </span>
            </div>

            <input
              ref={backupFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                setSelectedBackupFile(e.target.files?.[0] ?? null);
                setRestoreError(null);
              }}
            />

            <div
              onClick={() => backupFileRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  backupFileRef.current?.click();
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all cursor-pointer",
                selectedBackupFile
                  ? "border-blue-500 bg-blue-50/40"
                  : "border-slate-200 bg-slate-50/50 hover:border-blue-300 hover:bg-white"
              )}
            >
              <UploadCloud className="h-8 w-8 text-blue-600" />
              {selectedBackupFile ? (
                <>
                  <p className="mt-2.5 text-sm font-bold text-slate-900">
                    {selectedBackupFile.name}
                  </p>
                  <p className="text-xs text-blue-600 mt-0.5">
                    {(selectedBackupFile.size / 1024).toFixed(1)} KB • Click to
                    select another file
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2.5 text-sm font-semibold text-slate-900">
                    Select OrderPro Backup (.json) File
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Upload a JSON backup generated by OrderPro
                  </p>
                </>
              )}
            </div>

            <Button
              type="button"
              variant="navy"
              fullWidth
              disabled={!selectedBackupFile}
              isLoading={isRestoring}
              onClick={() => void handleRestoreBackup()}
              leftIcon={<Database className="h-4 w-4" />}
            >
              Restore &amp; Merge Backup Data
            </Button>

            {restoreResult && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-900 text-sm">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                  <span>Backup Restored ({formatDateTime(restoreResult.restoredAt)})</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-emerald-900">
                  <span>
                    Categories: +{restoreResult.summary.categoriesInserted} new,{" "}
                    {restoreResult.summary.categoriesUpdated} updated
                  </span>
                  <span>
                    Cities: +{restoreResult.summary.citiesInserted} new,{" "}
                    {restoreResult.summary.citiesUpdated} updated
                  </span>
                  <span>
                    Salesmen: +{restoreResult.summary.salesmenInserted} new,{" "}
                    {restoreResult.summary.salesmenUpdated} updated
                  </span>
                  <span>
                    Customers: +{restoreResult.summary.customersInserted} new,{" "}
                    {restoreResult.summary.customersUpdated} updated
                  </span>
                  <span>
                    Products: +{restoreResult.summary.productsInserted} new,{" "}
                    {restoreResult.summary.productsUpdated} updated
                  </span>
                  <span>
                    Orders: +{restoreResult.summary.ordersInserted} new (
                    {restoreResult.summary.orderItemsInserted} items)
                  </span>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <Sliders className="h-3.5 w-3.5" />
          OrderPro Configuration Engine
        </span>
        <span>Last saved: {formatDateTime(settings.updatedAt)}</span>
      </div>
    </div>
  );
}
