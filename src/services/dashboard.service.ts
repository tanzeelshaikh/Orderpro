import { db } from "@/db";
import { customers, orders, products, salesmen } from "@/db/schema";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import { desc, eq, lte, and, sql } from "drizzle-orm";

export interface DashboardRecentOrder {
  id: number;
  orderNumber: string;
  customerName: string;
  salesmanName: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  orderDate: string;
}

export interface DashboardLowStockItem {
  id: number;
  sku: string;
  name: string;
  unit: string;
  stockQuantity: number;
  lowStockThreshold: number;
}

export interface DashboardSalesPoint {
  dateKey: string;
  label: string;
  sales: number;
  ordersCount: number;
}

export interface DashboardSummary {
  metrics: {
    todaysOrders: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    todaysSales: number;
    monthlySales: number;
    totalProducts: number;
    totalCustomers: number;
  };
  salesTrend: DashboardSalesPoint[];
  recentOrders: DashboardRecentOrder[];
  lowStockItems: DashboardLowStockItem[];
  system: {
    databaseConnected: boolean;
    schemaReady: boolean;
    lastUpdatedAt: string;
  };
}

function getDateBoundaries() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  return { startOfToday, startOfMonth };
}

export const dashboardService = {
  async getDashboardSummary(): Promise<DashboardSummary> {
    const emptySummary: DashboardSummary = {
      metrics: {
        todaysOrders: 0,
        totalOrders: 0,
        pendingOrders: 0,
        completedOrders: 0,
        todaysSales: 0,
        monthlySales: 0,
        totalProducts: 0,
        totalCustomers: 0,
      },
      salesTrend: [],
      recentOrders: [],
      lowStockItems: [],
      system: {
        databaseConnected: false,
        schemaReady: false,
        lastUpdatedAt: new Date().toISOString(),
      },
    };

    try {
      // Verify live PostgreSQL connectivity first
      await db.execute(sql`SELECT 1`);
      emptySummary.system.databaseConnected = true;

      const { startOfToday, startOfMonth } = getDateBoundaries();
      const todayIso = startOfToday.toISOString();
      const monthIso = startOfMonth.toISOString();

      const [
        orderStatsRows,
        productCountRows,
        customerCountRows,
        recentOrderRows,
        lowStockRows,
        dailyTrendRows,
      ] = await Promise.all([
          db
            .select({
              totalOrders: sql<number>`count(*)::int`,
              todaysOrders: sql<number>`count(*) filter (where ${orders.orderDate} >= ${todayIso}::timestamptz)::int`,
              pendingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending')::int`,
              completedOrders: sql<number>`count(*) filter (where ${orders.status} in ('delivered', 'completed'))::int`,
              todaysSales: sql<string>`coalesce(sum(case when ${orders.orderDate} >= ${todayIso}::timestamptz and ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
              monthlySales: sql<string>`coalesce(sum(case when ${orders.orderDate} >= ${monthIso}::timestamptz and ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
            })
            .from(orders),

          db
            .select({
              totalProducts: sql<number>`count(*)::int`,
            })
            .from(products),

          db
            .select({
              totalCustomers: sql<number>`count(*)::int`,
            })
            .from(customers),

          db
            .select({
              id: orders.id,
              orderNumber: orders.orderNumber,
              customerName: sql<string>`coalesce(${orders.customerNameSnapshot}, ${customers.name})`,
              salesmanName: sql<string | null>`coalesce(${orders.salesmanNameSnapshot}, ${salesmen.name})`,
              status: orders.status,
              paymentStatus: orders.paymentStatus,
              totalAmount: orders.totalAmount,
              orderDate: orders.orderDate,
            })
            .from(orders)
            .innerJoin(customers, eq(orders.customerId, customers.id))
            .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
            .orderBy(desc(orders.orderDate), desc(orders.id))
            .limit(5),

          db
            .select({
              id: products.id,
              sku: products.sku,
              name: products.name,
              unit: products.unit,
              stockQuantity: products.stockQuantity,
              lowStockThreshold: products.lowStockThreshold,
            })
            .from(products)
            .where(
              and(
                eq(products.isActive, true),
                lte(products.stockQuantity, products.lowStockThreshold)
              )
            )
            .orderBy(products.stockQuantity, products.name)
            .limit(5),

          db
            .select({
              dateKey: sql<string>`to_char(${orders.orderDate} at time zone 'UTC', 'YYYY-MM-DD')`,
              ordersCount: sql<number>`count(*)::int`,
              sales: sql<string>`coalesce(sum(case when ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
            })
            .from(orders)
            .groupBy(
              sql`to_char(${orders.orderDate} at time zone 'UTC', 'YYYY-MM-DD')`
            )
            .orderBy(
              desc(
                sql`to_char(${orders.orderDate} at time zone 'UTC', 'YYYY-MM-DD')`
              )
            )
            .limit(10),
        ]);

      const orderStats = orderStatsRows[0];
      const productStats = productCountRows[0];
      const customerStats = customerCountRows[0];

      return {
        metrics: {
          todaysOrders: Number(orderStats?.todaysOrders ?? 0),
          totalOrders: Number(orderStats?.totalOrders ?? 0),
          pendingOrders: Number(orderStats?.pendingOrders ?? 0),
          completedOrders: Number(orderStats?.completedOrders ?? 0),
          todaysSales: Number.parseFloat(orderStats?.todaysSales ?? "0") || 0,
          monthlySales: Number.parseFloat(orderStats?.monthlySales ?? "0") || 0,
          totalProducts: Number(productStats?.totalProducts ?? 0),
          totalCustomers: Number(customerStats?.totalCustomers ?? 0),
        },
        salesTrend: [...dailyTrendRows].reverse().map((pt) => {
          const d = new Date(`${pt.dateKey}T00:00:00Z`);
          const label = Number.isNaN(d.getTime())
            ? pt.dateKey
            : new Intl.DateTimeFormat("en-US", {
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              }).format(d);
          return {
            dateKey: pt.dateKey,
            label,
            sales: Number.parseFloat(pt.sales ?? "0") || 0,
            ordersCount: Number(pt.ordersCount ?? 0),
          };
        }),
        recentOrders: recentOrderRows.map((row) => ({
          id: row.id,
          orderNumber: row.orderNumber,
          customerName: row.customerName,
          salesmanName: row.salesmanName ?? null,
          status: row.status,
          paymentStatus: row.paymentStatus,
          totalAmount: Number.parseFloat(row.totalAmount) || 0,
          orderDate: row.orderDate.toISOString(),
        })),
        lowStockItems: lowStockRows,
        system: {
          databaseConnected: true,
          schemaReady: true,
          lastUpdatedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      // If schema tables have not been pushed yet, keep app resilient and report status cleanly
      console.warn("[dashboardService.getDashboardSummary] Fallback triggered:", error);
      return emptySummary;
    }
  },
};
