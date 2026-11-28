import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, type OrderStatus } from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import { ValidationError } from "@/lib/errors";
import { executeDbOperation } from "./base.service";

const POLICY_SETTING_KEY = "salesman_order_policy";

export interface SalesmanOrderPolicy {
  allowCitySelection: boolean;
  allowCustomPrice: boolean;
  allowItemDiscount: boolean;
  maxItemDiscountPercent: number;
  allowOrderDiscount: boolean;
  maxOrderDiscountPercent: number;
  maxOrderDiscountAmount: number;
  enforceStockLimit: boolean;
  defaultOrderStatus: OrderStatus;
  allowSalesmanStatusModify: boolean;
}

export interface EffectiveSalesmanPermissions extends SalesmanOrderPolicy {
  effectiveAllowCitySelection: boolean;
  effectiveMaxItemDiscountPercent: number;
  effectiveMaxOrderDiscountPercent: number;
}

function getDefaultPolicy(): SalesmanOrderPolicy {
  const defaults = APP_CONFIG.salesmanOrderDefaults;
  return {
    allowCitySelection: defaults.allowCitySelection,
    allowCustomPrice: defaults.allowCustomPrice,
    allowItemDiscount: defaults.allowItemDiscount,
    maxItemDiscountPercent: defaults.maxItemDiscountPercent,
    allowOrderDiscount: defaults.allowOrderDiscount,
    maxOrderDiscountPercent: defaults.maxOrderDiscountPercent,
    maxOrderDiscountAmount: defaults.maxOrderDiscountAmount,
    enforceStockLimit: defaults.enforceStockLimit,
    defaultOrderStatus: defaults.defaultOrderStatus,
    allowSalesmanStatusModify: defaults.allowSalesmanStatusModify,
  };
}

function sanitizePolicy(raw: Partial<SalesmanOrderPolicy>): SalesmanOrderPolicy {
  const defaults = getDefaultPolicy();

  const maxItemPct = Number(
    raw.maxItemDiscountPercent ?? defaults.maxItemDiscountPercent
  );
  const maxOrderPct = Number(
    raw.maxOrderDiscountPercent ?? defaults.maxOrderDiscountPercent
  );
  const maxOrderAmt = Number(
    raw.maxOrderDiscountAmount ?? defaults.maxOrderDiscountAmount
  );

  if (!Number.isFinite(maxItemPct) || maxItemPct < 0 || maxItemPct > 100) {
    throw new ValidationError(
      "Max product discount percentage must be between 0% and 100%.",
      { maxItemDiscountPercent: "Must be between 0 and 100." }
    );
  }

  if (!Number.isFinite(maxOrderPct) || maxOrderPct < 0 || maxOrderPct > 100) {
    throw new ValidationError(
      "Max order discount percentage must be between 0% and 100%.",
      { maxOrderDiscountPercent: "Must be between 0 and 100." }
    );
  }

  if (!Number.isFinite(maxOrderAmt) || maxOrderAmt < 0) {
    throw new ValidationError(
      "Max order discount amount must be zero or greater.",
      { maxOrderDiscountAmount: "Cannot be negative." }
    );
  }

  const validStatuses: OrderStatus[] = [
    "pending",
    "confirmed",
    "processing",
    "completed",
  ];
  const resolvedStatus: OrderStatus =
    raw.defaultOrderStatus && validStatuses.includes(raw.defaultOrderStatus)
      ? raw.defaultOrderStatus
      : "pending";

  return {
    allowCitySelection:
      raw.allowCitySelection !== undefined
        ? Boolean(raw.allowCitySelection)
        : defaults.allowCitySelection,
    allowCustomPrice:
      raw.allowCustomPrice !== undefined
        ? Boolean(raw.allowCustomPrice)
        : defaults.allowCustomPrice,
    allowItemDiscount:
      raw.allowItemDiscount !== undefined
        ? Boolean(raw.allowItemDiscount)
        : defaults.allowItemDiscount,
    maxItemDiscountPercent: Math.round(maxItemPct * 100) / 100,
    allowOrderDiscount:
      raw.allowOrderDiscount !== undefined
        ? Boolean(raw.allowOrderDiscount)
        : defaults.allowOrderDiscount,
    maxOrderDiscountPercent: Math.round(maxOrderPct * 100) / 100,
    maxOrderDiscountAmount: Math.round(maxOrderAmt * 100) / 100,
    enforceStockLimit:
      raw.enforceStockLimit !== undefined
        ? Boolean(raw.enforceStockLimit)
        : defaults.enforceStockLimit,
    defaultOrderStatus: resolvedStatus,
    allowSalesmanStatusModify:
      raw.allowSalesmanStatusModify !== undefined
        ? Boolean(raw.allowSalesmanStatusModify)
        : defaults.allowSalesmanStatusModify,
  };
}

export const salesmanPolicyService = {
  async getPolicy(): Promise<SalesmanOrderPolicy> {
    return executeDbOperation("salesmanPolicyService.getPolicy", async () => {
      const rows = await db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, POLICY_SETTING_KEY))
        .limit(1);

      if (!rows[0]) {
        return getDefaultPolicy();
      }

      try {
        const parsed = JSON.parse(rows[0].value) as Partial<SalesmanOrderPolicy>;
        return sanitizePolicy(parsed);
      } catch {
        return getDefaultPolicy();
      }
    });
  },

  async updatePolicy(
    patch: Partial<SalesmanOrderPolicy>
  ): Promise<SalesmanOrderPolicy> {
    const current = await this.getPolicy();
    const merged = sanitizePolicy({ ...current, ...patch });

    return executeDbOperation("salesmanPolicyService.updatePolicy", async () => {
      const existing = await db
        .select({ id: appSettings.id })
        .from(appSettings)
        .where(eq(appSettings.key, POLICY_SETTING_KEY))
        .limit(1);

      const serialized = JSON.stringify(merged);

      if (existing[0]) {
        await db
          .update(appSettings)
          .set({
            value: serialized,
            group: "salesman_orders",
            updatedAt: new Date(),
          })
          .where(eq(appSettings.id, existing[0].id));
      } else {
        await db.insert(appSettings).values({
          key: POLICY_SETTING_KEY,
          value: serialized,
          group: "salesman_orders",
        });
      }

      return merged;
    });
  },

  resolveEffectivePermissions(
    policy: SalesmanOrderPolicy,
    salesmanOverrides?: {
      canSelectAnyCity?: boolean;
      maxItemDiscountPercent?: number | null;
      maxOrderDiscountPercent?: number | null;
    }
  ): EffectiveSalesmanPermissions {
    const effectiveAllowCitySelection = Boolean(
      policy.allowCitySelection || salesmanOverrides?.canSelectAnyCity
    );

    const effectiveMaxItemDiscountPercent = policy.allowItemDiscount
      ? salesmanOverrides?.maxItemDiscountPercent !== undefined &&
        salesmanOverrides?.maxItemDiscountPercent !== null
        ? Math.max(0, Math.min(100, salesmanOverrides.maxItemDiscountPercent))
        : policy.maxItemDiscountPercent
      : 0;

    const effectiveMaxOrderDiscountPercent = policy.allowOrderDiscount
      ? salesmanOverrides?.maxOrderDiscountPercent !== undefined &&
        salesmanOverrides?.maxOrderDiscountPercent !== null
        ? Math.max(0, Math.min(100, salesmanOverrides.maxOrderDiscountPercent))
        : policy.maxOrderDiscountPercent
      : 0;

    return {
      ...policy,
      effectiveAllowCitySelection,
      effectiveMaxItemDiscountPercent,
      effectiveMaxOrderDiscountPercent,
    };
  },
};
