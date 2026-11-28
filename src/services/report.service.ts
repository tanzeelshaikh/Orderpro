import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  cities,
  customers,
  orderItems,
  orders,
  products,
  salesmen,
  type OrderStatus,
} from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import {
  REPORT_CATALOG,
  type AnalyticsChartPoint,
  type AnalyticsRankedItem,
  type ReportColumnDef,
  type ReportResultPayload,
  type ReportType,
} from "@/config/reports.config";
import { executeDbOperation } from "./base.service";

export {
  REPORT_CATALOG,
  type AnalyticsChartPoint,
  type AnalyticsRankedItem,
  type ReportColumnDef,
  type ReportResultPayload,
  type ReportType,
};

export interface ReportFilterParams {
  reportType?: ReportType;
  startDate?: string;
  endDate?: string;
  cityId?: string;
  salesmanId?: string;
  customerId?: string;
  categoryId?: string;
  productId?: string;
  status?: "all" | OrderStatus;
}

function parseNumericId(raw?: string): number | null {
  if (!raw || raw === "all" || raw === "unassigned") return null;
  const n = Number.parseInt(raw, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function formatShortDayLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function getIsoWeekKey(date: Date): { key: string; label: string } {
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  const wkStr = String(weekNo).padStart(2, "0");
  return {
    key: `${utc.getUTCFullYear()}-W${wkStr}`,
    label: `${utc.getUTCFullYear()} • Week ${wkStr}`,
  };
}

export const reportService = {
  async generateReport(
    params?: ReportFilterParams
  ): Promise<ReportResultPayload> {
    const reportType: ReportType =
      params?.reportType && params.reportType in REPORT_CATALOG
        ? params.reportType
        : "daily_sales";

    return executeDbOperation("reportService.generateReport", async () => {
      const startDate = params?.startDate?.trim() || null;
      const endDate = params?.endDate?.trim() || null;
      const cityIdNum = parseNumericId(params?.cityId);
      const salesmanIdNum = parseNumericId(params?.salesmanId);
      const customerIdNum = parseNumericId(params?.customerId);
      const categoryIdNum = parseNumericId(params?.categoryId);
      const productIdNum = parseNumericId(params?.productId);
      const statusFilter = params?.status ?? "all";

      // Build SQL conditions on orders
      const orderConditions = [];
      if (startDate) {
        const from = new Date(`${startDate}T00:00:00.000Z`);
        if (!Number.isNaN(from.getTime())) {
          orderConditions.push(
            sql`${orders.orderDate} >= ${from.toISOString()}::timestamptz`
          );
        }
      }
      if (endDate) {
        const to = new Date(`${endDate}T23:59:59.999Z`);
        if (!Number.isNaN(to.getTime())) {
          orderConditions.push(
            sql`${orders.orderDate} <= ${to.toISOString()}::timestamptz`
          );
        }
      }
      if (cityIdNum) {
        orderConditions.push(
          sql`coalesce(${orders.cityId}, ${customers.cityId}) = ${cityIdNum}`
        );
      } else if (params?.cityId === "unassigned") {
        orderConditions.push(
          sql`coalesce(${orders.cityId}, ${customers.cityId}) is null`
        );
      }

      if (salesmanIdNum) {
        orderConditions.push(eq(orders.salesmanId, salesmanIdNum));
      } else if (params?.salesmanId === "unassigned") {
        orderConditions.push(sql`${orders.salesmanId} is null`);
      }

      if (customerIdNum) {
        orderConditions.push(eq(orders.customerId, customerIdNum));
      }

      if (statusFilter !== "all") {
        if (statusFilter === "delivered" || statusFilter === "completed") {
          orderConditions.push(
            inArray(orders.status, ["delivered", "completed"])
          );
        } else {
          orderConditions.push(eq(orders.status, statusFilter));
        }
      }

      const orderWhere =
        orderConditions.length > 0 ? and(...orderConditions) : undefined;

      // Load matching orders, items, products, and customers in parallel from real PostgreSQL tables
      const [
        matchedOrders,
        allProducts,
        allCustomers,
      ] = await Promise.all([
        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerId: orders.customerId,
            customerCode: customers.code,
            customerName: sql<string>`coalesce(${orders.customerNameSnapshot}, ${customers.name})`,
            shopName: sql<string | null>`coalesce(${orders.shopNameSnapshot}, ${customers.businessName})`,
            customerPhone: sql<string | null>`coalesce(${orders.customerPhoneSnapshot}, ${customers.phone})`,
            cityId: sql<number | null>`coalesce(${orders.cityId}, ${customers.cityId})`,
            cityName: sql<string | null>`coalesce(${orders.cityNameSnapshot}, ${cities.name})`,
            salesmanId: orders.salesmanId,
            salesmanCode: salesmen.code,
            salesmanName: sql<string | null>`coalesce(${orders.salesmanNameSnapshot}, ${salesmen.name})`,
            status: orders.status,
            paymentStatus: orders.paymentStatus,
            itemsGrossTotal: orders.itemsGrossTotal,
            itemDiscountTotal: orders.itemDiscountTotal,
            subtotal: orders.subtotal,
            discountAmount: orders.discountAmount,
            additionalCharges: orders.additionalCharges,
            totalAmount: orders.totalAmount,
            rejectionReason: orders.rejectionReason,
            notes: orders.notes,
            orderDate: orders.orderDate,
          })
          .from(orders)
          .innerJoin(customers, eq(orders.customerId, customers.id))
          .leftJoin(
            cities,
            sql`${cities.id} = coalesce(${orders.cityId}, ${customers.cityId})`
          )
          .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
          .where(orderWhere)
          .orderBy(desc(orders.orderDate), desc(orders.id)),

        db
          .select({
            id: products.id,
            sku: products.sku,
            barcode: products.barcode,
            name: products.name,
            categoryId: products.categoryId,
            categoryName: categories.name,
            unit: products.unit,
            costPrice: products.costPrice,
            wholesalePrice: products.wholesalePrice,
            sellingPrice: products.sellingPrice,
            stockQuantity: products.stockQuantity,
            lowStockThreshold: products.lowStockThreshold,
            isActive: products.isActive,
          })
          .from(products)
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .orderBy(asc(products.name)),

        db
          .select({
            id: customers.id,
            code: customers.code,
            name: customers.name,
            shopName: customers.businessName,
            phone: customers.phone,
            cityId: customers.cityId,
            cityName: cities.name,
            salesmanId: customers.salesmanId,
            salesmanName: salesmen.name,
            customerType: customers.customerType,
            openingBalance: customers.openingBalance,
            currentBalance: customers.currentBalance,
            isActive: customers.isActive,
          })
          .from(customers)
          .leftJoin(cities, eq(customers.cityId, cities.id))
          .leftJoin(salesmen, eq(customers.salesmanId, salesmen.id))
          .orderBy(desc(customers.currentBalance), asc(customers.name)),
      ]);

      const matchedOrderIds = matchedOrders.map((o) => o.id);
      const rawOrderItems =
        matchedOrderIds.length > 0
          ? await db
              .select({
                id: orderItems.id,
                orderId: orderItems.orderId,
                productId: orderItems.productId,
                productName: orderItems.productName,
                sku: orderItems.sku,
                categoryNameSnapshot: orderItems.categoryNameSnapshot,
                liveCategoryId: products.categoryId,
                liveCategoryName: categories.name,
                unit: orderItems.unit,
                quantity: orderItems.quantity,
                unitPrice: orderItems.unitPrice,
                lineGross: orderItems.lineGross,
                discountAmount: orderItems.discountAmount,
                lineTotal: orderItems.lineTotal,
              })
              .from(orderItems)
              .leftJoin(products, eq(orderItems.productId, products.id))
              .leftJoin(categories, eq(products.categoryId, categories.id))
              .where(inArray(orderItems.orderId, matchedOrderIds))
          : [];

      // Filter order items by Category / Product when those filters are active
      const hasItemLevelFilter = Boolean(categoryIdNum || productIdNum);
      const filteredItems = rawOrderItems.filter((it) => {
        if (productIdNum && it.productId !== productIdNum) return false;
        if (categoryIdNum && it.liveCategoryId !== categoryIdNum) return false;
        return true;
      });

      const itemsByOrderId = new Map<number, typeof filteredItems>();
      for (const it of filteredItems) {
        const list = itemsByOrderId.get(it.orderId) ?? [];
        list.push(it);
        itemsByOrderId.set(it.orderId, list);
      }

      // If categoryId or productId filter is set, restrict orders to those containing matching items
      const effectiveOrders = hasItemLevelFilter
        ? matchedOrders.filter((o) => (itemsByOrderId.get(o.id)?.length ?? 0) > 0)
        : matchedOrders;

      const isVoid = (st: OrderStatus) =>
        st === "cancelled" || st === "rejected";

      // Effective order revenue (uses item lineTotal sum if item-level filter is active, else order totalAmount)
      const getEffectiveOrderAmount = (o: (typeof effectiveOrders)[number]) => {
        if (!hasItemLevelFilter) {
          return Number.parseFloat(o.totalAmount ?? "0") || 0;
        }
        const items = itemsByOrderId.get(o.id) ?? [];
        return (
          Math.round(
            items.reduce(
              (acc, curr) =>
                acc + (Number.parseFloat(curr.lineTotal ?? "0") || 0),
              0
            ) * 100
          ) / 100
        );
      };

      const getOrderUnits = (orderId: number) => {
        const items = itemsByOrderId.get(orderId) ?? [];
        return items.reduce((acc, it) => acc + Number(it.quantity ?? 0), 0);
      };

      const getOrderDiscountSum = (o: (typeof effectiveOrders)[number]) => {
        if (hasItemLevelFilter) {
          const items = itemsByOrderId.get(o.id) ?? [];
          return items.reduce(
            (acc, it) =>
              acc + (Number.parseFloat(it.discountAmount ?? "0") || 0),
            0
          );
        }
        return (
          (Number.parseFloat(o.itemDiscountTotal ?? "0") || 0) +
          (Number.parseFloat(o.discountAmount ?? "0") || 0)
        );
      };

      // Global KPIs over filtered dataset
      let totalRevenue = 0;
      let activeOrders = 0;
      let pendingOrders = 0;
      let cancelledOrRejectedOrders = 0;
      let totalUnitsSold = 0;
      let totalDiscounts = 0;

      for (const ord of effectiveOrders) {
        if (ord.status === "pending") pendingOrders += 1;
        if (isVoid(ord.status)) {
          cancelledOrRejectedOrders += 1;
        } else {
          activeOrders += 1;
          totalRevenue += getEffectiveOrderAmount(ord);
          totalUnitsSold += getOrderUnits(ord.id);
          totalDiscounts += getOrderDiscountSum(ord);
        }
      }

      totalRevenue = Math.round(totalRevenue * 100) / 100;
      totalDiscounts = Math.round(totalDiscounts * 100) / 100;
      const averageOrderValue =
        activeOrders > 0
          ? Math.round((totalRevenue / activeOrders) * 100) / 100
          : 0;

      // Filter products & customers for stock/receivable KPIs
      const filteredCatalogProducts = allProducts.filter((p) => {
        if (categoryIdNum && p.categoryId !== categoryIdNum) return false;
        if (productIdNum && p.id !== productIdNum) return false;
        return true;
      });

      const totalInventoryCostValue =
        Math.round(
          filteredCatalogProducts.reduce(
            (acc, p) =>
              acc +
              Math.max(0, p.stockQuantity) *
                (Number.parseFloat(p.costPrice ?? "0") || 0),
            0
          ) * 100
        ) / 100;

      const totalInventoryRetailValue =
        Math.round(
          filteredCatalogProducts.reduce(
            (acc, p) =>
              acc +
              Math.max(0, p.stockQuantity) *
                (Number.parseFloat(p.sellingPrice ?? "0") || 0),
            0
          ) * 100
        ) / 100;

      const lowStockProducts = filteredCatalogProducts.filter(
        (p) => p.isActive && p.stockQuantity <= p.lowStockThreshold
      );

      const filteredDirectoryCustomers = allCustomers.filter((c) => {
        if (cityIdNum && c.cityId !== cityIdNum) return false;
        if (salesmanIdNum && c.salesmanId !== salesmanIdNum) return false;
        if (customerIdNum && c.id !== customerIdNum) return false;
        return true;
      });

      const totalOutstandingReceivables =
        Math.round(
          filteredDirectoryCustomers.reduce(
            (acc, c) =>
              acc + Math.max(0, Number.parseFloat(c.currentBalance ?? "0") || 0),
            0
          ) * 100
        ) / 100;

      // Build Real Analytics Leaderboards & Time-Series Charts (Task 3)
      const trendByDay = new Map<
        string,
        { sales: number; orderCount: number }
      >();
      const cityAggMap = new Map<
        string,
        {
          id: number | string;
          name: string;
          ordersCount: number;
          unitsCount: number;
          discounts: number;
          sales: number;
          customerIds: Set<number>;
        }
      >();
      const salesmanAggMap = new Map<
        string,
        {
          id: number | string;
          name: string;
          code: string;
          cityName: string;
          ordersCount: number;
          pendingCount: number;
          deliveredCount: number;
          sales: number;
        }
      >();
      const customerAggMap = new Map<
        number,
        {
          id: number;
          name: string;
          shopName: string;
          cityName: string;
          salesmanName: string;
          ordersCount: number;
          unitsCount: number;
          sales: number;
        }
      >();

      const activeOrderIdSet = new Set<number>();
      for (const ord of effectiveOrders) {
        const dayKey = ord.orderDate.toISOString().slice(0, 10);
        const dayBucket = trendByDay.get(dayKey) ?? { sales: 0, orderCount: 0 };
        dayBucket.orderCount += 1;

        if (!isVoid(ord.status)) {
          activeOrderIdSet.add(ord.id);
          const amt = getEffectiveOrderAmount(ord);
          const units = getOrderUnits(ord.id);
          const disc = getOrderDiscountSum(ord);
          dayBucket.sales = Math.round((dayBucket.sales + amt) * 100) / 100;

          // City aggregation
          const cKey = ord.cityId ? String(ord.cityId) : "unassigned";
          const cBucket = cityAggMap.get(cKey) ?? {
            id: ord.cityId ?? "unassigned",
            name: ord.cityName || "Unassigned City",
            ordersCount: 0,
            unitsCount: 0,
            discounts: 0,
            sales: 0,
            customerIds: new Set<number>(),
          };
          cBucket.ordersCount += 1;
          cBucket.unitsCount += units;
          cBucket.discounts = Math.round((cBucket.discounts + disc) * 100) / 100;
          cBucket.sales = Math.round((cBucket.sales + amt) * 100) / 100;
          cBucket.customerIds.add(ord.customerId);
          cityAggMap.set(cKey, cBucket);

          // Customer aggregation
          const custBucket = customerAggMap.get(ord.customerId) ?? {
            id: ord.customerId,
            name: ord.customerName,
            shopName: ord.shopName || "—",
            cityName: ord.cityName || "Unassigned",
            salesmanName: ord.salesmanName || "Direct",
            ordersCount: 0,
            unitsCount: 0,
            sales: 0,
          };
          custBucket.ordersCount += 1;
          custBucket.unitsCount += units;
          custBucket.sales = Math.round((custBucket.sales + amt) * 100) / 100;
          customerAggMap.set(ord.customerId, custBucket);
        }

        // Salesman aggregation tracks total, pending, delivered, and active sales
        const sKey = ord.salesmanId ? String(ord.salesmanId) : "direct";
        const sBucket = salesmanAggMap.get(sKey) ?? {
          id: ord.salesmanId ?? "direct",
          name: ord.salesmanName || "Direct / Admin",
          code: ord.salesmanCode || "ADMIN",
          cityName: ord.cityName || "All Territories",
          ordersCount: 0,
          pendingCount: 0,
          deliveredCount: 0,
          sales: 0,
        };
        sBucket.ordersCount += 1;
        if (ord.status === "pending") sBucket.pendingCount += 1;
        if (ord.status === "delivered" || ord.status === "completed") {
          sBucket.deliveredCount += 1;
        }
        if (!isVoid(ord.status)) {
          sBucket.sales =
            Math.round((sBucket.sales + getEffectiveOrderAmount(ord)) * 100) /
            100;
        }
        salesmanAggMap.set(sKey, sBucket);

        trendByDay.set(dayKey, dayBucket);
      }

      // Product & Category aggregations from active non-void order items
      const productAggMap = new Map<
        string,
        {
          id: number | string;
          name: string;
          sku: string;
          categoryName: string;
          unit: string;
          orderIds: Set<number>;
          unitsSold: number;
          grossSales: number;
          discounts: number;
          netSales: number;
        }
      >();

      const categoryAggMap = new Map<
        string,
        {
          id: string;
          name: string;
          productSkus: Set<string>;
          orderIds: Set<number>;
          unitsSold: number;
          netSales: number;
        }
      >();

      for (const it of filteredItems) {
        if (!activeOrderIdSet.has(it.orderId)) continue;

        const pKey = it.productId ? `id-${it.productId}` : `sku-${it.sku}`;
        const catLabel =
          it.liveCategoryName || it.categoryNameSnapshot || "Uncategorized";
        const gross = Number.parseFloat(it.lineGross ?? "0") || 0;
        const disc = Number.parseFloat(it.discountAmount ?? "0") || 0;
        const net = Number.parseFloat(it.lineTotal ?? "0") || 0;
        const qty = Number(it.quantity ?? 0);

        const pBucket = productAggMap.get(pKey) ?? {
          id: it.productId ?? it.sku,
          name: it.productName,
          sku: it.sku,
          categoryName: catLabel,
          unit: it.unit,
          orderIds: new Set<number>(),
          unitsSold: 0,
          grossSales: 0,
          discounts: 0,
          netSales: 0,
        };
        pBucket.orderIds.add(it.orderId);
        pBucket.unitsSold += qty;
        pBucket.grossSales = Math.round((pBucket.grossSales + gross) * 100) / 100;
        pBucket.discounts = Math.round((pBucket.discounts + disc) * 100) / 100;
        pBucket.netSales = Math.round((pBucket.netSales + net) * 100) / 100;
        productAggMap.set(pKey, pBucket);

        const catKey = catLabel.toLowerCase();
        const catBucket = categoryAggMap.get(catKey) ?? {
          id: catKey,
          name: catLabel,
          productSkus: new Set<string>(),
          orderIds: new Set<number>(),
          unitsSold: 0,
          netSales: 0,
        };
        catBucket.productSkus.add(it.sku);
        catBucket.orderIds.add(it.orderId);
        catBucket.unitsSold += qty;
        catBucket.netSales = Math.round((catBucket.netSales + net) * 100) / 100;
        categoryAggMap.set(catKey, catBucket);
      }

      const sortedDayKeys = Array.from(trendByDay.keys()).sort();
      const salesTrend: AnalyticsChartPoint[] = sortedDayKeys
        .slice(-14)
        .map((dateKey) => {
          const d = trendByDay.get(dateKey)!;
          return {
            dateKey,
            label: formatShortDayLabel(dateKey),
            sales: d.sales,
            orderCount: d.orderCount,
          };
        });

      const totalItemNetSales = Array.from(productAggMap.values()).reduce(
        (acc, p) => acc + p.netSales,
        0
      );

      const topProducts: AnalyticsRankedItem[] = Array.from(
        productAggMap.values()
      )
        .sort((a, b) => b.netSales - a.netSales || b.unitsSold - a.unitsSold)
        .slice(0, 6)
        .map((p) => ({
          id: p.id,
          name: p.name,
          subtitle: `${p.sku} • ${p.categoryName}`,
          ordersCount: p.orderIds.size,
          unitsCount: p.unitsSold,
          amount: p.netSales,
          sharePercent:
            totalItemNetSales > 0
              ? Math.round((p.netSales / totalItemNetSales) * 1000) / 10
              : 0,
        }));

      const topCustomers: AnalyticsRankedItem[] = Array.from(
        customerAggMap.values()
      )
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 6)
        .map((c) => ({
          id: c.id,
          name: c.name,
          subtitle: `${c.shopName} • ${c.cityName}`,
          ordersCount: c.ordersCount,
          unitsCount: c.unitsCount,
          amount: c.sales,
          sharePercent:
            totalRevenue > 0
              ? Math.round((c.sales / totalRevenue) * 1000) / 10
              : 0,
        }));

      const salesmanPerformance: AnalyticsRankedItem[] = Array.from(
        salesmanAggMap.values()
      )
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 6)
        .map((s) => ({
          id: s.id,
          name: s.name,
          subtitle: `${s.code} • ${s.cityName}`,
          ordersCount: s.ordersCount,
          amount: s.sales,
          sharePercent:
            totalRevenue > 0
              ? Math.round((s.sales / totalRevenue) * 1000) / 10
              : 0,
        }));

      const cityPerformance: AnalyticsRankedItem[] = Array.from(
        cityAggMap.values()
      )
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 6)
        .map((c) => ({
          id: c.id,
          name: c.name,
          subtitle: `${c.customerIds.size} active customer(s)`,
          ordersCount: c.ordersCount,
          unitsCount: c.unitsCount,
          amount: c.sales,
          sharePercent:
            totalRevenue > 0
              ? Math.round((c.sales / totalRevenue) * 1000) / 10
              : 0,
        }));

      // Build Tabular Columns & Rows for the requested ReportType (Task 1)
      let columns: ReportColumnDef[] = [];
      let rows: Array<Record<string, string | number | null>> = [];

      switch (reportType) {
        case "daily_sales": {
          columns = [
            { key: "date", label: "Date", align: "left", format: "text" },
            { key: "totalOrders", label: "Orders", align: "right", format: "number" },
            { key: "activeOrders", label: "Active Orders", align: "right", format: "number" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "discounts", label: "Discounts", align: "right", format: "currency" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
            { key: "avgOrderValue", label: "Avg. Order Value", align: "right", format: "currency" },
          ];

          const map = new Map<
            string,
            {
              totalOrders: number;
              activeOrders: number;
              unitsSold: number;
              discounts: number;
              netSales: number;
            }
          >();

          for (const ord of effectiveOrders) {
            const dKey = ord.orderDate.toISOString().slice(0, 10);
            const b = map.get(dKey) ?? {
              totalOrders: 0,
              activeOrders: 0,
              unitsSold: 0,
              discounts: 0,
              netSales: 0,
            };
            b.totalOrders += 1;
            if (!isVoid(ord.status)) {
              b.activeOrders += 1;
              b.unitsSold += getOrderUnits(ord.id);
              b.discounts += getOrderDiscountSum(ord);
              b.netSales += getEffectiveOrderAmount(ord);
            }
            map.set(dKey, b);
          }

          rows = Array.from(map.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([date, b]) => ({
              date,
              totalOrders: b.totalOrders,
              activeOrders: b.activeOrders,
              unitsSold: b.unitsSold,
              discounts: Math.round(b.discounts * 100) / 100,
              netSales: Math.round(b.netSales * 100) / 100,
              avgOrderValue:
                b.activeOrders > 0
                  ? Math.round((b.netSales / b.activeOrders) * 100) / 100
                  : 0,
            }));
          break;
        }

        case "weekly_sales": {
          columns = [
            { key: "week", label: "Week", align: "left", format: "text" },
            { key: "totalOrders", label: "Orders", align: "right", format: "number" },
            { key: "activeOrders", label: "Active Orders", align: "right", format: "number" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "discounts", label: "Discounts", align: "right", format: "currency" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
            { key: "avgOrderValue", label: "Avg. Order", align: "right", format: "currency" },
          ];

          const map = new Map<
            string,
            {
              label: string;
              totalOrders: number;
              activeOrders: number;
              unitsSold: number;
              discounts: number;
              netSales: number;
            }
          >();

          for (const ord of effectiveOrders) {
            const wk = getIsoWeekKey(ord.orderDate);
            const b = map.get(wk.key) ?? {
              label: wk.label,
              totalOrders: 0,
              activeOrders: 0,
              unitsSold: 0,
              discounts: 0,
              netSales: 0,
            };
            b.totalOrders += 1;
            if (!isVoid(ord.status)) {
              b.activeOrders += 1;
              b.unitsSold += getOrderUnits(ord.id);
              b.discounts += getOrderDiscountSum(ord);
              b.netSales += getEffectiveOrderAmount(ord);
            }
            map.set(wk.key, b);
          }

          rows = Array.from(map.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([, b]) => ({
              week: b.label,
              totalOrders: b.totalOrders,
              activeOrders: b.activeOrders,
              unitsSold: b.unitsSold,
              discounts: Math.round(b.discounts * 100) / 100,
              netSales: Math.round(b.netSales * 100) / 100,
              avgOrderValue:
                b.activeOrders > 0
                  ? Math.round((b.netSales / b.activeOrders) * 100) / 100
                  : 0,
            }));
          break;
        }

        case "monthly_sales": {
          columns = [
            { key: "month", label: "Month", align: "left", format: "text" },
            { key: "totalOrders", label: "Orders", align: "right", format: "number" },
            { key: "activeOrders", label: "Active Orders", align: "right", format: "number" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "discounts", label: "Discounts", align: "right", format: "currency" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
            { key: "avgOrderValue", label: "Avg. Order", align: "right", format: "currency" },
          ];

          const map = new Map<
            string,
            {
              totalOrders: number;
              activeOrders: number;
              unitsSold: number;
              discounts: number;
              netSales: number;
            }
          >();

          for (const ord of effectiveOrders) {
            const mKey = ord.orderDate.toISOString().slice(0, 7);
            const b = map.get(mKey) ?? {
              totalOrders: 0,
              activeOrders: 0,
              unitsSold: 0,
              discounts: 0,
              netSales: 0,
            };
            b.totalOrders += 1;
            if (!isVoid(ord.status)) {
              b.activeOrders += 1;
              b.unitsSold += getOrderUnits(ord.id);
              b.discounts += getOrderDiscountSum(ord);
              b.netSales += getEffectiveOrderAmount(ord);
            }
            map.set(mKey, b);
          }

          rows = Array.from(map.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([month, b]) => ({
              month,
              totalOrders: b.totalOrders,
              activeOrders: b.activeOrders,
              unitsSold: b.unitsSold,
              discounts: Math.round(b.discounts * 100) / 100,
              netSales: Math.round(b.netSales * 100) / 100,
              avgOrderValue:
                b.activeOrders > 0
                  ? Math.round((b.netSales / b.activeOrders) * 100) / 100
                  : 0,
            }));
          break;
        }

        case "custom_range": {
          columns = [
            { key: "orderNumber", label: "Order #", align: "left", format: "text" },
            { key: "orderDate", label: "Date", align: "left", format: "text" },
            { key: "customer", label: "Customer", align: "left", format: "text" },
            { key: "shopName", label: "Shop Name", align: "left", format: "text" },
            { key: "city", label: "City", align: "left", format: "text" },
            { key: "salesman", label: "Salesman", align: "left", format: "text" },
            { key: "units", label: "Units", align: "right", format: "number" },
            { key: "status", label: "Status", align: "left", format: "status" },
            { key: "totalAmount", label: "Total", align: "right", format: "currency" },
          ];

          rows = effectiveOrders.map((ord) => ({
            orderNumber: ord.orderNumber,
            orderDate: ord.orderDate.toISOString().slice(0, 10),
            customer: ord.customerName,
            shopName: ord.shopName || "—",
            city: ord.cityName || "Unassigned",
            salesman: ord.salesmanName || "Direct",
            units: getOrderUnits(ord.id),
            status:
              APP_CONFIG.orders.statuses[ord.status]?.label ?? ord.status,
            totalAmount: getEffectiveOrderAmount(ord),
          }));
          break;
        }

        case "city_sales": {
          columns = [
            { key: "city", label: "City", align: "left", format: "text" },
            { key: "customersCount", label: "Active Customers", align: "right", format: "number" },
            { key: "ordersCount", label: "Orders", align: "right", format: "number" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "discounts", label: "Discounts", align: "right", format: "currency" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
            { key: "sharePercent", label: "Revenue Share", align: "right", format: "percent" },
          ];

          rows = Array.from(cityAggMap.values())
            .sort((a, b) => b.sales - a.sales)
            .map((c) => ({
              city: c.name,
              customersCount: c.customerIds.size,
              ordersCount: c.ordersCount,
              unitsSold: c.unitsCount,
              discounts: c.discounts,
              netSales: c.sales,
              sharePercent:
                totalRevenue > 0
                  ? Math.round((c.sales / totalRevenue) * 1000) / 10
                  : 0,
            }));
          break;
        }

        case "salesman_sales": {
          columns = [
            { key: "salesman", label: "Salesman", align: "left", format: "text" },
            { key: "code", label: "Code", align: "left", format: "text" },
            { key: "city", label: "Territory", align: "left", format: "text" },
            { key: "ordersCount", label: "Total Orders", align: "right", format: "number" },
            { key: "pendingCount", label: "Pending", align: "right", format: "number" },
            { key: "deliveredCount", label: "Delivered", align: "right", format: "number" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
            { key: "fulfillmentRate", label: "Fulfillment %", align: "right", format: "percent" },
          ];

          rows = Array.from(salesmanAggMap.values())
            .sort((a, b) => b.sales - a.sales)
            .map((s) => ({
              salesman: s.name,
              code: s.code,
              city: s.cityName,
              ordersCount: s.ordersCount,
              pendingCount: s.pendingCount,
              deliveredCount: s.deliveredCount,
              netSales: s.sales,
              fulfillmentRate:
                s.ordersCount > 0
                  ? Math.round((s.deliveredCount / s.ordersCount) * 100)
                  : 0,
            }));
          break;
        }

        case "customer_sales": {
          columns = [
            { key: "customer", label: "Customer", align: "left", format: "text" },
            { key: "shopName", label: "Shop Name", align: "left", format: "text" },
            { key: "city", label: "City", align: "left", format: "text" },
            { key: "salesman", label: "Salesman", align: "left", format: "text" },
            { key: "ordersCount", label: "Orders", align: "right", format: "number" },
            { key: "unitsCount", label: "Units Purchased", align: "right", format: "number" },
            { key: "totalPurchases", label: "Total Purchases", align: "right", format: "currency" },
          ];

          rows = Array.from(customerAggMap.values())
            .sort((a, b) => b.sales - a.sales)
            .map((c) => ({
              customer: c.name,
              shopName: c.shopName,
              city: c.cityName,
              salesman: c.salesmanName,
              ordersCount: c.ordersCount,
              unitsCount: c.unitsCount,
              totalPurchases: c.sales,
            }));
          break;
        }

        case "product_sales": {
          columns = [
            { key: "product", label: "Product Name", align: "left", format: "text" },
            { key: "sku", label: "SKU", align: "left", format: "text" },
            { key: "category", label: "Category", align: "left", format: "text" },
            { key: "unit", label: "Unit", align: "left", format: "text" },
            { key: "ordersCount", label: "Orders", align: "right", format: "number" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "discounts", label: "Item Discounts", align: "right", format: "currency" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
          ];

          rows = Array.from(productAggMap.values())
            .sort((a, b) => b.netSales - a.netSales)
            .map((p) => ({
              product: p.name,
              sku: p.sku,
              category: p.categoryName,
              unit: p.unit,
              ordersCount: p.orderIds.size,
              unitsSold: p.unitsSold,
              discounts: p.discounts,
              netSales: p.netSales,
            }));
          break;
        }

        case "category_sales": {
          columns = [
            { key: "category", label: "Category", align: "left", format: "text" },
            { key: "productsSold", label: "Distinct SKUs", align: "right", format: "number" },
            { key: "ordersCount", label: "Orders", align: "right", format: "number" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "netSales", label: "Net Sales", align: "right", format: "currency" },
            { key: "sharePercent", label: "Share %", align: "right", format: "percent" },
          ];

          rows = Array.from(categoryAggMap.values())
            .sort((a, b) => b.netSales - a.netSales)
            .map((c) => ({
              category: c.name,
              productsSold: c.productSkus.size,
              ordersCount: c.orderIds.size,
              unitsSold: c.unitsSold,
              netSales: c.netSales,
              sharePercent:
                totalItemNetSales > 0
                  ? Math.round((c.netSales / totalItemNetSales) * 1000) / 10
                  : 0,
            }));
          break;
        }

        case "order_status": {
          columns = [
            { key: "status", label: "Order Status", align: "left", format: "status" },
            { key: "ordersCount", label: "Order Count", align: "right", format: "number" },
            { key: "unitsTotal", label: "Total Units", align: "right", format: "number" },
            { key: "totalValue", label: "Order Value", align: "right", format: "currency" },
            { key: "sharePercent", label: "% of Orders", align: "right", format: "percent" },
          ];

          const stMap = new Map<
            OrderStatus,
            { count: number; units: number; value: number }
          >();

          for (const ord of effectiveOrders) {
            const normStatus: OrderStatus =
              ord.status === "completed" ? "delivered" : ord.status;
            const b = stMap.get(normStatus) ?? { count: 0, units: 0, value: 0 };
            b.count += 1;
            b.units += getOrderUnits(ord.id);
            b.value =
              Math.round((b.value + getEffectiveOrderAmount(ord)) * 100) / 100;
            stMap.set(normStatus, b);
          }

          const totalOrdCount = effectiveOrders.length;
          const orderedStatuses: OrderStatus[] = [
            "pending",
            "confirmed",
            "processing",
            "dispatched",
            "delivered",
            "rejected",
            "cancelled",
          ];

          rows = orderedStatuses
            .filter((st) => stMap.has(st))
            .map((st) => {
              const b = stMap.get(st)!;
              return {
                status: APP_CONFIG.orders.statuses[st]?.label ?? st,
                ordersCount: b.count,
                unitsTotal: b.units,
                totalValue: b.value,
                sharePercent:
                  totalOrdCount > 0
                    ? Math.round((b.count / totalOrdCount) * 1000) / 10
                    : 0,
              };
            });
          break;
        }

        case "pending_orders": {
          columns = [
            { key: "orderNumber", label: "Order #", align: "left", format: "text" },
            { key: "orderDate", label: "Date", align: "left", format: "text" },
            { key: "customer", label: "Customer", align: "left", format: "text" },
            { key: "shopName", label: "Shop Name", align: "left", format: "text" },
            { key: "city", label: "City", align: "left", format: "text" },
            { key: "salesman", label: "Salesman", align: "left", format: "text" },
            { key: "units", label: "Units", align: "right", format: "number" },
            { key: "totalAmount", label: "Order Total", align: "right", format: "currency" },
          ];

          rows = effectiveOrders
            .filter((o) => o.status === "pending")
            .map((ord) => ({
              orderNumber: ord.orderNumber,
              orderDate: ord.orderDate.toISOString().slice(0, 10),
              customer: ord.customerName,
              shopName: ord.shopName || "—",
              city: ord.cityName || "Unassigned",
              salesman: ord.salesmanName || "Direct",
              units: getOrderUnits(ord.id),
              totalAmount: getEffectiveOrderAmount(ord),
            }));
          break;
        }

        case "cancelled_orders": {
          columns = [
            { key: "orderNumber", label: "Order #", align: "left", format: "text" },
            { key: "orderDate", label: "Date", align: "left", format: "text" },
            { key: "status", label: "Status", align: "left", format: "status" },
            { key: "customer", label: "Customer", align: "left", format: "text" },
            { key: "city", label: "City", align: "left", format: "text" },
            { key: "salesman", label: "Salesman", align: "left", format: "text" },
            { key: "reason", label: "Reason", align: "left", format: "text" },
            { key: "totalAmount", label: "Voided Value", align: "right", format: "currency" },
          ];

          rows = effectiveOrders
            .filter((o) => isVoid(o.status))
            .map((ord) => ({
              orderNumber: ord.orderNumber,
              orderDate: ord.orderDate.toISOString().slice(0, 10),
              status:
                APP_CONFIG.orders.statuses[ord.status]?.label ?? ord.status,
              customer: ord.customerName,
              city: ord.cityName || "Unassigned",
              salesman: ord.salesmanName || "Direct",
              reason: ord.rejectionReason || ord.notes || "—",
              totalAmount: getEffectiveOrderAmount(ord),
            }));
          break;
        }

        case "best_selling_products": {
          columns = [
            { key: "rank", label: "Rank", align: "center", format: "number" },
            { key: "product", label: "Product Name", align: "left", format: "text" },
            { key: "sku", label: "SKU", align: "left", format: "text" },
            { key: "category", label: "Category", align: "left", format: "text" },
            { key: "unitsSold", label: "Units Sold", align: "right", format: "number" },
            { key: "ordersCount", label: "Orders", align: "right", format: "number" },
            { key: "netSales", label: "Net Revenue", align: "right", format: "currency" },
          ];

          rows = Array.from(productAggMap.values())
            .sort((a, b) => b.unitsSold - a.unitsSold || b.netSales - a.netSales)
            .map((p, index) => ({
              rank: index + 1,
              product: p.name,
              sku: p.sku,
              category: p.categoryName,
              unitsSold: p.unitsSold,
              ordersCount: p.orderIds.size,
              netSales: p.netSales,
            }));
          break;
        }

        case "inventory": {
          columns = [
            { key: "sku", label: "SKU", align: "left", format: "text" },
            { key: "product", label: "Product Name", align: "left", format: "text" },
            { key: "category", label: "Category", align: "left", format: "text" },
            { key: "unit", label: "Unit", align: "left", format: "text" },
            { key: "currentStock", label: "Current Stock", align: "right", format: "number" },
            { key: "minStock", label: "Min Stock", align: "right", format: "number" },
            { key: "stockState", label: "Stock Health", align: "left", format: "status" },
            { key: "costValuation", label: "Cost Value", align: "right", format: "currency" },
            { key: "retailValuation", label: "Retail Value", align: "right", format: "currency" },
          ];

          rows = filteredCatalogProducts.map((p) => {
            const cost = Number.parseFloat(p.costPrice ?? "0") || 0;
            const retail = Number.parseFloat(p.sellingPrice ?? "0") || 0;
            const safeQty = Math.max(0, p.stockQuantity);
            const stockState =
              p.stockQuantity <= 0
                ? "Out of Stock"
                : p.stockQuantity <= p.lowStockThreshold
                ? "Low Stock"
                : "In Stock";

            return {
              sku: p.sku,
              product: p.name,
              category: p.categoryName || "Uncategorized",
              unit: p.unit,
              currentStock: p.stockQuantity,
              minStock: p.lowStockThreshold,
              stockState,
              costValuation: Math.round(safeQty * cost * 100) / 100,
              retailValuation: Math.round(safeQty * retail * 100) / 100,
            };
          });
          break;
        }

        case "low_stock": {
          columns = [
            { key: "sku", label: "SKU", align: "left", format: "text" },
            { key: "product", label: "Product Name", align: "left", format: "text" },
            { key: "category", label: "Category", align: "left", format: "text" },
            { key: "unit", label: "Unit", align: "left", format: "text" },
            { key: "currentStock", label: "Current Stock", align: "right", format: "number" },
            { key: "minStock", label: "Min Threshold", align: "right", format: "number" },
            { key: "shortageQty", label: "Recommended Reorder", align: "right", format: "number" },
            { key: "restockCost", label: "Est. Restock Cost", align: "right", format: "currency" },
          ];

          rows = lowStockProducts
            .sort((a, b) => a.stockQuantity - b.stockQuantity)
            .map((p) => {
              const cost = Number.parseFloat(p.costPrice ?? "0") || 0;
              const targetLevel = Math.max(p.lowStockThreshold * 2, 10);
              const shortageQty = Math.max(1, targetLevel - p.stockQuantity);
              return {
                sku: p.sku,
                product: p.name,
                category: p.categoryName || "Uncategorized",
                unit: p.unit,
                currentStock: p.stockQuantity,
                minStock: p.lowStockThreshold,
                shortageQty,
                restockCost: Math.round(shortageQty * cost * 100) / 100,
              };
            });
          break;
        }

        case "customer_outstanding": {
          columns = [
            { key: "code", label: "Code", align: "left", format: "text" },
            { key: "customer", label: "Customer", align: "left", format: "text" },
            { key: "shopName", label: "Shop Name", align: "left", format: "text" },
            { key: "phone", label: "Phone", align: "left", format: "text" },
            { key: "city", label: "City", align: "left", format: "text" },
            { key: "salesman", label: "Salesman", align: "left", format: "text" },
            { key: "openingBalance", label: "Opening Bal.", align: "right", format: "currency" },
            { key: "totalPurchases", label: "Period Purchases", align: "right", format: "currency" },
            { key: "outstandingBalance", label: "Outstanding Bal.", align: "right", format: "currency" },
          ];

          rows = filteredDirectoryCustomers
            .filter(
              (c) =>
                (Number.parseFloat(c.currentBalance ?? "0") || 0) !== 0 ||
                customerAggMap.has(c.id)
            )
            .map((c) => ({
              code: c.code,
              customer: c.name,
              shopName: c.shopName || "—",
              phone: c.phone || "—",
              city: c.cityName || "Unassigned",
              salesman: c.salesmanName || "Unassigned",
              openingBalance: Number.parseFloat(c.openingBalance ?? "0") || 0,
              totalPurchases: customerAggMap.get(c.id)?.sales ?? 0,
              outstandingBalance:
                Number.parseFloat(c.currentBalance ?? "0") || 0,
            }));
          break;
        }
      }

      const meta = REPORT_CATALOG[reportType];

      return {
        reportType,
        reportTitle: meta.title,
        reportSubtitle: meta.subtitle,
        generatedAt: new Date().toISOString(),
        appliedFilters: {
          startDate,
          endDate,
          cityId: params?.cityId ?? "all",
          salesmanId: params?.salesmanId ?? "all",
          customerId: params?.customerId ?? "all",
          categoryId: params?.categoryId ?? "all",
          productId: params?.productId ?? "all",
          status: statusFilter,
        },
        kpis: {
          totalRevenue,
          totalOrders: effectiveOrders.length,
          activeOrders,
          pendingOrders,
          cancelledOrRejectedOrders,
          totalUnitsSold,
          totalDiscounts,
          averageOrderValue,
          totalOutstandingReceivables,
          totalInventoryCostValue,
          totalInventoryRetailValue,
          lowStockItemsCount: lowStockProducts.length,
        },
        columns,
        rows,
        analytics: {
          salesTrend,
          topProducts,
          topCustomers,
          salesmanPerformance,
          cityPerformance,
        },
      };
    });
  },
};

export { lte };
