export type OverallDiscountMode = "fixed" | "percent";

export interface CalculableOrderItem {
  quantity: number | string;
  unitPrice: number | string;
  discountAmount?: number | string;
}

export interface CalculatedLineItem {
  quantity: number;
  unitPrice: number;
  lineGross: number;
  discountAmount: number;
  lineTotal: number;
}

export interface OrderCalculationSummary {
  lines: CalculatedLineItem[];
  totalItemsCount: number;
  totalUnitsQuantity: number;
  itemsGrossTotal: number;
  itemDiscountTotal: number;
  subtotal: number;
  overallDiscountAmount: number;
  taxAmount: number;
  additionalCharges: number;
  grandTotal: number;
}

export function toCents(value: number | string | null | undefined): number {
  const num =
    typeof value === "string" ? Number.parseFloat(value) : Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function formatCentsFixed(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function calculateLineItem(item: CalculableOrderItem): CalculatedLineItem {
  const rawQty =
    typeof item.quantity === "string"
      ? Number.parseInt(item.quantity, 10)
      : Math.trunc(Number(item.quantity ?? 0));
  const quantity = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 0;

  const unitPriceCents = Math.max(0, toCents(item.unitPrice));
  const lineGrossCents = quantity * unitPriceCents;

  const requestedDiscountCents = Math.max(0, toCents(item.discountAmount ?? 0));
  const discountCents = Math.min(lineGrossCents, requestedDiscountCents);
  const lineTotalCents = Math.max(0, lineGrossCents - discountCents);

  return {
    quantity,
    unitPrice: fromCents(unitPriceCents),
    lineGross: fromCents(lineGrossCents),
    discountAmount: fromCents(discountCents),
    lineTotal: fromCents(lineTotalCents),
  };
}

export function calculateOrderTotals(params: {
  items: CalculableOrderItem[];
  overallDiscountValue?: number | string;
  overallDiscountMode?: OverallDiscountMode;
  additionalCharges?: number | string;
  taxPercent?: number | string;
  taxInclusive?: boolean;
}): OrderCalculationSummary {
  let totalUnitsQuantity = 0;
  let itemsGrossCents = 0;
  let itemDiscountCents = 0;
  let subtotalCents = 0;

  const lines = params.items.map((raw) => {
    const line = calculateLineItem(raw);
    totalUnitsQuantity += line.quantity;
    itemsGrossCents += toCents(line.lineGross);
    itemDiscountCents += toCents(line.discountAmount);
    subtotalCents += toCents(line.lineTotal);
    return line;
  });

  const discountMode = params.overallDiscountMode ?? "fixed";
  const rawOverallVal =
    typeof params.overallDiscountValue === "string"
      ? Number.parseFloat(params.overallDiscountValue)
      : Number(params.overallDiscountValue ?? 0);
  const safeOverallVal =
    Number.isFinite(rawOverallVal) && rawOverallVal > 0 ? rawOverallVal : 0;

  let overallDiscountCents = 0;
  if (discountMode === "percent") {
    const clampedPct = Math.min(100, Math.max(0, safeOverallVal));
    overallDiscountCents = Math.round((subtotalCents * clampedPct) / 100);
  } else {
    overallDiscountCents = Math.min(subtotalCents, toCents(safeOverallVal));
  }

  const netAfterDiscountCents = Math.max(0, subtotalCents - overallDiscountCents);

  const rawTaxPct =
    typeof params.taxPercent === "string"
      ? Number.parseFloat(params.taxPercent)
      : Number(params.taxPercent ?? 0);
  const clampedTaxPct =
    Number.isFinite(rawTaxPct) && rawTaxPct > 0
      ? Math.min(100, Math.max(0, rawTaxPct))
      : 0;

  let taxAmountCents = 0;
  const taxInclusive = Boolean(params.taxInclusive);
  if (clampedTaxPct > 0 && netAfterDiscountCents > 0) {
    if (taxInclusive) {
      taxAmountCents = Math.round(
        netAfterDiscountCents -
          netAfterDiscountCents / (1 + clampedTaxPct / 100)
      );
    } else {
      taxAmountCents = Math.round(
        (netAfterDiscountCents * clampedTaxPct) / 100
      );
    }
  }

  const additionalChargesCents = Math.max(
    0,
    toCents(params.additionalCharges ?? 0)
  );

  const grandTotalCents = Math.max(
    0,
    netAfterDiscountCents +
      (taxInclusive ? 0 : taxAmountCents) +
      additionalChargesCents
  );

  return {
    lines,
    totalItemsCount: lines.filter((l) => l.quantity > 0).length,
    totalUnitsQuantity,
    itemsGrossTotal: fromCents(itemsGrossCents),
    itemDiscountTotal: fromCents(itemDiscountCents),
    subtotal: fromCents(subtotalCents),
    overallDiscountAmount: fromCents(overallDiscountCents),
    taxAmount: fromCents(taxAmountCents),
    additionalCharges: fromCents(additionalChargesCents),
    grandTotal: fromCents(grandTotalCents),
  };
}
