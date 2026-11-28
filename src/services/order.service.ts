import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  cities,
  customers,
  inventoryMovements,
  orderItems,
  orders,
  products,
  salesmen,
  type OrderItemPriceType,
  type OrderStatus,
  type PaymentStatus,
} from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import type { VerifiedSalesmanSession } from "./salesman-auth.service";
import { settingsService } from "./settings.service";
import {
  calculateOrderTotals,
  formatCentsFixed,
  fromCents,
  toCents,
  type OverallDiscountMode,
} from "@/lib/order-calculations";
import {
  buildPaginatedResult,
  executeDbOperation,
  normalizePagination,
  withTransaction,
  type DbTransaction,
  type PaginatedResult,
} from "./base.service";

export interface OrderLineItemDTO {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  sku: string;
  barcodeSnapshot: string | null;
  categoryNameSnapshot: string | null;
  imageUrlSnapshot: string | null;
  unit: string;
  priceType: OrderItemPriceType;
  wholesalePriceSnapshot: number;
  retailPriceSnapshot: number;
  availableStock: number | null;
  quantity: number;
  unitPrice: number;
  lineGross: number;
  discountAmount: number;
  lineTotal: number;
  notes: string | null;
  stockDeducted: number;
}

export interface OrderListItemDTO {
  id: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  shopName: string | null;
  customerPhone: string | null;
  cityId: number | null;
  cityName: string | null;
  salesmanId: number | null;
  salesmanName: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdByRole: string;
  itemCount: number;
  totalUnits: number;
  itemsGrossTotal: number;
  itemDiscountTotal: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  additionalCharges: number;
  totalAmount: number;
  notes: string | null;
  internalNotes: string | null;
  rejectionReason: string | null;
  orderDate: string;
  statusUpdatedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetailsDTO extends OrderListItemDTO {
  customerAddress: string | null;
  customerCode: string | null;
  customerType: string | null;
  paidAmount: number;
  approvedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  items: OrderLineItemDTO[];
}

export interface OrdersSummaryMetrics {
  totalOrders: number;
  todaysOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  processingOrders: number;
  dispatchedOrders: number;
  deliveredOrders: number;
  completedOrders: number;
  rejectedOrders: number;
  cancelledOrders: number;
  totalSalesVolume: number;
  todaysSalesVolume: number;
  lastSyncedAt: string;
}

export interface OrderListResponse extends PaginatedResult<OrderListItemDTO> {
  summary: OrdersSummaryMetrics;
}

export interface OrderListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  orderNumber?: string;
  status?: "all" | OrderStatus;
  paymentStatus?: "all" | PaymentStatus;
  cityId?: string;
  salesmanId?: string;
  customerId?: string;
  dateFrom?: string;
  dateTo?: string;
  onlyToday?: boolean;
  createdByRole?: "all" | "salesman" | "admin";
}

export interface SalesmanTeamActivityItem {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  isActive: boolean;
  totalOrders: number;
  todaysOrders: number;
  submittedOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  processingOrders: number;
  dispatchedOrders: number;
  deliveredOrders: number;
  rejectedOrCancelledOrders: number;
  totalSales: number;
  todaysSales: number;
  averageOrderValue: number;
  fulfillmentRate: number;
  approvalRate: number;
  lastOrderAt: string | null;
}

export interface TeamOrderActivitySummary {
  teamTotals: {
    totalSalesmen: number;
    activeSalesmen: number;
    totalTeamOrders: number;
    todaysTeamOrders: number;
    submittedFieldOrders: number;
    pendingTeamOrders: number;
    totalTeamSales: number;
    todaysTeamSales: number;
    lastSyncedAt: string;
  };
  salesmen: SalesmanTeamActivityItem[];
}

export interface OrderItemSaveInput {
  existingOrderItemId?: number | null;
  productId?: number | null;
  // Fallback snapshots for reopened orders whose underlying product was deleted
  productName?: string;
  sku?: string;
  barcodeSnapshot?: string | null;
  categoryNameSnapshot?: string | null;
  imageUrlSnapshot?: string | null;
  unit?: string;
  priceType?: OrderItemPriceType;
  wholesalePriceSnapshot?: number | string;
  retailPriceSnapshot?: number | string;
  quantity: number | string;
  unitPrice: number | string;
  discountAmount?: number | string;
  notes?: string | null;
}

export interface SaveOrderInput {
  customerId: number;
  cityId?: number | null;
  salesmanId?: number | null;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  overallDiscountValue?: number | string;
  overallDiscountMode?: OverallDiscountMode;
  additionalCharges?: number | string;
  taxPercent?: number | string;
  taxInclusive?: boolean;
  notes?: string | null;
  internalNotes?: string | null;
  rejectionReason?: string | null;
  idempotencyKey?: string | null;
  createdByRole?: "admin" | "salesman";
  orderDate?: string | null;
  items: OrderItemSaveInput[];
}

export const VALID_ORDER_STATUSES: readonly OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "dispatched",
  "delivered",
  "completed",
  "rejected",
  "cancelled",
];

const VALID_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  "unpaid",
  "partial",
  "paid",
];

export function isVoidOrderStatus(status: OrderStatus): boolean {
  return status === "cancelled" || status === "rejected";
}

function isDeliveredOrCompletedStatus(status: OrderStatus): boolean {
  return status === "delivered" || status === "completed";
}

function computeReceivableCents(params: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalCents: number;
  paidCents: number;
}): number {
  if (isVoidOrderStatus(params.status) || params.paymentStatus === "paid") {
    return 0;
  }
  return Math.max(0, params.totalCents - params.paidCents);
}

async function generateUniqueOrderNumber(
  tx: DbTransaction,
  customPrefix?: string
): Promise<string> {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const datePart = `${y}${m}${d}`;
  const prefix = customPrefix?.trim() || APP_CONFIG.orders.numberPrefix;

  const maxRow = await tx
    .select({ maxId: sql<number>`coalesce(max(${orders.id}), 0)::int` })
    .from(orders);

  let seq = Number(maxRow[0]?.maxId ?? 0) + 1001;

  while (true) {
    const candidate = `${prefix}${datePart}-${seq}`;
    const existing = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.orderNumber, candidate))
      .limit(1);

    if (existing.length === 0) {
      return candidate;
    }
    seq += 1;
  }
}

async function resolvePartySnapshots(
  tx: DbTransaction,
  input: {
    customerId: number;
    cityId?: number | null;
    salesmanId?: number | null;
  }
) {
  if (!Number.isInteger(input.customerId) || input.customerId <= 0) {
    throw new ValidationError("Please select a customer for this order.", {
      customerId: "Customer is required.",
    });
  }

  const custRows = await tx
    .select({
      id: customers.id,
      name: customers.name,
      shopName: customers.businessName,
      phone: customers.phone,
      address: customers.address,
      cityId: customers.cityId,
      salesmanId: customers.salesmanId,
      currentBalance: customers.currentBalance,
    })
    .from(customers)
    .where(eq(customers.id, input.customerId))
    .limit(1);

  const customer = custRows[0];
  if (!customer) {
    throw new ValidationError("Selected customer was not found.", {
      customerId: "Customer does not exist.",
    });
  }

  let resolvedCityId: number | null =
    input.cityId !== undefined
      ? input.cityId && Number(input.cityId) > 0
        ? Number(input.cityId)
        : null
      : customer.cityId;

  let cityNameSnapshot: string | null = null;
  if (resolvedCityId) {
    const cityRows = await tx
      .select({ id: cities.id, name: cities.name })
      .from(cities)
      .where(eq(cities.id, resolvedCityId))
      .limit(1);
    if (!cityRows[0]) {
      throw new ValidationError("Selected city does not exist.", {
        cityId: "Invalid city selected.",
      });
    }
    resolvedCityId = cityRows[0].id;
    cityNameSnapshot = cityRows[0].name;
  }

  let resolvedSalesmanId: number | null =
    input.salesmanId !== undefined
      ? input.salesmanId && Number(input.salesmanId) > 0
        ? Number(input.salesmanId)
        : null
      : customer.salesmanId;

  let salesmanNameSnapshot: string | null = null;
  if (resolvedSalesmanId) {
    const repRows = await tx
      .select({ id: salesmen.id, name: salesmen.name })
      .from(salesmen)
      .where(eq(salesmen.id, resolvedSalesmanId))
      .limit(1);
    if (!repRows[0]) {
      throw new ValidationError("Selected salesman does not exist.", {
        salesmanId: "Invalid salesman selected.",
      });
    }
    resolvedSalesmanId = repRows[0].id;
    salesmanNameSnapshot = repRows[0].name;
  }

  return {
    customer,
    cityId: resolvedCityId,
    cityNameSnapshot,
    salesmanId: resolvedSalesmanId,
    salesmanNameSnapshot,
  };
}

function validateAndNormalizeOrderInputs(input: SaveOrderInput) {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ValidationError(
      "Please add at least one product to the order cart.",
      { items: "Order must contain at least one product." }
    );
  }

  for (let i = 0; i < input.items.length; i += 1) {
    const item = input.items[i];
    const qty =
      typeof item.quantity === "string"
        ? Number.parseInt(item.quantity, 10)
        : Math.trunc(Number(item.quantity ?? 0));

    if (!Number.isFinite(qty) || qty <= 0) {
      throw new ValidationError(
        `Item #${i + 1} must have a quantity of at least 1.`,
        { items: "All product quantities must be 1 or greater." }
      );
    }

    const priceNum =
      typeof item.unitPrice === "string"
        ? Number.parseFloat(item.unitPrice)
        : Number(item.unitPrice ?? 0);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      throw new ValidationError(
        `Item #${i + 1} has an invalid unit price.`,
        { items: "Unit price cannot be negative." }
      );
    }
  }

  const status: OrderStatus =
    input.status && VALID_ORDER_STATUSES.includes(input.status)
      ? input.status
      : "pending";

  const paymentStatus: PaymentStatus =
    input.paymentStatus && VALID_PAYMENT_STATUSES.includes(input.paymentStatus)
      ? input.paymentStatus
      : "unpaid";

  const calc = calculateOrderTotals({
    items: input.items.map((it) => ({
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discountAmount: it.discountAmount ?? 0,
    })),
    overallDiscountValue: input.overallDiscountValue ?? 0,
    overallDiscountMode: input.overallDiscountMode ?? "fixed",
    additionalCharges: input.additionalCharges ?? 0,
    taxPercent: input.taxPercent ?? 0,
    taxInclusive: input.taxInclusive ?? false,
  });

  return {
    status,
    paymentStatus,
    calc,
  };
}

export const orderService = {
  async listOrders(params?: OrderListParams): Promise<OrderListResponse> {
    return executeDbOperation("orderService.listOrders", async () => {
      const { page, pageSize, offset, search } = normalizePagination(params);
      const conditions = [];

      const now = new Date();
      const startOfTodayIso = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        0,
        0,
        0,
        0
      ).toISOString();

      if (params?.onlyToday) {
        conditions.push(
          sql`${orders.orderDate} >= ${startOfTodayIso}::timestamptz`
        );
      }

      if (params?.dateFrom && params.dateFrom.trim()) {
        const fromStr = params.dateFrom.trim();
        const fromDate = fromStr.includes("T")
          ? new Date(fromStr)
          : new Date(`${fromStr}T00:00:00.000Z`);
        if (!Number.isNaN(fromDate.getTime())) {
          conditions.push(
            sql`${orders.orderDate} >= ${fromDate.toISOString()}::timestamptz`
          );
        }
      }

      if (params?.dateTo && params.dateTo.trim()) {
        const toStr = params.dateTo.trim();
        const toDate = toStr.includes("T")
          ? new Date(toStr)
          : new Date(`${toStr}T23:59:59.999Z`);
        if (!Number.isNaN(toDate.getTime())) {
          conditions.push(
            sql`${orders.orderDate} <= ${toDate.toISOString()}::timestamptz`
          );
        }
      }

      if (params?.orderNumber && params.orderNumber.trim()) {
        const ordPattern = `%${params.orderNumber.trim()}%`;
        conditions.push(ilike(orders.orderNumber, ordPattern));
      }

      if (params?.status && params.status !== "all") {
        if (params.status === "delivered" || params.status === "completed") {
          conditions.push(inArray(orders.status, ["delivered", "completed"]));
        } else {
          conditions.push(eq(orders.status, params.status));
        }
      }

      if (params?.paymentStatus && params.paymentStatus !== "all") {
        conditions.push(eq(orders.paymentStatus, params.paymentStatus));
      }

      if (params?.createdByRole && params.createdByRole !== "all") {
        conditions.push(eq(orders.createdByRole, params.createdByRole));
      }

      if (params?.cityId && params.cityId !== "all") {
        if (params.cityId === "unassigned") {
          conditions.push(
            sql`coalesce(${orders.cityId}, ${customers.cityId}) is null`
          );
        } else {
          const parsedCity = Number.parseInt(params.cityId, 10);
          if (Number.isInteger(parsedCity) && parsedCity > 0) {
            conditions.push(
              sql`coalesce(${orders.cityId}, ${customers.cityId}) = ${parsedCity}`
            );
          }
        }
      }

      if (params?.salesmanId && params.salesmanId !== "all") {
        if (
          params.salesmanId === "unassigned" ||
          params.salesmanId === "direct"
        ) {
          conditions.push(sql`${orders.salesmanId} is null`);
        } else {
          const parsedSalesman = Number.parseInt(params.salesmanId, 10);
          if (Number.isInteger(parsedSalesman) && parsedSalesman > 0) {
            conditions.push(eq(orders.salesmanId, parsedSalesman));
          }
        }
      }

      if (params?.customerId && params.customerId !== "all") {
        const parsedCustomer = Number.parseInt(params.customerId, 10);
        if (Number.isInteger(parsedCustomer) && parsedCustomer > 0) {
          conditions.push(eq(orders.customerId, parsedCustomer));
        }
      }

      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(orders.orderNumber, pattern),
            ilike(orders.customerNameSnapshot, pattern),
            ilike(customers.name, pattern),
            ilike(orders.shopNameSnapshot, pattern),
            ilike(customers.businessName, pattern),
            ilike(orders.customerPhoneSnapshot, pattern),
            ilike(customers.phone, pattern),
            ilike(orders.salesmanNameSnapshot, pattern),
            ilike(salesmen.name, pattern)
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, totalRows, summaryRows] = await Promise.all([
        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerId: orders.customerId,
            customerName: sql<string>`coalesce(${orders.customerNameSnapshot}, ${customers.name})`,
            shopName: sql<string | null>`coalesce(${orders.shopNameSnapshot}, ${customers.businessName})`,
            customerPhone: sql<string | null>`coalesce(${orders.customerPhoneSnapshot}, ${customers.phone})`,
            cityId: sql<number | null>`coalesce(${orders.cityId}, ${customers.cityId})`,
            cityName: sql<string | null>`coalesce(${orders.cityNameSnapshot}, ${cities.name})`,
            salesmanId: orders.salesmanId,
            salesmanName: sql<string | null>`coalesce(${orders.salesmanNameSnapshot}, ${salesmen.name})`,
            status: orders.status,
            paymentStatus: orders.paymentStatus,
            createdByRole: orders.createdByRole,
            itemsGrossTotal: orders.itemsGrossTotal,
            itemDiscountTotal: orders.itemDiscountTotal,
            subtotal: orders.subtotal,
            discountAmount: orders.discountAmount,
            taxAmount: orders.taxAmount,
            additionalCharges: orders.additionalCharges,
            totalAmount: orders.totalAmount,
            notes: orders.notes,
            internalNotes: orders.internalNotes,
            rejectionReason: orders.rejectionReason,
            orderDate: orders.orderDate,
            statusUpdatedAt: orders.statusUpdatedAt,
            createdAt: orders.createdAt,
            updatedAt: orders.updatedAt,
            itemCount: sql<number>`(
              SELECT count(*)::int FROM order_items oi WHERE oi.order_id = "orders"."id"
            )`,
            totalUnits: sql<number>`(
              SELECT coalesce(sum(oi.quantity), 0)::int FROM order_items oi WHERE oi.order_id = "orders"."id"
            )`,
          })
          .from(orders)
          .innerJoin(customers, eq(orders.customerId, customers.id))
          .leftJoin(
            cities,
            sql`${cities.id} = coalesce(${orders.cityId}, ${customers.cityId})`
          )
          .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
          .where(whereClause)
          .orderBy(desc(orders.orderDate), desc(orders.id))
          .limit(pageSize)
          .offset(offset),

        db
          .select({ total: sql<number>`count(*)::int` })
          .from(orders)
          .innerJoin(customers, eq(orders.customerId, customers.id))
          .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
          .where(whereClause),

        db
          .select({
            totalOrders: sql<number>`count(*)::int`,
            todaysOrders: sql<number>`count(*) filter (where ${orders.orderDate} >= ${startOfTodayIso}::timestamptz)::int`,
            pendingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending')::int`,
            confirmedOrders: sql<number>`count(*) filter (where ${orders.status} = 'confirmed')::int`,
            processingOrders: sql<number>`count(*) filter (where ${orders.status} = 'processing')::int`,
            dispatchedOrders: sql<number>`count(*) filter (where ${orders.status} = 'dispatched')::int`,
            deliveredOrders: sql<number>`count(*) filter (where ${orders.status} in ('delivered', 'completed'))::int`,
            rejectedOrders: sql<number>`count(*) filter (where ${orders.status} = 'rejected')::int`,
            cancelledOrders: sql<number>`count(*) filter (where ${orders.status} = 'cancelled')::int`,
            totalSalesVolume: sql<string>`coalesce(sum(case when ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
            todaysSalesVolume: sql<string>`coalesce(sum(case when ${orders.orderDate} >= ${startOfTodayIso}::timestamptz and ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
          })
          .from(orders),
      ]);

      const items: OrderListItemDTO[] = rows.map((r) => ({
        id: r.id,
        orderNumber: r.orderNumber,
        customerId: r.customerId,
        customerName: r.customerName,
        shopName: r.shopName ?? null,
        customerPhone: r.customerPhone ?? null,
        cityId: r.cityId ?? null,
        cityName: r.cityName ?? null,
        salesmanId: r.salesmanId ?? null,
        salesmanName: r.salesmanName ?? null,
        status: r.status,
        paymentStatus: r.paymentStatus,
        createdByRole: r.createdByRole ?? "admin",
        itemCount: Number(r.itemCount ?? 0),
        totalUnits: Number(r.totalUnits ?? 0),
        itemsGrossTotal: Number.parseFloat(r.itemsGrossTotal ?? "0") || 0,
        itemDiscountTotal: Number.parseFloat(r.itemDiscountTotal ?? "0") || 0,
        subtotal: Number.parseFloat(r.subtotal ?? "0") || 0,
        discountAmount: Number.parseFloat(r.discountAmount ?? "0") || 0,
        taxAmount: Number.parseFloat(r.taxAmount ?? "0") || 0,
        additionalCharges: Number.parseFloat(r.additionalCharges ?? "0") || 0,
        totalAmount: Number.parseFloat(r.totalAmount ?? "0") || 0,
        notes: r.notes ?? null,
        internalNotes: r.internalNotes ?? null,
        rejectionReason: r.rejectionReason ?? null,
        orderDate: r.orderDate.toISOString(),
        statusUpdatedAt: (r.statusUpdatedAt ?? r.updatedAt).toISOString(),
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }));

      const total = Number(totalRows[0]?.total ?? 0);
      const paginated = buildPaginatedResult(items, total, page, pageSize);
      const stats = summaryRows[0];
      const deliveredCount = Number(stats?.deliveredOrders ?? 0);

      return {
        ...paginated,
        summary: {
          totalOrders: Number(stats?.totalOrders ?? 0),
          todaysOrders: Number(stats?.todaysOrders ?? 0),
          pendingOrders: Number(stats?.pendingOrders ?? 0),
          confirmedOrders: Number(stats?.confirmedOrders ?? 0),
          processingOrders: Number(stats?.processingOrders ?? 0),
          dispatchedOrders: Number(stats?.dispatchedOrders ?? 0),
          deliveredOrders: deliveredCount,
          completedOrders: deliveredCount,
          rejectedOrders: Number(stats?.rejectedOrders ?? 0),
          cancelledOrders: Number(stats?.cancelledOrders ?? 0),
          totalSalesVolume:
            Number.parseFloat(stats?.totalSalesVolume ?? "0") || 0,
          todaysSalesVolume:
            Number.parseFloat(stats?.todaysSalesVolume ?? "0") || 0,
          lastSyncedAt: new Date().toISOString(),
        },
      };
    });
  },

  async getOrderById(id: number): Promise<OrderDetailsDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid order ID.");
    }

    return executeDbOperation("orderService.getOrderById", async () => {
      const headerRows = await db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          customerId: orders.customerId,
          customerCode: customers.code,
          customerType: customers.customerType,
          customerName: sql<string>`coalesce(${orders.customerNameSnapshot}, ${customers.name})`,
          shopName: sql<string | null>`coalesce(${orders.shopNameSnapshot}, ${customers.businessName})`,
          customerPhone: sql<string | null>`coalesce(${orders.customerPhoneSnapshot}, ${customers.phone})`,
          customerAddress: sql<string | null>`coalesce(${orders.customerAddressSnapshot}, ${customers.address})`,
          cityId: sql<number | null>`coalesce(${orders.cityId}, ${customers.cityId})`,
          cityName: sql<string | null>`coalesce(${orders.cityNameSnapshot}, ${cities.name})`,
          salesmanId: orders.salesmanId,
          salesmanName: sql<string | null>`coalesce(${orders.salesmanNameSnapshot}, ${salesmen.name})`,
          status: orders.status,
          paymentStatus: orders.paymentStatus,
          createdByRole: orders.createdByRole,
          itemsGrossTotal: orders.itemsGrossTotal,
          itemDiscountTotal: orders.itemDiscountTotal,
          subtotal: orders.subtotal,
          discountAmount: orders.discountAmount,
          taxAmount: orders.taxAmount,
          additionalCharges: orders.additionalCharges,
          totalAmount: orders.totalAmount,
          paidAmount: orders.paidAmount,
          notes: orders.notes,
          internalNotes: orders.internalNotes,
          rejectionReason: orders.rejectionReason,
          orderDate: orders.orderDate,
          statusUpdatedAt: orders.statusUpdatedAt,
          approvedAt: orders.approvedAt,
          dispatchedAt: orders.dispatchedAt,
          deliveredAt: orders.deliveredAt,
          completedAt: orders.completedAt,
          createdAt: orders.createdAt,
          updatedAt: orders.updatedAt,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .leftJoin(
          cities,
          sql`${cities.id} = coalesce(${orders.cityId}, ${customers.cityId})`
        )
        .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
        .where(eq(orders.id, id))
        .limit(1);

      const header = headerRows[0];
      if (!header) {
        throw new NotFoundError("Order");
      }

      const itemRows = await db
        .select({
          id: orderItems.id,
          orderId: orderItems.orderId,
          productId: orderItems.productId,
          productName: orderItems.productName,
          sku: orderItems.sku,
          barcodeSnapshot: orderItems.barcodeSnapshot,
          categoryNameSnapshot: orderItems.categoryNameSnapshot,
          imageUrlSnapshot: orderItems.imageUrlSnapshot,
          unit: orderItems.unit,
          priceType: orderItems.priceType,
          wholesalePriceSnapshot: orderItems.wholesalePriceSnapshot,
          retailPriceSnapshot: orderItems.retailPriceSnapshot,
          quantity: orderItems.quantity,
          unitPrice: orderItems.unitPrice,
          lineGross: orderItems.lineGross,
          discountAmount: orderItems.discountAmount,
          lineTotal: orderItems.lineTotal,
          notes: orderItems.notes,
          stockDeducted: orderItems.stockDeducted,
          liveProductStock: products.stockQuantity,
        })
        .from(orderItems)
        .leftJoin(products, eq(orderItems.productId, products.id))
        .where(eq(orderItems.orderId, id))
        .orderBy(asc(orderItems.id));

      const mappedItems: OrderLineItemDTO[] = itemRows.map((row) => ({
        id: row.id,
        orderId: row.orderId,
        productId: row.productId ?? null,
        productName: row.productName,
        sku: row.sku,
        barcodeSnapshot: row.barcodeSnapshot ?? null,
        categoryNameSnapshot: row.categoryNameSnapshot ?? null,
        imageUrlSnapshot: row.imageUrlSnapshot ?? null,
        unit: row.unit,
        priceType: row.priceType,
        wholesalePriceSnapshot:
          Number.parseFloat(row.wholesalePriceSnapshot ?? "0") || 0,
        retailPriceSnapshot:
          Number.parseFloat(row.retailPriceSnapshot ?? "0") || 0,
        availableStock:
          row.liveProductStock !== null && row.liveProductStock !== undefined
            ? Number(row.liveProductStock) + Number(row.stockDeducted ?? 0)
            : null,
        quantity: Number(row.quantity),
        unitPrice: Number.parseFloat(row.unitPrice ?? "0") || 0,
        lineGross: Number.parseFloat(row.lineGross ?? "0") || 0,
        discountAmount: Number.parseFloat(row.discountAmount ?? "0") || 0,
        lineTotal: Number.parseFloat(row.lineTotal ?? "0") || 0,
        notes: row.notes ?? null,
        stockDeducted: Number(row.stockDeducted ?? 0),
      }));

      const totalUnits = mappedItems.reduce(
        (acc, curr) => acc + curr.quantity,
        0
      );

      return {
        id: header.id,
        orderNumber: header.orderNumber,
        customerId: header.customerId,
        customerCode: header.customerCode ?? null,
        customerType: header.customerType ?? null,
        customerName: header.customerName,
        shopName: header.shopName ?? null,
        customerPhone: header.customerPhone ?? null,
        customerAddress: header.customerAddress ?? null,
        cityId: header.cityId ?? null,
        cityName: header.cityName ?? null,
        salesmanId: header.salesmanId ?? null,
        salesmanName: header.salesmanName ?? null,
        status: header.status,
        paymentStatus: header.paymentStatus,
        createdByRole: header.createdByRole ?? "admin",
        itemCount: mappedItems.length,
        totalUnits,
        itemsGrossTotal: Number.parseFloat(header.itemsGrossTotal ?? "0") || 0,
        itemDiscountTotal:
          Number.parseFloat(header.itemDiscountTotal ?? "0") || 0,
        subtotal: Number.parseFloat(header.subtotal ?? "0") || 0,
        discountAmount: Number.parseFloat(header.discountAmount ?? "0") || 0,
        taxAmount: Number.parseFloat(header.taxAmount ?? "0") || 0,
        additionalCharges:
          Number.parseFloat(header.additionalCharges ?? "0") || 0,
        totalAmount: Number.parseFloat(header.totalAmount ?? "0") || 0,
        paidAmount: Number.parseFloat(header.paidAmount ?? "0") || 0,
        notes: header.notes ?? null,
        internalNotes: header.internalNotes ?? null,
        rejectionReason: header.rejectionReason ?? null,
        orderDate: header.orderDate.toISOString(),
        statusUpdatedAt: (
          header.statusUpdatedAt ?? header.updatedAt
        ).toISOString(),
        approvedAt: header.approvedAt ? header.approvedAt.toISOString() : null,
        dispatchedAt: header.dispatchedAt
          ? header.dispatchedAt.toISOString()
          : null,
        deliveredAt: header.deliveredAt
          ? header.deliveredAt.toISOString()
          : null,
        completedAt: header.completedAt
          ? header.completedAt.toISOString()
          : null,
        createdAt: header.createdAt.toISOString(),
        updatedAt: header.updatedAt.toISOString(),
        items: mappedItems,
      };
    });
  },

  async createOrder(input: SaveOrderInput): Promise<OrderDetailsDTO> {
    const cleanIdemKey = input.idempotencyKey?.trim()
      ? input.idempotencyKey.trim().slice(0, 80)
      : null;

    if (cleanIdemKey) {
      const existingByKey = await executeDbOperation(
        "orderService.checkCreateOrderIdempotency",
        async () => {
          const rows = await db
            .select({ id: orders.id })
            .from(orders)
            .where(eq(orders.idempotencyKey, cleanIdemKey))
            .limit(1);
          return rows[0] ?? null;
        }
      );
      if (existingByKey) {
        return this.getOrderById(existingByKey.id);
      }
    }

    const sysSettings = await settingsService.getSettings();
    const resolvedTaxPct =
      input.taxPercent !== undefined
        ? input.taxPercent
        : sysSettings.tax.enableTax
        ? sysSettings.tax.defaultTaxPercent
        : 0;
    const resolvedTaxInc =
      input.taxInclusive !== undefined
        ? input.taxInclusive
        : sysSettings.tax.taxInclusivePricing;

    const { status, paymentStatus, calc } = validateAndNormalizeOrderInputs({
      ...input,
      taxPercent: resolvedTaxPct,
      taxInclusive: resolvedTaxInc,
    });

    const createdId = await withTransaction(
      "orderService.createOrder",
      async (tx) => {
        const party = await resolvePartySnapshots(tx, {
          customerId: Number(input.customerId),
          cityId: input.cityId,
          salesmanId: input.salesmanId,
        });

        const productIds = Array.from(
          new Set(
            input.items
              .map((i) => (i.productId ? Number(i.productId) : null))
              .filter((pid): pid is number => Boolean(pid && pid > 0))
          )
        );

        const productRows =
          productIds.length > 0
            ? await tx
                .select({
                  id: products.id,
                  name: products.name,
                  sku: products.sku,
                  barcode: products.barcode,
                  imageUrl: products.imageUrl,
                  unit: products.unit,
                  wholesalePrice: products.wholesalePrice,
                  sellingPrice: products.sellingPrice,
                  stockQuantity: products.stockQuantity,
                  categoryName: categories.name,
                })
                .from(products)
                .leftJoin(categories, eq(products.categoryId, categories.id))
                .where(inArray(products.id, productIds))
            : [];

        const productMap = new Map(productRows.map((p) => [p.id, p]));
        // Track live running stock in case the same product appears in multiple lines
        const runningStockMap = new Map(
          productRows.map((p) => [p.id, Number(p.stockQuantity ?? 0)])
        );

        for (let idx = 0; idx < input.items.length; idx += 1) {
          const rawItem = input.items[idx];
          const pid = rawItem.productId ? Number(rawItem.productId) : null;
          if (!pid || !productMap.has(pid)) {
            throw new ValidationError(
              `Product at row #${idx + 1} could not be found in the catalog.`,
              { items: "Invalid product in order cart." }
            );
          }
        }

        const orderNumber = await generateUniqueOrderNumber(
          tx,
          sysSettings.order.orderNumberPrefix
        );
        const orderDate = input.orderDate
          ? new Date(input.orderDate)
          : new Date();
        const safeOrderDate = Number.isNaN(orderDate.getTime())
          ? new Date()
          : orderDate;

        const paidAmountCents =
          paymentStatus === "paid" ? toCents(calc.grandTotal) : 0;

        const [insertedOrder] = await tx
          .insert(orders)
          .values({
            orderNumber,
            customerId: party.customer.id,
            salesmanId: party.salesmanId,
            cityId: party.cityId,
            customerNameSnapshot: party.customer.name,
            shopNameSnapshot: party.customer.shopName ?? null,
            customerPhoneSnapshot: party.customer.phone ?? null,
            customerAddressSnapshot: party.customer.address ?? null,
            cityNameSnapshot: party.cityNameSnapshot,
            salesmanNameSnapshot: party.salesmanNameSnapshot,
            status,
            paymentStatus,
            itemsGrossTotal: calc.itemsGrossTotal.toFixed(2),
            itemDiscountTotal: calc.itemDiscountTotal.toFixed(2),
            subtotal: calc.subtotal.toFixed(2),
            discountAmount: calc.overallDiscountAmount.toFixed(2),
            additionalCharges: calc.additionalCharges.toFixed(2),
            taxAmount: calc.taxAmount.toFixed(2),
            totalAmount: calc.grandTotal.toFixed(2),
            paidAmount: formatCentsFixed(paidAmountCents),
            notes: input.notes?.trim() ? input.notes.trim() : null,
            internalNotes: input.internalNotes?.trim()
              ? input.internalNotes.trim()
              : null,
            rejectionReason: input.rejectionReason?.trim()
              ? input.rejectionReason.trim()
              : null,
            idempotencyKey: cleanIdemKey,
            createdByRole: input.createdByRole ?? "admin",
            orderDate: safeOrderDate,
            statusUpdatedAt: new Date(),
            approvedAt:
              status === "confirmed" ||
              status === "processing" ||
              status === "dispatched" ||
              isDeliveredOrCompletedStatus(status)
                ? new Date()
                : null,
            dispatchedAt:
              status === "dispatched" || isDeliveredOrCompletedStatus(status)
                ? new Date()
                : null,
            deliveredAt: isDeliveredOrCompletedStatus(status)
              ? new Date()
              : null,
            completedAt: isDeliveredOrCompletedStatus(status)
              ? new Date()
              : null,
          })
          .returning({ id: orders.id });

        for (let idx = 0; idx < input.items.length; idx += 1) {
          const rawItem = input.items[idx];
          const calcLine = calc.lines[idx];
          const pid = Number(rawItem.productId);
          const prod = productMap.get(pid)!;

          let deducted = 0;
          if (
            !isVoidOrderStatus(status) &&
            sysSettings.stock.autoDeductStockOnOrder
          ) {
            const prevStock = runningStockMap.get(pid) ?? 0;
            deducted = Math.min(Math.max(0, prevStock), calcLine.quantity);
            if (deducted > 0) {
              const nextStock = prevStock - deducted;
              runningStockMap.set(pid, nextStock);

              await tx
                .update(products)
                .set({
                  stockQuantity: nextStock,
                  updatedAt: new Date(),
                })
                .where(eq(products.id, pid));

              await tx.insert(inventoryMovements).values({
                productId: pid,
                movementType: "order",
                quantityChange: -deducted,
                previousStock: prevStock,
                newStock: nextStock,
                referenceId: orderNumber,
                notes: `Stock allocated for order ${orderNumber}`,
              });
            }
          }

          const priceType: OrderItemPriceType =
            rawItem.priceType === "wholesale" || rawItem.priceType === "custom"
              ? rawItem.priceType
              : "retail";

          await tx.insert(orderItems).values({
            orderId: insertedOrder.id,
            productId: pid,
            productName: prod.name,
            sku: prod.sku,
            barcodeSnapshot: prod.barcode ?? null,
            categoryNameSnapshot: prod.categoryName ?? null,
            imageUrlSnapshot: prod.imageUrl ?? null,
            unit: prod.unit,
            priceType,
            wholesalePriceSnapshot: prod.wholesalePrice,
            retailPriceSnapshot: prod.sellingPrice,
            quantity: calcLine.quantity,
            unitPrice: calcLine.unitPrice.toFixed(2),
            lineGross: calcLine.lineGross.toFixed(2),
            discountAmount: calcLine.discountAmount.toFixed(2),
            lineTotal: calcLine.lineTotal.toFixed(2),
            notes: rawItem.notes?.trim() ? rawItem.notes.trim() : null,
            stockDeducted: deducted,
          });
        }

        // Update customer's live Outstanding Balance
        const receivableCents = computeReceivableCents({
          status,
          paymentStatus,
          totalCents: toCents(calc.grandTotal),
          paidCents: paidAmountCents,
        });

        if (receivableCents > 0) {
          const currentBalCents = toCents(party.customer.currentBalance);
          const nextBal = fromCents(currentBalCents + receivableCents).toFixed(
            2
          );
          await tx
            .update(customers)
            .set({
              currentBalance: nextBal,
              updatedAt: new Date(),
            })
            .where(eq(customers.id, party.customer.id));
        }

        return insertedOrder.id;
      }
    );

    return this.getOrderById(createdId);
  },

  async createSalesmanOrder(
    verifiedSession: VerifiedSalesmanSession,
    input: SaveOrderInput
  ): Promise<{ order: OrderDetailsDTO; duplicatePrevented: boolean }> {
    const authSalesman = verifiedSession.salesman;
    const perms = verifiedSession.permissions;

    // 1. Block client-side impersonation attempts
    if (
      input.salesmanId !== undefined &&
      input.salesmanId !== null &&
      Number(input.salesmanId) !== authSalesman.id
    ) {
      throw new ForbiddenError(
        `Salesman identity mismatch: Authenticated as "${authSalesman.name}" (${authSalesman.code}). Impersonating another salesman is prohibited.`,
        "SALESMAN_IMPERSONATION_BLOCKED",
        { salesmanId: "Cannot submit orders on behalf of another salesman." }
      );
    }

    const cleanIdempotencyKey = input.idempotencyKey?.trim()
      ? input.idempotencyKey.trim().slice(0, 80)
      : null;

    // 2. Check idempotency key first to gracefully prevent accidental double-tap duplicates
    if (cleanIdempotencyKey) {
      const existingByKey = await executeDbOperation(
        "orderService.checkSalesmanIdempotency",
        async () => {
          const rows = await db
            .select({ id: orders.id, salesmanId: orders.salesmanId })
            .from(orders)
            .where(eq(orders.idempotencyKey, cleanIdempotencyKey))
            .limit(1);
          return rows[0] ?? null;
        }
      );

      if (existingByKey) {
        if (existingByKey.salesmanId !== authSalesman.id) {
          throw new ConflictError(
            "Duplicate submission token conflict.",
            "IDEMPOTENCY_CONFLICT"
          );
        }
        const existingOrder = await this.getOrderById(existingByKey.id);
        return { order: existingOrder, duplicatePrevented: true };
      }
    }

    // 3. Validate basic structure & exact totals (including active tax settings)
    const sysSettings = await settingsService.getSettings();
    const { calc } = validateAndNormalizeOrderInputs({
      ...input,
      status: perms.defaultOrderStatus,
      paymentStatus: input.paymentStatus ?? "unpaid",
      taxPercent: sysSettings.tax.enableTax
        ? sysSettings.tax.defaultTaxPercent
        : 0,
      taxInclusive: sysSettings.tax.taxInclusivePricing,
    });

    // 4. Validate City Permission
    let targetCityId: number | null = authSalesman.cityId;
    if (input.cityId !== undefined && input.cityId !== null && Number(input.cityId) > 0) {
      const requestedCityId = Number(input.cityId);
      if (
        !perms.effectiveAllowCitySelection &&
        authSalesman.cityId !== null &&
        requestedCityId !== authSalesman.cityId
      ) {
        throw new ForbiddenError(
          `Territory restriction: You are assigned to "${authSalesman.cityName || "your city"}" and are not authorized to select another city.`,
          "UNAUTHORIZED_CITY_SELECTION",
          { cityId: "City selection outside assigned territory is not permitted." }
        );
      }
      targetCityId = requestedCityId;
    }

    // 5. Validate Customer, Products, Prices, Discounts & Stock inside an atomic transaction
    await executeDbOperation("orderService.validateSalesmanOrderRules", async () => {
      // Customer validation
      if (!Number.isInteger(Number(input.customerId)) || Number(input.customerId) <= 0) {
        throw new ValidationError("Please select a valid customer.", {
          customerId: "Customer is required.",
        });
      }

      const custRows = await db
        .select({
          id: customers.id,
          name: customers.name,
          cityId: customers.cityId,
          isActive: customers.isActive,
        })
        .from(customers)
        .where(eq(customers.id, Number(input.customerId)))
        .limit(1);

      const cust = custRows[0];
      if (!cust) {
        throw new ValidationError("Selected customer does not exist.", {
          customerId: "Customer not found.",
        });
      }
      if (!cust.isActive) {
        throw new ValidationError(
          `Customer "${cust.name}" is inactive and cannot receive new orders.`,
          { customerId: "Customer is inactive." }
        );
      }

      if (
        !perms.effectiveAllowCitySelection &&
        authSalesman.cityId !== null &&
        cust.cityId !== null &&
        cust.cityId !== authSalesman.cityId
      ) {
        throw new ForbiddenError(
          `Customer "${cust.name}" belongs to another city territory outside your assigned city.`,
          "UNAUTHORIZED_CUSTOMER_TERRITORY",
          { customerId: "Customer belongs to an unauthorized city." }
        );
      }

      if (targetCityId === null && cust.cityId !== null) {
        targetCityId = cust.cityId;
      }

      // Check rapid accidental duplicate submission within 10 seconds (even without idempotencyKey)
      const tenSecondsAgoIso = new Date(Date.now() - 10_000).toISOString();
      const recentDuplicate = await db
        .select({ id: orders.id, orderNumber: orders.orderNumber })
        .from(orders)
        .where(
          and(
            eq(orders.salesmanId, authSalesman.id),
            eq(orders.customerId, cust.id),
            eq(orders.totalAmount, calc.grandTotal.toFixed(2)),
            sql`${orders.createdAt} >= ${tenSecondsAgoIso}::timestamptz`
          )
        )
        .limit(1);

      if (recentDuplicate[0]) {
        throw new ConflictError(
          `Duplicate submission prevented: Order ${recentDuplicate[0].orderNumber} for "${cust.name}" (${calc.grandTotal.toFixed(2)}) was just submitted seconds ago.`,
          "DUPLICATE_ORDER_SUBMISSION"
        );
      }

      // Product, Price, Item-Discount & Stock Validation
      const productIds = Array.from(
        new Set(
          input.items
            .map((i) => (i.productId ? Number(i.productId) : null))
            .filter((pid): pid is number => Boolean(pid && pid > 0))
        )
      );

      const prodRows =
        productIds.length > 0
          ? await db
              .select({
                id: products.id,
                name: products.name,
                sku: products.sku,
                unit: products.unit,
                wholesalePrice: products.wholesalePrice,
                sellingPrice: products.sellingPrice,
                stockQuantity: products.stockQuantity,
                isActive: products.isActive,
              })
              .from(products)
              .where(inArray(products.id, productIds))
          : [];

      const prodMap = new Map(prodRows.map((p) => [p.id, p]));
      const requestedQtyByProduct = new Map<number, number>();

      for (let idx = 0; idx < input.items.length; idx += 1) {
        const rawItem = input.items[idx];
        const lineCalc = calc.lines[idx];
        const pid = rawItem.productId ? Number(rawItem.productId) : null;
        const prod = pid ? prodMap.get(pid) : undefined;

        if (!prod) {
          throw new ValidationError(
            `Product at line #${idx + 1} does not exist in the catalog.`,
            { items: "Unknown product selected." }
          );
        }

        if (!prod.isActive) {
          throw new ValidationError(
            `Product "${prod.name}" (${prod.sku}) is currently inactive.`,
            { items: `"${prod.name}" is inactive.` }
          );
        }

        // Accumulate total requested units per product across all lines
        requestedQtyByProduct.set(
          prod.id,
          (requestedQtyByProduct.get(prod.id) ?? 0) + lineCalc.quantity
        );

        // Price verification against catalog Wholesale / Retail prices unless custom price is allowed
        const submittedPriceCents = toCents(lineCalc.unitPrice);
        const wholesaleCents = toCents(prod.wholesalePrice);
        const retailCents = toCents(prod.sellingPrice);

        if (!perms.allowCustomPrice) {
          const matchesWholesale = submittedPriceCents === wholesaleCents;
          const matchesRetail = submittedPriceCents === retailCents;
          if (!matchesWholesale && !matchesRetail) {
            throw new ForbiddenError(
              `Unauthorized unit price on "${prod.name}": Salesmen must use catalog Wholesale ($${prod.wholesalePrice}) or Retail ($${prod.sellingPrice}) prices.`,
              "UNAUTHORIZED_PRICE_OVERRIDE",
              { items: `Custom price not permitted for "${prod.name}".` }
            );
          }
        }

        // Product-level (Item) Discount Authorization Check
        const itemDiscCents = toCents(lineCalc.discountAmount);
        if (itemDiscCents > 0) {
          if (!perms.allowItemDiscount || perms.effectiveMaxItemDiscountPercent <= 0) {
            throw new ForbiddenError(
              `Unauthorized discount on "${prod.name}": Product-level discounts are disabled by Owner/Admin.`,
              "UNAUTHORIZED_ITEM_DISCOUNT",
              { items: "Product-level discounts are not permitted." }
            );
          }

          const lineGrossCents = toCents(lineCalc.lineGross);
          const maxItemDiscCents = Math.round(
            (lineGrossCents * perms.effectiveMaxItemDiscountPercent) / 100
          );

          if (itemDiscCents > maxItemDiscCents) {
            throw new ForbiddenError(
              `Discount on "${prod.name}" ($${lineCalc.discountAmount.toFixed(2)}) exceeds your authorized ${perms.effectiveMaxItemDiscountPercent}% limit (max $${fromCents(maxItemDiscCents).toFixed(2)}).`,
              "ITEM_DISCOUNT_LIMIT_EXCEEDED",
              {
                items: `Max ${perms.effectiveMaxItemDiscountPercent}% discount allowed on "${prod.name}".`,
              }
            );
          }
        }
      }

      // Stock limit enforcement where configured by Owner/Admin
      if (perms.enforceStockLimit) {
        for (const [pid, totalRequested] of requestedQtyByProduct.entries()) {
          const prod = prodMap.get(pid)!;
          if (totalRequested > prod.stockQuantity) {
            throw new ValidationError(
              `Insufficient stock for "${prod.name}" (${prod.sku}): requested ${totalRequested} ${prod.unit}, available ${prod.stockQuantity} ${prod.unit}.`,
              {
                stock: `Insufficient stock for "${prod.name}" (Available: ${prod.stockQuantity} ${prod.unit}).`,
              }
            );
          }
        }
      }

      // Order-level Discount Authorization Check
      const orderDiscCents = toCents(calc.overallDiscountAmount);
      if (orderDiscCents > 0) {
        if (!perms.allowOrderDiscount || perms.effectiveMaxOrderDiscountPercent <= 0) {
          throw new ForbiddenError(
            "Unauthorized order discount: Order-level discounts are disabled by Owner/Admin.",
            "UNAUTHORIZED_ORDER_DISCOUNT",
            { overallDiscount: "Order-level discounts are not permitted." }
          );
        }

        const subtotalCents = toCents(calc.subtotal);
        const maxByPctCents = Math.round(
          (subtotalCents * perms.effectiveMaxOrderDiscountPercent) / 100
        );
        const maxByAmtCents = toCents(perms.maxOrderDiscountAmount);
        const effectiveCapCents =
          maxByAmtCents > 0 ? Math.min(maxByPctCents, maxByAmtCents) : maxByPctCents;

        if (orderDiscCents > effectiveCapCents) {
          throw new ForbiddenError(
            `Order discount ($${calc.overallDiscountAmount.toFixed(2)}) exceeds your authorized limit of ${perms.effectiveMaxOrderDiscountPercent}% (max $${fromCents(effectiveCapCents).toFixed(2)}).`,
            "ORDER_DISCOUNT_LIMIT_EXCEEDED",
            {
              overallDiscount: `Order discount exceeds max allowed ($${fromCents(effectiveCapCents).toFixed(2)}).`,
            }
          );
        }
      }
    });

    // 6. Delegate persistence to atomic createOrder with strictly bound salesman identity & policy status
    const savedOrder = await this.createOrder({
      customerId: Number(input.customerId),
      cityId: targetCityId,
      salesmanId: authSalesman.id,
      status: perms.defaultOrderStatus,
      paymentStatus: "unpaid",
      overallDiscountValue: input.overallDiscountValue ?? 0,
      overallDiscountMode: input.overallDiscountMode ?? "fixed",
      additionalCharges: input.additionalCharges ?? 0,
      notes: input.notes ?? null,
      idempotencyKey: cleanIdempotencyKey,
      createdByRole: "salesman",
      items: input.items,
    });

    return { order: savedOrder, duplicatePrevented: false };
  },

  async updateOrder(id: number, input: SaveOrderInput): Promise<OrderDetailsDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid order ID.");
    }

    const sysSettings = await settingsService.getSettings();
    const resolvedTaxPct =
      input.taxPercent !== undefined
        ? input.taxPercent
        : sysSettings.tax.enableTax
        ? sysSettings.tax.defaultTaxPercent
        : 0;
    const resolvedTaxInc =
      input.taxInclusive !== undefined
        ? input.taxInclusive
        : sysSettings.tax.taxInclusivePricing;

    const { status, paymentStatus, calc } = validateAndNormalizeOrderInputs({
      ...input,
      taxPercent: resolvedTaxPct,
      taxInclusive: resolvedTaxInc,
    });

    await withTransaction("orderService.updateOrder", async (tx) => {
      const existingOrderRows = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);

      const existingOrder = existingOrderRows[0];
      if (!existingOrder) {
        throw new NotFoundError("Order");
      }

      const existingItems = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, id))
        .orderBy(asc(orderItems.id));

      const existingItemById = new Map(existingItems.map((it) => [it.id, it]));

      // 1. Restore previously deducted stock on products that still exist
      for (const oldItem of existingItems) {
        if (oldItem.productId && oldItem.stockDeducted > 0) {
          const prodRows = await tx
            .select({
              id: products.id,
              stockQuantity: products.stockQuantity,
            })
            .from(products)
            .where(eq(products.id, oldItem.productId))
            .limit(1);

          if (prodRows[0]) {
            const prevStock = Number(prodRows[0].stockQuantity ?? 0);
            const restoredStock = prevStock + Number(oldItem.stockDeducted);
            await tx
              .update(products)
              .set({
                stockQuantity: restoredStock,
                updatedAt: new Date(),
              })
              .where(eq(products.id, oldItem.productId));

            await tx.insert(inventoryMovements).values({
              productId: oldItem.productId,
              movementType: "adjustment",
              quantityChange: Number(oldItem.stockDeducted),
              previousStock: prevStock,
              newStock: restoredStock,
              referenceId: existingOrder.orderNumber,
              notes: `Stock restored during edit of order ${existingOrder.orderNumber}`,
            });
          }
        }
      }

      // 2. Reverse old order's receivable impact on the old customer
      const oldReceivableCents = computeReceivableCents({
        status: existingOrder.status,
        paymentStatus: existingOrder.paymentStatus,
        totalCents: toCents(existingOrder.totalAmount),
        paidCents: toCents(existingOrder.paidAmount),
      });

      if (oldReceivableCents > 0) {
        const oldCustRows = await tx
          .select({
            id: customers.id,
            currentBalance: customers.currentBalance,
          })
          .from(customers)
          .where(eq(customers.id, existingOrder.customerId))
          .limit(1);

        if (oldCustRows[0]) {
          const oldCustBalCents = toCents(oldCustRows[0].currentBalance);
          await tx
            .update(customers)
            .set({
              currentBalance: formatCentsFixed(
                oldCustBalCents - oldReceivableCents
              ),
              updatedAt: new Date(),
            })
            .where(eq(customers.id, existingOrder.customerId));
        }
      }

      // 3. Resolve updated customer, city & salesman snapshots
      const party = await resolvePartySnapshots(tx, {
        customerId: Number(input.customerId),
        cityId: input.cityId,
        salesmanId: input.salesmanId,
      });

      // 4. Load live product rows for all valid productIds in the updated cart
      const productIds = Array.from(
        new Set(
          input.items
            .map((i) => (i.productId ? Number(i.productId) : null))
            .filter((pid): pid is number => Boolean(pid && pid > 0))
        )
      );

      const productRows =
        productIds.length > 0
          ? await tx
              .select({
                id: products.id,
                name: products.name,
                sku: products.sku,
                barcode: products.barcode,
                imageUrl: products.imageUrl,
                unit: products.unit,
                wholesalePrice: products.wholesalePrice,
                sellingPrice: products.sellingPrice,
                stockQuantity: products.stockQuantity,
                categoryName: categories.name,
              })
              .from(products)
              .leftJoin(categories, eq(products.categoryId, categories.id))
              .where(inArray(products.id, productIds))
          : [];

      const productMap = new Map(productRows.map((p) => [p.id, p]));
      const runningStockMap = new Map(
        productRows.map((p) => [p.id, Number(p.stockQuantity ?? 0)])
      );

      // Validate every item either matches a live product OR preserves a snapshot from existingOrderItemId
      for (let idx = 0; idx < input.items.length; idx += 1) {
        const rawItem = input.items[idx];
        const pid = rawItem.productId ? Number(rawItem.productId) : null;
        const oldSnap = rawItem.existingOrderItemId
          ? existingItemById.get(Number(rawItem.existingOrderItemId))
          : undefined;

        if ((!pid || !productMap.has(pid)) && !oldSnap && !rawItem.productName) {
          throw new ValidationError(
            `Item #${idx + 1} could not be resolved in the product catalog.`,
            { items: "Invalid product in order cart." }
          );
        }
      }

      const paidAmountCents =
        paymentStatus === "paid"
          ? toCents(calc.grandTotal)
          : paymentStatus === "unpaid"
          ? 0
          : Math.min(toCents(calc.grandTotal), toCents(existingOrder.paidAmount));

      const nowTs = new Date();
      const statusChanged = status !== existingOrder.status;

      // 5. Update Order Header in-place (preserving ID and orderNumber)
      await tx
        .update(orders)
        .set({
          customerId: party.customer.id,
          salesmanId: party.salesmanId,
          cityId: party.cityId,
          customerNameSnapshot: party.customer.name,
          shopNameSnapshot: party.customer.shopName ?? null,
          customerPhoneSnapshot: party.customer.phone ?? null,
          customerAddressSnapshot: party.customer.address ?? null,
          cityNameSnapshot: party.cityNameSnapshot,
          salesmanNameSnapshot: party.salesmanNameSnapshot,
          status,
          paymentStatus,
          itemsGrossTotal: calc.itemsGrossTotal.toFixed(2),
          itemDiscountTotal: calc.itemDiscountTotal.toFixed(2),
          subtotal: calc.subtotal.toFixed(2),
          discountAmount: calc.overallDiscountAmount.toFixed(2),
          taxAmount: calc.taxAmount.toFixed(2),
          additionalCharges: calc.additionalCharges.toFixed(2),
          totalAmount: calc.grandTotal.toFixed(2),
          paidAmount: formatCentsFixed(paidAmountCents),
          notes: input.notes?.trim() ? input.notes.trim() : null,
          internalNotes:
            input.internalNotes !== undefined
              ? input.internalNotes?.trim() || null
              : existingOrder.internalNotes,
          rejectionReason:
            input.rejectionReason !== undefined
              ? input.rejectionReason?.trim() || null
              : isVoidOrderStatus(status)
              ? existingOrder.rejectionReason
              : null,
          statusUpdatedAt: statusChanged
            ? nowTs
            : existingOrder.statusUpdatedAt ?? nowTs,
          approvedAt:
            status === "confirmed" ||
            status === "processing" ||
            status === "dispatched" ||
            isDeliveredOrCompletedStatus(status)
              ? existingOrder.approvedAt ?? nowTs
              : isVoidOrderStatus(status)
              ? null
              : existingOrder.approvedAt,
          dispatchedAt:
            status === "dispatched" || isDeliveredOrCompletedStatus(status)
              ? existingOrder.dispatchedAt ?? nowTs
              : isVoidOrderStatus(status)
              ? null
              : existingOrder.dispatchedAt,
          deliveredAt: isDeliveredOrCompletedStatus(status)
            ? existingOrder.deliveredAt ?? nowTs
            : null,
          completedAt: isDeliveredOrCompletedStatus(status)
            ? existingOrder.completedAt ?? nowTs
            : null,
          updatedAt: nowTs,
        })
        .where(eq(orders.id, id));

      // 6. Replace order_items atomically inside the same transaction so zero items are ever lost
      await tx.delete(orderItems).where(eq(orderItems.orderId, id));

      for (let idx = 0; idx < input.items.length; idx += 1) {
        const rawItem = input.items[idx];
        const calcLine = calc.lines[idx];
        const pid = rawItem.productId ? Number(rawItem.productId) : null;
        const liveProd = pid ? productMap.get(pid) : undefined;
        const oldSnap = rawItem.existingOrderItemId
          ? existingItemById.get(Number(rawItem.existingOrderItemId))
          : undefined;

        // If this item already existed on the order, preserve its historical product snapshots;
        // if it is newly added, capture the live product's current snapshots.
        const snapshotName =
          oldSnap?.productName ??
          liveProd?.name ??
          rawItem.productName?.trim() ??
          "Product";
        const snapshotSku =
          oldSnap?.sku ?? liveProd?.sku ?? rawItem.sku?.trim() ?? "N/A";
        const snapshotBarcode =
          oldSnap !== undefined
            ? oldSnap.barcodeSnapshot
            : liveProd?.barcode ?? rawItem.barcodeSnapshot ?? null;
        const snapshotCategory =
          oldSnap !== undefined
            ? oldSnap.categoryNameSnapshot
            : liveProd?.categoryName ?? rawItem.categoryNameSnapshot ?? null;
        const snapshotImage =
          oldSnap !== undefined
            ? oldSnap.imageUrlSnapshot
            : liveProd?.imageUrl ?? rawItem.imageUrlSnapshot ?? null;
        const snapshotUnit =
          oldSnap?.unit ?? liveProd?.unit ?? rawItem.unit ?? "Piece";
        const snapshotWholesale =
          oldSnap?.wholesalePriceSnapshot ??
          liveProd?.wholesalePrice ??
          (rawItem.wholesalePriceSnapshot !== undefined
            ? Number(rawItem.wholesalePriceSnapshot).toFixed(2)
            : "0.00");
        const snapshotRetail =
          oldSnap?.retailPriceSnapshot ??
          liveProd?.sellingPrice ??
          (rawItem.retailPriceSnapshot !== undefined
            ? Number(rawItem.retailPriceSnapshot).toFixed(2)
            : "0.00");

        let deducted = 0;
        const resolvedProductId = liveProd ? liveProd.id : null;

        if (
          !isVoidOrderStatus(status) &&
          sysSettings.stock.autoDeductStockOnOrder &&
          resolvedProductId
        ) {
          const prevStock = runningStockMap.get(resolvedProductId) ?? 0;
          deducted = Math.min(Math.max(0, prevStock), calcLine.quantity);
          if (deducted > 0) {
            const nextStock = prevStock - deducted;
            runningStockMap.set(resolvedProductId, nextStock);

            await tx
              .update(products)
              .set({
                stockQuantity: nextStock,
                updatedAt: new Date(),
              })
              .where(eq(products.id, resolvedProductId));

            await tx.insert(inventoryMovements).values({
              productId: resolvedProductId,
              movementType: "order",
              quantityChange: -deducted,
              previousStock: prevStock,
              newStock: nextStock,
              referenceId: existingOrder.orderNumber,
              notes: `Stock allocated on updated order ${existingOrder.orderNumber}`,
            });
          }
        }

        const priceType: OrderItemPriceType =
          rawItem.priceType === "wholesale" || rawItem.priceType === "custom"
            ? rawItem.priceType
            : oldSnap?.priceType ?? "retail";

        await tx.insert(orderItems).values({
          orderId: id,
          productId: resolvedProductId,
          productName: snapshotName,
          sku: snapshotSku,
          barcodeSnapshot: snapshotBarcode,
          categoryNameSnapshot: snapshotCategory,
          imageUrlSnapshot: snapshotImage,
          unit: snapshotUnit,
          priceType,
          wholesalePriceSnapshot: snapshotWholesale,
          retailPriceSnapshot: snapshotRetail,
          quantity: calcLine.quantity,
          unitPrice: calcLine.unitPrice.toFixed(2),
          lineGross: calcLine.lineGross.toFixed(2),
          discountAmount: calcLine.discountAmount.toFixed(2),
          lineTotal: calcLine.lineTotal.toFixed(2),
          notes: rawItem.notes?.trim() ? rawItem.notes.trim() : null,
          stockDeducted: deducted,
        });
      }

      // 7. Apply updated receivable impact to the target customer's balance
      const newReceivableCents = computeReceivableCents({
        status,
        paymentStatus,
        totalCents: toCents(calc.grandTotal),
        paidCents: paidAmountCents,
      });

      if (newReceivableCents > 0) {
        const latestCustRows = await tx
          .select({
            id: customers.id,
            currentBalance: customers.currentBalance,
          })
          .from(customers)
          .where(eq(customers.id, party.customer.id))
          .limit(1);

        if (latestCustRows[0]) {
          const baseBalCents = toCents(latestCustRows[0].currentBalance);
          await tx
            .update(customers)
            .set({
              currentBalance: formatCentsFixed(baseBalCents + newReceivableCents),
              updatedAt: new Date(),
            })
            .where(eq(customers.id, party.customer.id));
        }
      }
    });

    return this.getOrderById(id);
  },

  async deleteOrder(
    id: number
  ): Promise<{ deletedId: number; orderNumber: string }> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid order ID.");
    }

    return withTransaction("orderService.deleteOrder", async (tx) => {
      const existingOrderRows = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);

      const existingOrder = existingOrderRows[0];
      if (!existingOrder) {
        throw new NotFoundError("Order");
      }

      const existingItems = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, id));

      for (const oldItem of existingItems) {
        if (oldItem.productId && oldItem.stockDeducted > 0) {
          const prodRows = await tx
            .select({
              id: products.id,
              stockQuantity: products.stockQuantity,
            })
            .from(products)
            .where(eq(products.id, oldItem.productId))
            .limit(1);

          if (prodRows[0]) {
            const prevStock = Number(prodRows[0].stockQuantity ?? 0);
            const restoredStock = prevStock + Number(oldItem.stockDeducted);
            await tx
              .update(products)
              .set({
                stockQuantity: restoredStock,
                updatedAt: new Date(),
              })
              .where(eq(products.id, oldItem.productId));

            await tx.insert(inventoryMovements).values({
              productId: oldItem.productId,
              movementType: "adjustment",
              quantityChange: Number(oldItem.stockDeducted),
              previousStock: prevStock,
              newStock: restoredStock,
              referenceId: existingOrder.orderNumber,
              notes: `Stock restored on deletion of order ${existingOrder.orderNumber}`,
            });
          }
        }
      }

      const oldReceivableCents = computeReceivableCents({
        status: existingOrder.status,
        paymentStatus: existingOrder.paymentStatus,
        totalCents: toCents(existingOrder.totalAmount),
        paidCents: toCents(existingOrder.paidAmount),
      });

      if (oldReceivableCents > 0) {
        const custRows = await tx
          .select({
            id: customers.id,
            currentBalance: customers.currentBalance,
          })
          .from(customers)
          .where(eq(customers.id, existingOrder.customerId))
          .limit(1);

        if (custRows[0]) {
          const balCents = toCents(custRows[0].currentBalance);
          await tx
            .update(customers)
            .set({
              currentBalance: formatCentsFixed(balCents - oldReceivableCents),
              updatedAt: new Date(),
            })
            .where(eq(customers.id, existingOrder.customerId));
        }
      }

      await tx.delete(orders).where(eq(orders.id, id));
      return {
        deletedId: id,
        orderNumber: existingOrder.orderNumber,
      };
    });
  },

  async transitionOrderStatus(
    id: number,
    input: {
      status: OrderStatus;
      paymentStatus?: PaymentStatus;
      rejectionReason?: string | null;
      internalNotes?: string | null;
    }
  ): Promise<OrderDetailsDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid order ID.");
    }
    if (!input.status || !VALID_ORDER_STATUSES.includes(input.status)) {
      throw new ValidationError("Invalid target order status specified.", {
        status: "Unsupported order status.",
      });
    }

    const nextStatus = input.status;

    await withTransaction("orderService.transitionOrderStatus", async (tx) => {
      const existingRows = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);

      const existingOrder = existingRows[0];
      if (!existingOrder) {
        throw new NotFoundError("Order");
      }

      const nextPaymentStatus: PaymentStatus =
        input.paymentStatus && VALID_PAYMENT_STATUSES.includes(input.paymentStatus)
          ? input.paymentStatus
          : existingOrder.paymentStatus;

      const wasVoid = isVoidOrderStatus(existingOrder.status);
      const willBeVoid = isVoidOrderStatus(nextStatus);

      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, id))
        .orderBy(asc(orderItems.id));

      // Reconcile Stock when crossing active <-> rejected/cancelled boundary
      if (!wasVoid && willBeVoid) {
        for (const item of items) {
          if (item.productId && item.stockDeducted > 0) {
            const prodRows = await tx
              .select({
                id: products.id,
                stockQuantity: products.stockQuantity,
              })
              .from(products)
              .where(eq(products.id, item.productId))
              .limit(1);

            if (prodRows[0]) {
              const prevStock = Number(prodRows[0].stockQuantity ?? 0);
              const restored = prevStock + Number(item.stockDeducted);
              await tx
                .update(products)
                .set({ stockQuantity: restored, updatedAt: new Date() })
                .where(eq(products.id, item.productId));

              await tx.insert(inventoryMovements).values({
                productId: item.productId,
                movementType: "adjustment",
                quantityChange: Number(item.stockDeducted),
                previousStock: prevStock,
                newStock: restored,
                referenceId: existingOrder.orderNumber,
                notes: `Stock restored after order ${existingOrder.orderNumber} marked ${nextStatus}`,
              });
            }

            await tx
              .update(orderItems)
              .set({ stockDeducted: 0 })
              .where(eq(orderItems.id, item.id));
          }
        }
      } else if (wasVoid && !willBeVoid) {
        for (const item of items) {
          if (item.productId) {
            const prodRows = await tx
              .select({
                id: products.id,
                stockQuantity: products.stockQuantity,
              })
              .from(products)
              .where(eq(products.id, item.productId))
              .limit(1);

            if (prodRows[0]) {
              const prevStock = Number(prodRows[0].stockQuantity ?? 0);
              const deducted = Math.min(
                Math.max(0, prevStock),
                Number(item.quantity)
              );
              if (deducted > 0) {
                const nextStock = prevStock - deducted;
                await tx
                  .update(products)
                  .set({ stockQuantity: nextStock, updatedAt: new Date() })
                  .where(eq(products.id, item.productId));

                await tx.insert(inventoryMovements).values({
                  productId: item.productId,
                  movementType: "order",
                  quantityChange: -deducted,
                  previousStock: prevStock,
                  newStock: nextStock,
                  referenceId: existingOrder.orderNumber,
                  notes: `Stock allocated upon reactivating order ${existingOrder.orderNumber} (${nextStatus})`,
                });

                await tx
                  .update(orderItems)
                  .set({ stockDeducted: deducted })
                  .where(eq(orderItems.id, item.id));
              }
            }
          }
        }
      }

      // Reconcile Customer Receivable Balance
      const totalCents = toCents(existingOrder.totalAmount);
      const oldPaidCents = toCents(existingOrder.paidAmount);
      const nextPaidCents =
        nextPaymentStatus === "paid"
          ? totalCents
          : nextPaymentStatus === "unpaid"
          ? 0
          : oldPaidCents;

      const oldReceivableCents = computeReceivableCents({
        status: existingOrder.status,
        paymentStatus: existingOrder.paymentStatus,
        totalCents,
        paidCents: oldPaidCents,
      });

      const nextReceivableCents = computeReceivableCents({
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        totalCents,
        paidCents: nextPaidCents,
      });

      const receivableDeltaCents = nextReceivableCents - oldReceivableCents;
      if (receivableDeltaCents !== 0) {
        const custRows = await tx
          .select({
            id: customers.id,
            currentBalance: customers.currentBalance,
          })
          .from(customers)
          .where(eq(customers.id, existingOrder.customerId))
          .limit(1);

        if (custRows[0]) {
          const currentBalCents = toCents(custRows[0].currentBalance);
          await tx
            .update(customers)
            .set({
              currentBalance: formatCentsFixed(
                currentBalCents + receivableDeltaCents
              ),
              updatedAt: new Date(),
            })
            .where(eq(customers.id, existingOrder.customerId));
        }
      }

      const nowTs = new Date();
      await tx
        .update(orders)
        .set({
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          paidAmount: formatCentsFixed(nextPaidCents),
          rejectionReason:
            input.rejectionReason !== undefined
              ? input.rejectionReason?.trim() || null
              : willBeVoid
              ? existingOrder.rejectionReason
              : null,
          internalNotes:
            input.internalNotes !== undefined
              ? input.internalNotes?.trim() || null
              : existingOrder.internalNotes,
          statusUpdatedAt: nowTs,
          approvedAt:
            nextStatus === "confirmed" ||
            nextStatus === "processing" ||
            nextStatus === "dispatched" ||
            isDeliveredOrCompletedStatus(nextStatus)
              ? existingOrder.approvedAt ?? nowTs
              : willBeVoid
              ? null
              : existingOrder.approvedAt,
          dispatchedAt:
            nextStatus === "dispatched" ||
            isDeliveredOrCompletedStatus(nextStatus)
              ? existingOrder.dispatchedAt ?? nowTs
              : willBeVoid
              ? null
              : existingOrder.dispatchedAt,
          deliveredAt: isDeliveredOrCompletedStatus(nextStatus)
            ? existingOrder.deliveredAt ?? nowTs
            : null,
          completedAt: isDeliveredOrCompletedStatus(nextStatus)
            ? existingOrder.completedAt ?? nowTs
            : null,
          updatedAt: nowTs,
        })
        .where(eq(orders.id, id));
    });

    return this.getOrderById(id);
  },

  async updateInternalNotes(
    id: number,
    internalNotes: string | null
  ): Promise<OrderDetailsDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid order ID.");
    }

    await executeDbOperation("orderService.updateInternalNotes", async () => {
      const existing = await db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);

      if (!existing[0]) {
        throw new NotFoundError("Order");
      }

      await db
        .update(orders)
        .set({
          internalNotes: internalNotes?.trim() ? internalNotes.trim() : null,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id));
    });

    return this.getOrderById(id);
  },

  async duplicateOrder(
    sourceOrderId: number,
    options?: { idempotencyKey?: string | null }
  ): Promise<OrderDetailsDTO> {
    const source = await this.getOrderById(sourceOrderId);

    const cleanIdemKey = options?.idempotencyKey?.trim()
      ? options.idempotencyKey.trim().slice(0, 80)
      : null;

    if (cleanIdemKey) {
      const existingByKey = await executeDbOperation(
        "orderService.checkDuplicateOrderIdempotency",
        async () => {
          const rows = await db
            .select({ id: orders.id })
            .from(orders)
            .where(eq(orders.idempotencyKey, cleanIdemKey))
            .limit(1);
          return rows[0] ?? null;
        }
      );
      if (existingByKey) {
        return this.getOrderById(existingByKey.id);
      }
    }

    const sysSettings = await settingsService.getSettings();

    const clonedOrderId = await withTransaction(
      "orderService.duplicateOrder",
      async (tx) => {
        const party = await resolvePartySnapshots(tx, {
          customerId: source.customerId,
          cityId: source.cityId,
          salesmanId: source.salesmanId,
        });

        const productIds = Array.from(
          new Set(
            source.items
              .map((it) => it.productId)
              .filter((pid): pid is number => Boolean(pid && pid > 0))
          )
        );

        const productRows =
          productIds.length > 0
            ? await tx
                .select({
                  id: products.id,
                  stockQuantity: products.stockQuantity,
                })
                .from(products)
                .where(inArray(products.id, productIds))
            : [];

        const runningStockMap = new Map(
          productRows.map((p) => [p.id, Number(p.stockQuantity ?? 0)])
        );

        const newOrderNumber = await generateUniqueOrderNumber(
          tx,
          sysSettings.order.orderNumberPrefix
        );
        const nowTs = new Date();

        const [inserted] = await tx
          .insert(orders)
          .values({
            orderNumber: newOrderNumber,
            customerId: party.customer.id,
            salesmanId: party.salesmanId,
            cityId: party.cityId,
            customerNameSnapshot: party.customer.name,
            shopNameSnapshot: party.customer.shopName ?? null,
            customerPhoneSnapshot: party.customer.phone ?? null,
            customerAddressSnapshot: party.customer.address ?? null,
            cityNameSnapshot: party.cityNameSnapshot,
            salesmanNameSnapshot: party.salesmanNameSnapshot,
            status: "pending",
            paymentStatus: "unpaid",
            itemsGrossTotal: source.itemsGrossTotal.toFixed(2),
            itemDiscountTotal: source.itemDiscountTotal.toFixed(2),
            subtotal: source.subtotal.toFixed(2),
            discountAmount: source.discountAmount.toFixed(2),
            additionalCharges: source.additionalCharges.toFixed(2),
            taxAmount: source.taxAmount.toFixed(2),
            totalAmount: source.totalAmount.toFixed(2),
            paidAmount: "0.00",
            notes: source.notes,
            internalNotes: `Duplicated from ${source.orderNumber}${
              source.internalNotes ? `\n${source.internalNotes}` : ""
            }`,
            idempotencyKey: cleanIdemKey,
            createdByRole: "admin",
            orderDate: nowTs,
            statusUpdatedAt: nowTs,
          })
          .returning({ id: orders.id });

        for (const item of source.items) {
          let deducted = 0;
          const pid =
            item.productId && runningStockMap.has(item.productId)
              ? item.productId
              : null;

          if (pid) {
            const prevStock = runningStockMap.get(pid) ?? 0;
            deducted = Math.min(Math.max(0, prevStock), item.quantity);
            if (deducted > 0) {
              const nextStock = prevStock - deducted;
              runningStockMap.set(pid, nextStock);

              await tx
                .update(products)
                .set({ stockQuantity: nextStock, updatedAt: nowTs })
                .where(eq(products.id, pid));

              await tx.insert(inventoryMovements).values({
                productId: pid,
                movementType: "order",
                quantityChange: -deducted,
                previousStock: prevStock,
                newStock: nextStock,
                referenceId: newOrderNumber,
                notes: `Stock allocated for duplicated order ${newOrderNumber}`,
              });
            }
          }

          await tx.insert(orderItems).values({
            orderId: inserted.id,
            productId: pid,
            productName: item.productName,
            sku: item.sku,
            barcodeSnapshot: item.barcodeSnapshot,
            categoryNameSnapshot: item.categoryNameSnapshot,
            imageUrlSnapshot: item.imageUrlSnapshot,
            unit: item.unit,
            priceType: item.priceType,
            wholesalePriceSnapshot: item.wholesalePriceSnapshot.toFixed(2),
            retailPriceSnapshot: item.retailPriceSnapshot.toFixed(2),
            quantity: item.quantity,
            unitPrice: item.unitPrice.toFixed(2),
            lineGross: item.lineGross.toFixed(2),
            discountAmount: item.discountAmount.toFixed(2),
            lineTotal: item.lineTotal.toFixed(2),
            notes: item.notes,
            stockDeducted: deducted,
          });
        }

        // Apply receivable balance for the new pending unpaid order
        const receivableCents = toCents(source.totalAmount);
        if (receivableCents > 0) {
          const currentBalCents = toCents(party.customer.currentBalance);
          await tx
            .update(customers)
            .set({
              currentBalance: formatCentsFixed(
                currentBalCents + receivableCents
              ),
              updatedAt: nowTs,
            })
            .where(eq(customers.id, party.customer.id));
        }

        return inserted.id;
      }
    );

    return this.getOrderById(clonedOrderId);
  },

  async getTeamOrderActivity(): Promise<TeamOrderActivitySummary> {
    return executeDbOperation("orderService.getTeamOrderActivity", async () => {
      const now = new Date();
      const startOfTodayIso = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        0,
        0,
        0,
        0
      ).toISOString();

      const rows = await db
        .select({
          id: salesmen.id,
          code: salesmen.code,
          name: salesmen.name,
          phone: salesmen.phone,
          cityId: salesmen.cityId,
          cityName: cities.name,
          isActive: salesmen.isActive,
          totalOrders: sql<number>`(
            SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id"
          )`,
          todaysOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id"
              AND o.order_date >= ${startOfTodayIso}::timestamptz
          )`,
          submittedOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id"
              AND o.created_by_role = 'salesman'
          )`,
          pendingOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id" AND o.status = 'pending'
          )`,
          confirmedOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id" AND o.status = 'confirmed'
          )`,
          processingOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id" AND o.status = 'processing'
          )`,
          dispatchedOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id" AND o.status = 'dispatched'
          )`,
          deliveredOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id" AND o.status in ('delivered', 'completed')
          )`,
          rejectedOrCancelledOrders: sql<number>`(
            SELECT count(*)::int FROM orders o
            WHERE o.salesman_id = "salesmen"."id" AND o.status in ('rejected', 'cancelled')
          )`,
          totalSales: sql<string>`(
            SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
            FROM orders o
            WHERE o.salesman_id = "salesmen"."id"
          )`,
          todaysSales: sql<string>`(
            SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') and o.order_date >= ${startOfTodayIso}::timestamptz then o.total_amount else 0 end), 0)::text
            FROM orders o
            WHERE o.salesman_id = "salesmen"."id"
          )`,
          lastOrderAt: sql<Date | null>`(
            SELECT max(o.order_date) FROM orders o WHERE o.salesman_id = "salesmen"."id"
          )`,
        })
        .from(salesmen)
        .leftJoin(cities, eq(salesmen.cityId, cities.id))
        .orderBy(desc(salesmen.isActive), asc(salesmen.name));

      const mappedSalesmen: SalesmanTeamActivityItem[] = rows.map((r) => {
        const totalOrders = Number(r.totalOrders ?? 0);
        const deliveredOrders = Number(r.deliveredOrders ?? 0);
        const rejectedOrCancelledOrders = Number(
          r.rejectedOrCancelledOrders ?? 0
        );
        const activeOrdersCount = Math.max(
          0,
          totalOrders - rejectedOrCancelledOrders
        );
        const totalSales = Number.parseFloat(r.totalSales ?? "0") || 0;
        const todaysSales = Number.parseFloat(r.todaysSales ?? "0") || 0;
        const approvedCount =
          Number(r.confirmedOrders ?? 0) +
          Number(r.processingOrders ?? 0) +
          Number(r.dispatchedOrders ?? 0) +
          deliveredOrders;

        const fulfillmentRate =
          totalOrders > 0
            ? Math.round((deliveredOrders / totalOrders) * 100)
            : 0;
        const approvalRate =
          totalOrders > 0
            ? Math.round((approvedCount / totalOrders) * 100)
            : 0;
        const averageOrderValue =
          activeOrdersCount > 0 ? totalSales / activeOrdersCount : 0;

        let lastOrderIso: string | null = null;
        if (r.lastOrderAt) {
          const parsedDate =
            r.lastOrderAt instanceof Date
              ? r.lastOrderAt
              : new Date(String(r.lastOrderAt));
          if (!Number.isNaN(parsedDate.getTime())) {
            lastOrderIso = parsedDate.toISOString();
          }
        }

        return {
          id: r.id,
          code: r.code,
          name: r.name,
          phone: r.phone ?? null,
          cityId: r.cityId ?? null,
          cityName: r.cityName ?? null,
          isActive: r.isActive,
          totalOrders,
          todaysOrders: Number(r.todaysOrders ?? 0),
          submittedOrders: Number(r.submittedOrders ?? 0),
          pendingOrders: Number(r.pendingOrders ?? 0),
          confirmedOrders: Number(r.confirmedOrders ?? 0),
          processingOrders: Number(r.processingOrders ?? 0),
          dispatchedOrders: Number(r.dispatchedOrders ?? 0),
          deliveredOrders,
          rejectedOrCancelledOrders,
          totalSales,
          todaysSales,
          averageOrderValue,
          fulfillmentRate,
          approvalRate,
          lastOrderAt: lastOrderIso,
        };
      });

      const teamTotals = mappedSalesmen.reduce(
        (acc, rep) => {
          acc.totalTeamOrders += rep.totalOrders;
          acc.todaysTeamOrders += rep.todaysOrders;
          acc.submittedFieldOrders += rep.submittedOrders;
          acc.pendingTeamOrders += rep.pendingOrders;
          acc.totalTeamSales += rep.totalSales;
          acc.todaysTeamSales += rep.todaysSales;
          return acc;
        },
        {
          totalSalesmen: mappedSalesmen.length,
          activeSalesmen: mappedSalesmen.filter((s) => s.isActive).length,
          totalTeamOrders: 0,
          todaysTeamOrders: 0,
          submittedFieldOrders: 0,
          pendingTeamOrders: 0,
          totalTeamSales: 0,
          todaysTeamSales: 0,
          lastSyncedAt: new Date().toISOString(),
        }
      );

      return {
        teamTotals: {
          ...teamTotals,
          totalTeamSales: Math.round(teamTotals.totalTeamSales * 100) / 100,
          todaysTeamSales: Math.round(teamTotals.todaysTeamSales * 100) / 100,
        },
        salesmen: mappedSalesmen,
      };
    });
  },

  async getSalesmanOrderById(
    verifiedSession: VerifiedSalesmanSession,
    orderId: number
  ): Promise<OrderDetailsDTO> {
    const order = await this.getOrderById(orderId);
    if (order.salesmanId !== verifiedSession.salesman.id) {
      throw new ForbiddenError(
        "You can only inspect orders assigned to your Salesman account.",
        "SALESMAN_ORDER_FORBIDDEN"
      );
    }
    // Redact private Owner/Admin internalNotes when viewed by a Salesman
    return {
      ...order,
      internalNotes: null,
    };
  },

  async salesmanModifyOrderStatus(
    verifiedSession: VerifiedSalesmanSession,
    orderId: number,
    nextStatus: OrderStatus
  ): Promise<OrderDetailsDTO> {
    const order = await this.getOrderById(orderId);

    if (order.salesmanId !== verifiedSession.salesman.id) {
      throw new ForbiddenError(
        "You cannot modify an order belonging to another salesman.",
        "SALESMAN_ORDER_FORBIDDEN"
      );
    }

    if (!verifiedSession.permissions.allowSalesmanStatusModify) {
      throw new ForbiddenError(
        "Order status is controlled by Owner/Admin. Salesmen are not permitted to modify order status unless explicitly authorized.",
        "SALESMAN_STATUS_CHANGE_FORBIDDEN",
        { status: "Status modification requires Owner/Admin permission." }
      );
    }

    // Even when explicitly permitted by policy, finalized/rejected/cancelled Owner statuses remain locked
    if (
      isVoidOrderStatus(order.status) ||
      isDeliveredOrCompletedStatus(order.status)
    ) {
      throw new ForbiddenError(
        `Order ${order.orderNumber} is already ${order.status} and locked by Owner/Admin.`,
        "FINALIZED_ORDER_LOCKED"
      );
    }

    if (isVoidOrderStatus(nextStatus)) {
      throw new ForbiddenError(
        "Only Owner/Admin can reject or cancel submitted orders.",
        "SALESMAN_VOID_STATUS_FORBIDDEN"
      );
    }

    const updated = await this.transitionOrderStatus(orderId, {
      status: nextStatus,
    });
    return {
      ...updated,
      internalNotes: null,
    };
  },
};
