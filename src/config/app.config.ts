export const APP_CONFIG = {
  name: "OrderPro",
  tagline: "Sales & Order Management — Team Edition",
  version: "2.0.0",
  phase: "Complete Integrated Edition",
  company: {
    defaultCurrency: "USD",
    currencySymbol: "$",
    locale: "en-US",
    timezone: "UTC",
  },
  pagination: {
    defaultPageSize: 20,
    pageSizeOptions: [10, 20, 50, 100] as const,
  },
  inventory: {
    defaultLowStockThreshold: 10,
    criticalStockThreshold: 3,
  },
  products: {
    standardUnits: ["Piece", "Box", "Carton", "Dozen", "Pack"] as const,
    defaultUnit: "Piece",
    maxUploadSizeBytes: 5 * 1024 * 1024, // 5MB
    acceptedImageMimeTypes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ] as const,
  },
  categories: {
    presetIcons: [
      "📦",
      "🥤",
      "🍎",
      "🥫",
      "🧴",
      "🧹",
      "📱",
      "🔌",
      "🛠️",
      "👕",
      "💊",
      "✏️",
    ] as const,
  },
  customers: {
    standardTypes: ["Retail", "Wholesale", "Distributor", "Corporate"] as const,
    defaultType: "Retail",
  },
  salesmanOrderDefaults: {
    allowCitySelection: false,
    allowCustomPrice: false,
    allowItemDiscount: true,
    maxItemDiscountPercent: 10,
    allowOrderDiscount: true,
    maxOrderDiscountPercent: 10,
    maxOrderDiscountAmount: 100,
    enforceStockLimit: true,
    defaultOrderStatus: "pending" as const,
    allowSalesmanStatusModify: false,
    defaultAccessPin: "1234",
  },
  orders: {
    numberPrefix: "ORD-",
    statuses: {
      pending: { label: "Pending", variant: "warning" as const },
      confirmed: { label: "Confirmed", variant: "primary" as const },
      processing: { label: "Processing", variant: "navy" as const },
      dispatched: { label: "Dispatched", variant: "default" as const },
      delivered: { label: "Delivered", variant: "success" as const },
      completed: { label: "Completed", variant: "success" as const },
      rejected: { label: "Rejected", variant: "danger" as const },
      cancelled: { label: "Cancelled", variant: "danger" as const },
    },
    paymentStatuses: {
      unpaid: { label: "Unpaid", variant: "danger" as const },
      partial: { label: "Partial", variant: "warning" as const },
      paid: { label: "Paid", variant: "success" as const },
    },
  },
  ui: {
    toastDurationMs: 4200,
    searchDebounceMs: 250,
  },
} as const;

export type OrderStatusKey = keyof typeof APP_CONFIG.orders.statuses;
export type PaymentStatusKey = keyof typeof APP_CONFIG.orders.paymentStatuses;
