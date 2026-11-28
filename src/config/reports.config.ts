export type ReportType =
  | "daily_sales"
  | "weekly_sales"
  | "monthly_sales"
  | "custom_range"
  | "city_sales"
  | "salesman_sales"
  | "customer_sales"
  | "product_sales"
  | "category_sales"
  | "order_status"
  | "pending_orders"
  | "cancelled_orders"
  | "best_selling_products"
  | "inventory"
  | "low_stock"
  | "customer_outstanding";

export interface ReportColumnDef {
  key: string;
  label: string;
  align?: "left" | "center" | "right";
  format?: "text" | "currency" | "number" | "percent" | "status";
}

export interface AnalyticsChartPoint {
  dateKey: string;
  label: string;
  sales: number;
  orderCount: number;
}

export interface AnalyticsRankedItem {
  id: number | string;
  name: string;
  subtitle: string;
  ordersCount: number;
  unitsCount?: number;
  amount: number;
  sharePercent: number;
}

export interface ReportResultPayload {
  reportType: ReportType;
  reportTitle: string;
  reportSubtitle: string;
  generatedAt: string;
  appliedFilters: {
    startDate: string | null;
    endDate: string | null;
    cityId: string;
    salesmanId: string;
    customerId: string;
    categoryId: string;
    productId: string;
    status: string;
  };
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    activeOrders: number;
    pendingOrders: number;
    cancelledOrRejectedOrders: number;
    totalUnitsSold: number;
    totalDiscounts: number;
    averageOrderValue: number;
    totalOutstandingReceivables: number;
    totalInventoryCostValue: number;
    totalInventoryRetailValue: number;
    lowStockItemsCount: number;
  };
  columns: ReportColumnDef[];
  rows: Array<Record<string, string | number | null>>;
  analytics: {
    salesTrend: AnalyticsChartPoint[];
    topProducts: AnalyticsRankedItem[];
    topCustomers: AnalyticsRankedItem[];
    salesmanPerformance: AnalyticsRankedItem[];
    cityPerformance: AnalyticsRankedItem[];
  };
}

export const REPORT_CATALOG: Record<
  ReportType,
  { title: string; subtitle: string; group: "sales" | "orders" | "stock_finance" }
> = {
  daily_sales: {
    title: "Daily Sales Report",
    subtitle: "Day-by-day order counts, units sold, discounts, and net revenue",
    group: "sales",
  },
  weekly_sales: {
    title: "Weekly Sales Report",
    subtitle: "Week-over-week order volume and revenue aggregation",
    group: "sales",
  },
  monthly_sales: {
    title: "Monthly Sales Report",
    subtitle: "Calendar month revenue, discounts, and average order value",
    group: "sales",
  },
  custom_range: {
    title: "Custom Date Range Ledger",
    subtitle: "Detailed order-by-order sales ledger for the selected date range",
    group: "sales",
  },
  city_sales: {
    title: "City-wise Sales Report",
    subtitle: "Territory revenue distribution, customer reach, and order counts",
    group: "sales",
  },
  salesman_sales: {
    title: "Salesman-wise Sales Report",
    subtitle: "Field representative sales volume, pending queues, and fulfillment",
    group: "sales",
  },
  customer_sales: {
    title: "Customer-wise Sales Report",
    subtitle: "Purchasing volume, order frequency, and balances per customer",
    group: "sales",
  },
  product_sales: {
    title: "Product-wise Sales Report",
    subtitle: "SKU-level quantity movement, item discounts, and net revenue",
    group: "sales",
  },
  category_sales: {
    title: "Category-wise Sales Report",
    subtitle: "Revenue share and unit volume grouped by product category",
    group: "sales",
  },
  order_status: {
    title: "Order Status Report",
    subtitle: "Pipeline breakdown across Pending, Confirmed, Dispatched, Delivered & Cancelled",
    group: "orders",
  },
  pending_orders: {
    title: "Pending Orders Report",
    subtitle: "Actionable queue of all unfulfilled pending sales orders",
    group: "orders",
  },
  cancelled_orders: {
    title: "Cancelled & Rejected Orders Report",
    subtitle: "Audit log of cancelled and rejected orders with recorded reasons",
    group: "orders",
  },
  best_selling_products: {
    title: "Best-Selling Products Report",
    subtitle: "Top performing products ranked by units sold and net revenue",
    group: "stock_finance",
  },
  inventory: {
    title: "Inventory Valuation Report",
    subtitle: "Complete catalog stock levels, purchase cost value, and retail value",
    group: "stock_finance",
  },
  low_stock: {
    title: "Low Stock Alert Report",
    subtitle: "Products at or below minimum stock thresholds requiring restock",
    group: "stock_finance",
  },
  customer_outstanding: {
    title: "Customer Outstanding Report",
    subtitle: "Accounts receivable balances across customers, cities, and salesmen",
    group: "stock_finance",
  },
};
