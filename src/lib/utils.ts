import { APP_CONFIG } from "@/config/app.config";

export function cn(...inputs: Array<string | undefined | null | false>): string {
  return inputs.filter(Boolean).join(" ");
}

export function formatCurrency(
  amount: number | string | null | undefined,
  currency = APP_CONFIG.company.defaultCurrency
): string {
  const numericValue =
    typeof amount === "string" ? parseFloat(amount) : Number(amount ?? 0);
  const safeValue = Number.isFinite(numericValue) ? numericValue : 0;

  return new Intl.NumberFormat(APP_CONFIG.company.locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeValue);
}

export function formatNumber(value: number | string | null | undefined): string {
  const numericValue =
    typeof value === "string" ? parseFloat(value) : Number(value ?? 0);
  const safeValue = Number.isFinite(numericValue) ? numericValue : 0;

  return new Intl.NumberFormat(APP_CONFIG.company.locale).format(safeValue);
}

export function formatDate(
  dateInput: Date | string | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(
    APP_CONFIG.company.locale,
    options ?? {
      month: "short",
      day: "numeric",
      year: "numeric",
    }
  ).format(date);
}

export function formatDateTime(dateInput: Date | string | null | undefined): string {
  return formatDate(dateInput, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getErrorMessage(error: unknown, fallback = "An unexpected error occurred"): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }
  return fallback;
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "category";
}
