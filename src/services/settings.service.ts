import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, type OrderStatus } from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import { ValidationError } from "@/lib/errors";
import { executeDbOperation } from "./base.service";
import { salesmanPolicyService } from "./salesman-policy.service";

const SYSTEM_SETTINGS_KEY = "orderpro_system_settings";

export interface OrderProSettings {
  company: {
    companyName: string;
    logoUrl: string | null;
    address: string;
    phone: string;
    email: string;
  };
  currency: {
    currencyCode: string;
    currencySymbol: string;
    locale: string;
  };
  invoice: {
    invoiceTitle: string;
    invoicePrefix: string;
    showLogoOnInvoice: boolean;
    showCustomerBalanceOnInvoice: boolean;
    invoiceFooterNote: string;
    termsAndConditions: string;
  };
  tax: {
    enableTax: boolean;
    taxLabel: string;
    defaultTaxPercent: number;
    taxInclusivePricing: boolean;
  };
  discount: {
    allowItemDiscount: boolean;
    maxItemDiscountPercent: number;
    allowOrderDiscount: boolean;
    maxOrderDiscountPercent: number;
    maxOrderDiscountAmount: number;
  };
  stock: {
    defaultLowStockThreshold: number;
    criticalStockThreshold: number;
    enforceStockLimit: boolean;
    autoDeductStockOnOrder: boolean;
  };
  order: {
    orderNumberPrefix: string;
    defaultOrderStatus: OrderStatus;
    allowCitySelection: boolean;
    allowCustomPrice: boolean;
    allowSalesmanStatusModify: boolean;
  };
  units: {
    defaultUnit: string;
    customUnits: string[];
  };
  updatedAt: string;
}

export type PartialOrderProSettingsInput = {
  company?: Partial<OrderProSettings["company"]>;
  currency?: Partial<OrderProSettings["currency"]>;
  invoice?: Partial<OrderProSettings["invoice"]>;
  tax?: Partial<OrderProSettings["tax"]>;
  discount?: Partial<OrderProSettings["discount"]>;
  stock?: Partial<OrderProSettings["stock"]>;
  order?: Partial<OrderProSettings["order"]>;
  units?: Partial<OrderProSettings["units"]>;
};

export function getDefaultOrderProSettings(): OrderProSettings {
  return {
    company: {
      companyName: APP_CONFIG.name,
      logoUrl: null,
      address: "",
      phone: "",
      email: "",
    },
    currency: {
      currencyCode: APP_CONFIG.company.defaultCurrency,
      currencySymbol: APP_CONFIG.company.currencySymbol,
      locale: APP_CONFIG.company.locale,
    },
    invoice: {
      invoiceTitle: "SALES INVOICE",
      invoicePrefix: "INV-",
      showLogoOnInvoice: true,
      showCustomerBalanceOnInvoice: true,
      invoiceFooterNote: "Thank you for your business!",
      termsAndConditions:
        "Goods once sold will only be exchanged according to company policy.",
    },
    tax: {
      enableTax: false,
      taxLabel: "Sales Tax",
      defaultTaxPercent: 0,
      taxInclusivePricing: false,
    },
    discount: {
      allowItemDiscount: APP_CONFIG.salesmanOrderDefaults.allowItemDiscount,
      maxItemDiscountPercent:
        APP_CONFIG.salesmanOrderDefaults.maxItemDiscountPercent,
      allowOrderDiscount: APP_CONFIG.salesmanOrderDefaults.allowOrderDiscount,
      maxOrderDiscountPercent:
        APP_CONFIG.salesmanOrderDefaults.maxOrderDiscountPercent,
      maxOrderDiscountAmount:
        APP_CONFIG.salesmanOrderDefaults.maxOrderDiscountAmount,
    },
    stock: {
      defaultLowStockThreshold: APP_CONFIG.inventory.defaultLowStockThreshold,
      criticalStockThreshold: APP_CONFIG.inventory.criticalStockThreshold,
      enforceStockLimit: APP_CONFIG.salesmanOrderDefaults.enforceStockLimit,
      autoDeductStockOnOrder: true,
    },
    order: {
      orderNumberPrefix: APP_CONFIG.orders.numberPrefix,
      defaultOrderStatus: APP_CONFIG.salesmanOrderDefaults.defaultOrderStatus,
      allowCitySelection: APP_CONFIG.salesmanOrderDefaults.allowCitySelection,
      allowCustomPrice: APP_CONFIG.salesmanOrderDefaults.allowCustomPrice,
      allowSalesmanStatusModify:
        APP_CONFIG.salesmanOrderDefaults.allowSalesmanStatusModify,
    },
    units: {
      defaultUnit: APP_CONFIG.products.defaultUnit,
      customUnits: [...APP_CONFIG.products.standardUnits],
    },
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeSettings(
  current: OrderProSettings,
  patch?: PartialOrderProSettingsInput
): OrderProSettings {
  const companyName = (
    patch?.company?.companyName ?? current.company.companyName
  ).trim();
  if (!companyName) {
    throw new ValidationError("Company Name is required.", {
      companyName: "Company name cannot be empty.",
    });
  }

  const currencyCode = (
    patch?.currency?.currencyCode ?? current.currency.currencyCode
  )
    .trim()
    .toUpperCase();
  if (!currencyCode || currencyCode.length < 2 || currencyCode.length > 8) {
    throw new ValidationError("Currency code must be 2–8 characters (e.g. USD).", {
      currencyCode: "Invalid currency code.",
    });
  }

  const currencySymbol = (
    patch?.currency?.currencySymbol ?? current.currency.currencySymbol
  ).trim();
  if (!currencySymbol) {
    throw new ValidationError("Currency symbol is required.", {
      currencySymbol: "Currency symbol cannot be empty.",
    });
  }

  const taxPct = Number(
    patch?.tax?.defaultTaxPercent ?? current.tax.defaultTaxPercent
  );
  if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 100) {
    throw new ValidationError("Default tax percentage must be between 0 and 100.", {
      defaultTaxPercent: "Must be between 0 and 100.",
    });
  }

  const maxItemDisc = Number(
    patch?.discount?.maxItemDiscountPercent ??
      current.discount.maxItemDiscountPercent
  );
  const maxOrderDisc = Number(
    patch?.discount?.maxOrderDiscountPercent ??
      current.discount.maxOrderDiscountPercent
  );
  const maxOrderAmt = Number(
    patch?.discount?.maxOrderDiscountAmount ??
      current.discount.maxOrderDiscountAmount
  );

  if (!Number.isFinite(maxItemDisc) || maxItemDisc < 0 || maxItemDisc > 100) {
    throw new ValidationError("Max item discount % must be between 0 and 100.");
  }
  if (!Number.isFinite(maxOrderDisc) || maxOrderDisc < 0 || maxOrderDisc > 100) {
    throw new ValidationError("Max order discount % must be between 0 and 100.");
  }
  if (!Number.isFinite(maxOrderAmt) || maxOrderAmt < 0) {
    throw new ValidationError("Max order discount amount must be 0 or greater.");
  }

  const lowThreshold = Math.max(
    0,
    Math.trunc(
      Number(
        patch?.stock?.defaultLowStockThreshold ??
          current.stock.defaultLowStockThreshold
      ) || 0
    )
  );
  const critThreshold = Math.max(
    0,
    Math.trunc(
      Number(
        patch?.stock?.criticalStockThreshold ??
          current.stock.criticalStockThreshold
      ) || 0
    )
  );

  const rawUnits = patch?.units?.customUnits ?? current.units.customUnits;
  const dedupedUnits = Array.from(
    new Set(
      (Array.isArray(rawUnits) ? rawUnits : [])
        .map((u) => String(u ?? "").trim())
        .filter((u) => u.length > 0 && u.length <= 64)
    )
  );
  const finalUnits =
    dedupedUnits.length > 0
      ? dedupedUnits
      : [...APP_CONFIG.products.standardUnits];

  const requestedDefaultUnit = (
    patch?.units?.defaultUnit ?? current.units.defaultUnit
  ).trim();
  const defaultUnit = finalUnits.includes(requestedDefaultUnit)
    ? requestedDefaultUnit
    : finalUnits[0];

  const orderPrefix =
    (patch?.order?.orderNumberPrefix ?? current.order.orderNumberPrefix)
      .trim()
      .slice(0, 16) || "ORD-";

  const validStatuses: OrderStatus[] = [
    "pending",
    "confirmed",
    "processing",
    "dispatched",
    "delivered",
  ];
  const reqStatus =
    patch?.order?.defaultOrderStatus ?? current.order.defaultOrderStatus;
  const defaultOrderStatus: OrderStatus = validStatuses.includes(reqStatus)
    ? reqStatus
    : "pending";

  return {
    company: {
      companyName: companyName.slice(0, 160),
      logoUrl:
        patch?.company?.logoUrl !== undefined
          ? patch.company.logoUrl?.trim() || null
          : current.company.logoUrl,
      address: (patch?.company?.address ?? current.company.address).trim(),
      phone: (patch?.company?.phone ?? current.company.phone)
        .trim()
        .slice(0, 60),
      email: (patch?.company?.email ?? current.company.email)
        .trim()
        .slice(0, 160),
    },
    currency: {
      currencyCode,
      currencySymbol: currencySymbol.slice(0, 12),
      locale:
        (patch?.currency?.locale ?? current.currency.locale).trim() || "en-US",
    },
    invoice: {
      invoiceTitle:
        (patch?.invoice?.invoiceTitle ?? current.invoice.invoiceTitle)
          .trim()
          .slice(0, 80) || "SALES INVOICE",
      invoicePrefix:
        (patch?.invoice?.invoicePrefix ?? current.invoice.invoicePrefix)
          .trim()
          .slice(0, 16) || "INV-",
      showLogoOnInvoice:
        patch?.invoice?.showLogoOnInvoice !== undefined
          ? Boolean(patch.invoice.showLogoOnInvoice)
          : current.invoice.showLogoOnInvoice,
      showCustomerBalanceOnInvoice:
        patch?.invoice?.showCustomerBalanceOnInvoice !== undefined
          ? Boolean(patch.invoice.showCustomerBalanceOnInvoice)
          : current.invoice.showCustomerBalanceOnInvoice,
      invoiceFooterNote: (
        patch?.invoice?.invoiceFooterNote ?? current.invoice.invoiceFooterNote
      ).trim(),
      termsAndConditions: (
        patch?.invoice?.termsAndConditions ??
        current.invoice.termsAndConditions
      ).trim(),
    },
    tax: {
      enableTax:
        patch?.tax?.enableTax !== undefined
          ? Boolean(patch.tax.enableTax)
          : current.tax.enableTax,
      taxLabel:
        (patch?.tax?.taxLabel ?? current.tax.taxLabel).trim().slice(0, 60) ||
        "Sales Tax",
      defaultTaxPercent: Math.round(taxPct * 100) / 100,
      taxInclusivePricing:
        patch?.tax?.taxInclusivePricing !== undefined
          ? Boolean(patch.tax.taxInclusivePricing)
          : current.tax.taxInclusivePricing,
    },
    discount: {
      allowItemDiscount:
        patch?.discount?.allowItemDiscount !== undefined
          ? Boolean(patch.discount.allowItemDiscount)
          : current.discount.allowItemDiscount,
      maxItemDiscountPercent: Math.round(maxItemDisc * 100) / 100,
      allowOrderDiscount:
        patch?.discount?.allowOrderDiscount !== undefined
          ? Boolean(patch.discount.allowOrderDiscount)
          : current.discount.allowOrderDiscount,
      maxOrderDiscountPercent: Math.round(maxOrderDisc * 100) / 100,
      maxOrderDiscountAmount: Math.round(maxOrderAmt * 100) / 100,
    },
    stock: {
      defaultLowStockThreshold: lowThreshold,
      criticalStockThreshold: critThreshold,
      enforceStockLimit:
        patch?.stock?.enforceStockLimit !== undefined
          ? Boolean(patch.stock.enforceStockLimit)
          : current.stock.enforceStockLimit,
      autoDeductStockOnOrder:
        patch?.stock?.autoDeductStockOnOrder !== undefined
          ? Boolean(patch.stock.autoDeductStockOnOrder)
          : current.stock.autoDeductStockOnOrder,
    },
    order: {
      orderNumberPrefix: orderPrefix,
      defaultOrderStatus,
      allowCitySelection:
        patch?.order?.allowCitySelection !== undefined
          ? Boolean(patch.order.allowCitySelection)
          : current.order.allowCitySelection,
      allowCustomPrice:
        patch?.order?.allowCustomPrice !== undefined
          ? Boolean(patch.order.allowCustomPrice)
          : current.order.allowCustomPrice,
      allowSalesmanStatusModify:
        patch?.order?.allowSalesmanStatusModify !== undefined
          ? Boolean(patch.order.allowSalesmanStatusModify)
          : current.order.allowSalesmanStatusModify,
    },
    units: {
      defaultUnit,
      customUnits: finalUnits,
    },
    updatedAt: new Date().toISOString(),
  };
}

export const settingsService = {
  async getSettings(): Promise<OrderProSettings> {
    return executeDbOperation("settingsService.getSettings", async () => {
      const [sysRows, salesmanPolicy] = await Promise.all([
        db
          .select({ value: appSettings.value })
          .from(appSettings)
          .where(eq(appSettings.key, SYSTEM_SETTINGS_KEY))
          .limit(1),
        salesmanPolicyService.getPolicy(),
      ]);

      const defaults = getDefaultOrderProSettings();
      let parsed: PartialOrderProSettingsInput = {};

      if (sysRows[0]) {
        try {
          parsed = JSON.parse(
            sysRows[0].value
          ) as PartialOrderProSettingsInput;
        } catch {
          parsed = {};
        }
      }

      const merged = sanitizeSettings(defaults, parsed);

      // Keep Discount, Stock & Order flags synchronized with active Salesman Order Policy
      return {
        ...merged,
        discount: {
          allowItemDiscount: salesmanPolicy.allowItemDiscount,
          maxItemDiscountPercent: salesmanPolicy.maxItemDiscountPercent,
          allowOrderDiscount: salesmanPolicy.allowOrderDiscount,
          maxOrderDiscountPercent: salesmanPolicy.maxOrderDiscountPercent,
          maxOrderDiscountAmount: salesmanPolicy.maxOrderDiscountAmount,
        },
        stock: {
          ...merged.stock,
          enforceStockLimit: salesmanPolicy.enforceStockLimit,
        },
        order: {
          ...merged.order,
          defaultOrderStatus: salesmanPolicy.defaultOrderStatus,
          allowCitySelection: salesmanPolicy.allowCitySelection,
          allowCustomPrice: salesmanPolicy.allowCustomPrice,
          allowSalesmanStatusModify: salesmanPolicy.allowSalesmanStatusModify,
        },
      };
    });
  },

  async updateSettings(
    patch: PartialOrderProSettingsInput
  ): Promise<OrderProSettings> {
    const current = await this.getSettings();
    const next = sanitizeSettings(current, patch);

    await executeDbOperation("settingsService.updateSettings", async () => {
      const existing = await db
        .select({ id: appSettings.id })
        .from(appSettings)
        .where(eq(appSettings.key, SYSTEM_SETTINGS_KEY))
        .limit(1);

      const serialized = JSON.stringify(next);
      if (existing[0]) {
        await db
          .update(appSettings)
          .set({
            value: serialized,
            group: "system",
            updatedAt: new Date(),
          })
          .where(eq(appSettings.id, existing[0].id));
      } else {
        await db.insert(appSettings).values({
          key: SYSTEM_SETTINGS_KEY,
          value: serialized,
          group: "system",
        });
      }
    });

    // Synchronize Discount, Stock & Order controls with salesmanPolicyService
    await salesmanPolicyService.updatePolicy({
      allowCitySelection: next.order.allowCitySelection,
      allowCustomPrice: next.order.allowCustomPrice,
      allowSalesmanStatusModify: next.order.allowSalesmanStatusModify,
      defaultOrderStatus: next.order.defaultOrderStatus,
      allowItemDiscount: next.discount.allowItemDiscount,
      maxItemDiscountPercent: next.discount.maxItemDiscountPercent,
      allowOrderDiscount: next.discount.allowOrderDiscount,
      maxOrderDiscountPercent: next.discount.maxOrderDiscountPercent,
      maxOrderDiscountAmount: next.discount.maxOrderDiscountAmount,
      enforceStockLimit: next.stock.enforceStockLimit,
    });

    return this.getSettings();
  },
};
