import { asc, eq, sql } from "drizzle-orm";
import * as XLSX from "xlsx";
import { db } from "@/db";
import {
  appSettings,
  categories,
  cities,
  customers,
  inventoryMovements,
  mediaAssets,
  orderItems,
  orders,
  products,
  salesmen,
  type InventoryMovementType,
  type OrderItemPriceType,
  type OrderStatus,
  type PaymentStatus,
} from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import { ValidationError } from "@/lib/errors";
import { slugify } from "@/lib/utils";
import { executeDbOperation, withTransaction } from "./base.service";

export interface OrderProBackupPayload {
  meta: {
    application: "OrderPro";
    formatVersion: "1.0";
    appVersion: string;
    exportedAt: string;
    counts: {
      settings: number;
      categories: number;
      cities: number;
      salesmen: number;
      customers: number;
      products: number;
      orders: number;
      orderItems: number;
      inventoryMovements: number;
      mediaAssets: number;
    };
  };
  data: {
    settings: Array<typeof appSettings.$inferSelect>;
    categories: Array<typeof categories.$inferSelect>;
    cities: Array<typeof cities.$inferSelect>;
    salesmen: Array<typeof salesmen.$inferSelect>;
    customers: Array<typeof customers.$inferSelect>;
    products: Array<typeof products.$inferSelect>;
    orders: Array<typeof orders.$inferSelect>;
    orderItems: Array<typeof orderItems.$inferSelect>;
    inventoryMovements: Array<typeof inventoryMovements.$inferSelect>;
    mediaAssets: Array<typeof mediaAssets.$inferSelect>;
  };
}

export interface BackupRestoreResult {
  restoredAt: string;
  summary: {
    settingsUpserted: number;
    categoriesInserted: number;
    categoriesUpdated: number;
    citiesInserted: number;
    citiesUpdated: number;
    salesmenInserted: number;
    salesmenUpdated: number;
    customersInserted: number;
    customersUpdated: number;
    productsInserted: number;
    productsUpdated: number;
    ordersInserted: number;
    ordersUpdated: number;
    orderItemsInserted: number;
    mediaRestored: number;
  };
}

function toSafeDate(val: unknown, fallback = new Date()): Date {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return val;
  if (typeof val === "string" || typeof val === "number") {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return fallback;
}

function toOptionalDate(val: unknown): Date | null {
  if (!val) return null;
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d;
}

export const backupService = {
  async exportFullBackup(options?: {
    includeMedia?: boolean;
  }): Promise<OrderProBackupPayload> {
    const includeMedia = options?.includeMedia ?? true;

    return executeDbOperation("backupService.exportFullBackup", async () => {
      const [
        settingsRows,
        categoryRows,
        cityRows,
        salesmanRows,
        customerRows,
        productRows,
        orderRows,
        orderItemRows,
        movementRows,
        mediaRows,
      ] = await Promise.all([
        db.select().from(appSettings).orderBy(asc(appSettings.id)),
        db.select().from(categories).orderBy(asc(categories.id)),
        db.select().from(cities).orderBy(asc(cities.id)),
        db.select().from(salesmen).orderBy(asc(salesmen.id)),
        db.select().from(customers).orderBy(asc(customers.id)),
        db.select().from(products).orderBy(asc(products.id)),
        db.select().from(orders).orderBy(asc(orders.id)),
        db.select().from(orderItems).orderBy(asc(orderItems.id)),
        db
          .select()
          .from(inventoryMovements)
          .orderBy(asc(inventoryMovements.id)),
        includeMedia
          ? db.select().from(mediaAssets).orderBy(asc(mediaAssets.id))
          : Promise.resolve([]),
      ]);

      return {
        meta: {
          application: "OrderPro",
          formatVersion: "1.0",
          appVersion: APP_CONFIG.version,
          exportedAt: new Date().toISOString(),
          counts: {
            settings: settingsRows.length,
            categories: categoryRows.length,
            cities: cityRows.length,
            salesmen: salesmanRows.length,
            customers: customerRows.length,
            products: productRows.length,
            orders: orderRows.length,
            orderItems: orderItemRows.length,
            inventoryMovements: movementRows.length,
            mediaAssets: mediaRows.length,
          },
        },
        data: {
          settings: settingsRows,
          categories: categoryRows,
          cities: cityRows,
          salesmen: salesmanRows,
          customers: customerRows,
          products: productRows,
          orders: orderRows,
          orderItems: orderItemRows,
          inventoryMovements: movementRows,
          mediaAssets: mediaRows,
        },
      };
    });
  },

  async exportWorkbookBuffer(): Promise<Buffer> {
    const backup = await this.exportFullBackup({ includeMedia: false });
    const workbook = XLSX.utils.book_new();

    const appendSheet = (name: string, rows: Record<string, unknown>[]) => {
      const sheet =
        rows.length > 0
          ? XLSX.utils.json_to_sheet(rows)
          : XLSX.utils.aoa_to_sheet([["No records"]]);
      XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31));
    };

    appendSheet(
      "Orders",
      backup.data.orders.map((o) => ({
        ID: o.id,
        OrderNumber: o.orderNumber,
        OrderDate: o.orderDate,
        Status: o.status,
        PaymentStatus: o.paymentStatus,
        CustomerID: o.customerId,
        CustomerName: o.customerNameSnapshot ?? "",
        ShopName: o.shopNameSnapshot ?? "",
        CityName: o.cityNameSnapshot ?? "",
        SalesmanName: o.salesmanNameSnapshot ?? "",
        ItemsGross: o.itemsGrossTotal,
        ItemDiscounts: o.itemDiscountTotal,
        Subtotal: o.subtotal,
        OverallDiscount: o.discountAmount,
        AdditionalCharges: o.additionalCharges,
        GrandTotal: o.totalAmount,
        Notes: o.notes ?? "",
      }))
    );

    appendSheet(
      "Order_Items",
      backup.data.orderItems.map((it) => ({
        ID: it.id,
        OrderID: it.orderId,
        ProductID: it.productId ?? "",
        ProductName: it.productName,
        SKU: it.sku,
        Barcode: it.barcodeSnapshot ?? "",
        Category: it.categoryNameSnapshot ?? "",
        Unit: it.unit,
        PriceType: it.priceType,
        Quantity: it.quantity,
        UnitPrice: it.unitPrice,
        LineGross: it.lineGross,
        Discount: it.discountAmount,
        LineTotal: it.lineTotal,
        Notes: it.notes ?? "",
      }))
    );

    appendSheet(
      "Products",
      backup.data.products.map((p) => ({
        ID: p.id,
        SKU: p.sku,
        Barcode: p.barcode ?? "",
        Name: p.name,
        CategoryID: p.categoryId ?? "",
        Unit: p.unit,
        PurchasePrice: p.costPrice,
        WholesalePrice: p.wholesalePrice,
        RetailPrice: p.sellingPrice,
        CurrentStock: p.stockQuantity,
        MinimumStock: p.lowStockThreshold,
        Active: p.isActive ? "Active" : "Inactive",
      }))
    );

    appendSheet(
      "Customers",
      backup.data.customers.map((c) => ({
        ID: c.id,
        Code: c.code,
        Name: c.name,
        ShopName: c.businessName ?? "",
        Phone: c.phone ?? "",
        CityID: c.cityId ?? "",
        SalesmanID: c.salesmanId ?? "",
        Type: c.customerType,
        OpeningBalance: c.openingBalance,
        CurrentBalance: c.currentBalance,
        Address: c.address ?? "",
        Active: c.isActive ? "Active" : "Inactive",
      }))
    );

    appendSheet(
      "Salesmen",
      backup.data.salesmen.map((s) => ({
        ID: s.id,
        Code: s.code,
        Name: s.name,
        Phone: s.phone ?? "",
        CityID: s.cityId ?? "",
        Address: s.address ?? "",
        Active: s.isActive ? "Active" : "Inactive",
      }))
    );

    appendSheet(
      "Cities",
      backup.data.cities.map((ci) => ({
        ID: ci.id,
        Name: ci.name,
        Description: ci.description ?? "",
        Active: ci.isActive ? "Active" : "Inactive",
      }))
    );

    appendSheet(
      "Categories",
      backup.data.categories.map((ca) => ({
        ID: ca.id,
        Name: ca.name,
        Slug: ca.slug,
        Description: ca.description ?? "",
        Active: ca.isActive ? "Active" : "Inactive",
      }))
    );

    const out = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    return Buffer.isBuffer(out) ? out : Buffer.from(out);
  },

  async restoreBackup(rawPayload: unknown): Promise<BackupRestoreResult> {
    if (!rawPayload || typeof rawPayload !== "object") {
      throw new ValidationError("Invalid backup file: expected JSON object.");
    }

    const candidate = rawPayload as Partial<OrderProBackupPayload>;
    if (
      candidate.meta?.application !== "OrderPro" ||
      !candidate.data ||
      typeof candidate.data !== "object"
    ) {
      throw new ValidationError(
        "Invalid OrderPro backup file: missing OrderPro metadata or data sections."
      );
    }

    const data = candidate.data;

    return withTransaction("backupService.restoreBackup", async (tx) => {
      const summary: BackupRestoreResult["summary"] = {
        settingsUpserted: 0,
        categoriesInserted: 0,
        categoriesUpdated: 0,
        citiesInserted: 0,
        citiesUpdated: 0,
        salesmenInserted: 0,
        salesmenUpdated: 0,
        customersInserted: 0,
        customersUpdated: 0,
        productsInserted: 0,
        productsUpdated: 0,
        ordersInserted: 0,
        ordersUpdated: 0,
        orderItemsInserted: 0,
        mediaRestored: 0,
      };

      // 1. Non-destructively upsert Settings
      if (Array.isArray(data.settings)) {
        for (const s of data.settings) {
          if (!s?.key || typeof s.value !== "string") continue;
          const existing = await tx
            .select({ id: appSettings.id })
            .from(appSettings)
            .where(eq(appSettings.key, String(s.key)))
            .limit(1);

          if (existing[0]) {
            await tx
              .update(appSettings)
              .set({
                value: s.value,
                group: s.group || "general",
                updatedAt: new Date(),
              })
              .where(eq(appSettings.id, existing[0].id));
          } else {
            await tx.insert(appSettings).values({
              key: String(s.key).slice(0, 100),
              value: s.value,
              group: String(s.group || "general").slice(0, 60),
            });
          }
          summary.settingsUpserted += 1;
        }
      }

      // 2. Restore Media Assets & track URL remapping if IDs changed
      const mediaUrlRemap = new Map<string, string>();
      if (Array.isArray(data.mediaAssets)) {
        for (const m of data.mediaAssets) {
          if (!m?.base64Data || !m?.mimeType) continue;
          const [insertedMedia] = await tx
            .insert(mediaAssets)
            .values({
              fileName: String(m.fileName || "image").slice(0, 255),
              mimeType: String(m.mimeType).slice(0, 100),
              sizeBytes: Number(m.sizeBytes || 0),
              base64Data: String(m.base64Data),
            })
            .returning({ id: mediaAssets.id });

          if (m.id) {
            mediaUrlRemap.set(
              `/api/media/${m.id}`,
              `/api/media/${insertedMedia.id}`
            );
          }
          summary.mediaRestored += 1;
        }
      }

      const remapImageUrl = (url: string | null | undefined): string | null => {
        if (!url) return null;
        return mediaUrlRemap.get(url) ?? url;
      };

      // 3. Non-destructively restore Categories (map old Category ID -> live Category ID)
      const categoryIdMap = new Map<number, number>();
      if (Array.isArray(data.categories)) {
        for (const cat of data.categories) {
          const cleanName = String(cat?.name ?? "").trim();
          if (!cleanName) continue;
          const cleanSlug = String(cat?.slug ?? "").trim() || slugify(cleanName);

          const existing = await tx
            .select({ id: categories.id })
            .from(categories)
            .where(
              sql`lower(${categories.slug}) = lower(${cleanSlug}) OR lower(${categories.name}) = lower(${cleanName})`
            )
            .limit(1);

          if (existing[0]) {
            await tx
              .update(categories)
              .set({
                description: cat.description ?? undefined,
                icon: cat.icon ?? undefined,
                imageUrl: remapImageUrl(cat.imageUrl) ?? undefined,
                isActive:
                  cat.isActive !== undefined ? Boolean(cat.isActive) : true,
                updatedAt: new Date(),
              })
              .where(eq(categories.id, existing[0].id));
            if (cat.id) categoryIdMap.set(Number(cat.id), existing[0].id);
            summary.categoriesUpdated += 1;
          } else {
            const [inserted] = await tx
              .insert(categories)
              .values({
                name: cleanName.slice(0, 120),
                slug: `${cleanSlug}-${Date.now().toString(36).slice(-4)}`.slice(
                  0,
                  140
                ),
                description: cat.description ?? null,
                icon: cat.icon ?? null,
                imageUrl: remapImageUrl(cat.imageUrl),
                isActive:
                  cat.isActive !== undefined ? Boolean(cat.isActive) : true,
              })
              .returning({ id: categories.id });
            if (cat.id) categoryIdMap.set(Number(cat.id), inserted.id);
            summary.categoriesInserted += 1;
          }
        }
      }

      // 4. Non-destructively restore Cities (map old City ID -> live City ID)
      const cityIdMap = new Map<number, number>();
      if (Array.isArray(data.cities)) {
        for (const ci of data.cities) {
          const cleanName = String(ci?.name ?? "").trim();
          if (!cleanName) continue;

          const existing = await tx
            .select({ id: cities.id })
            .from(cities)
            .where(sql`lower(${cities.name}) = lower(${cleanName})`)
            .limit(1);

          if (existing[0]) {
            await tx
              .update(cities)
              .set({
                description: ci.description ?? undefined,
                isActive:
                  ci.isActive !== undefined ? Boolean(ci.isActive) : true,
                updatedAt: new Date(),
              })
              .where(eq(cities.id, existing[0].id));
            if (ci.id) cityIdMap.set(Number(ci.id), existing[0].id);
            summary.citiesUpdated += 1;
          } else {
            const [inserted] = await tx
              .insert(cities)
              .values({
                name: cleanName.slice(0, 120),
                description: ci.description ?? null,
                region: ci.region ?? null,
                deliveryZone: ci.deliveryZone ?? null,
                isActive:
                  ci.isActive !== undefined ? Boolean(ci.isActive) : true,
              })
              .returning({ id: cities.id });
            if (ci.id) cityIdMap.set(Number(ci.id), inserted.id);
            summary.citiesInserted += 1;
          }
        }
      }

      // 5. Non-destructively restore Salesmen (map old Salesman ID -> live Salesman ID)
      const salesmanIdMap = new Map<number, number>();
      if (Array.isArray(data.salesmen)) {
        for (const rep of data.salesmen) {
          const cleanCode = String(rep?.code ?? "").trim();
          const cleanName = String(rep?.name ?? "").trim();
          if (!cleanCode || !cleanName) continue;

          const mappedCityId = rep.cityId
            ? cityIdMap.get(Number(rep.cityId)) ?? null
            : null;

          const existing = await tx
            .select({ id: salesmen.id })
            .from(salesmen)
            .where(sql`lower(${salesmen.code}) = lower(${cleanCode})`)
            .limit(1);

          if (existing[0]) {
            await tx
              .update(salesmen)
              .set({
                name: cleanName.slice(0, 150),
                phone: rep.phone ?? null,
                cityId: mappedCityId ?? undefined,
                address: rep.address ?? null,
                notes: rep.notes ?? null,
                canSelectAnyCity: Boolean(rep.canSelectAnyCity),
                isActive:
                  rep.isActive !== undefined ? Boolean(rep.isActive) : true,
                updatedAt: new Date(),
              })
              .where(eq(salesmen.id, existing[0].id));
            if (rep.id) salesmanIdMap.set(Number(rep.id), existing[0].id);
            summary.salesmenUpdated += 1;
          } else {
            const [inserted] = await tx
              .insert(salesmen)
              .values({
                code: cleanCode.slice(0, 40),
                name: cleanName.slice(0, 150),
                phone: rep.phone ?? null,
                email: rep.email ?? null,
                cityId: mappedCityId,
                address: rep.address ?? null,
                notes: rep.notes ?? null,
                commissionRate: String(rep.commissionRate ?? "0.00"),
                pinHash: rep.pinHash ?? null,
                canSelectAnyCity: Boolean(rep.canSelectAnyCity),
                maxItemDiscountPercent: rep.maxItemDiscountPercent ?? null,
                maxOrderDiscountPercent: rep.maxOrderDiscountPercent ?? null,
                isActive:
                  rep.isActive !== undefined ? Boolean(rep.isActive) : true,
              })
              .returning({ id: salesmen.id });
            if (rep.id) salesmanIdMap.set(Number(rep.id), inserted.id);
            summary.salesmenInserted += 1;
          }
        }
      }

      // 6. Non-destructively restore Customers (map old Customer ID -> live Customer ID)
      const customerIdMap = new Map<number, number>();
      if (Array.isArray(data.customers)) {
        for (const cust of data.customers) {
          const cleanCode = String(cust?.code ?? "").trim();
          const cleanName = String(cust?.name ?? "").trim();
          if (!cleanCode || !cleanName) continue;

          const mappedCityId = cust.cityId
            ? cityIdMap.get(Number(cust.cityId)) ?? null
            : null;
          const mappedSalesmanId = cust.salesmanId
            ? salesmanIdMap.get(Number(cust.salesmanId)) ?? null
            : null;

          const existing = await tx
            .select({ id: customers.id })
            .from(customers)
            .where(sql`lower(${customers.code}) = lower(${cleanCode})`)
            .limit(1);

          if (existing[0]) {
            await tx
              .update(customers)
              .set({
                name: cleanName.slice(0, 160),
                businessName: cust.businessName ?? null,
                phone: cust.phone ?? null,
                cityId: mappedCityId ?? undefined,
                salesmanId: mappedSalesmanId ?? undefined,
                customerType: cust.customerType || "Retail",
                address: cust.address ?? null,
                notes: cust.notes ?? null,
                isActive:
                  cust.isActive !== undefined ? Boolean(cust.isActive) : true,
                updatedAt: new Date(),
              })
              .where(eq(customers.id, existing[0].id));
            if (cust.id) customerIdMap.set(Number(cust.id), existing[0].id);
            summary.customersUpdated += 1;
          } else {
            const [inserted] = await tx
              .insert(customers)
              .values({
                code: cleanCode.slice(0, 40),
                name: cleanName.slice(0, 160),
                businessName: cust.businessName ?? null,
                phone: cust.phone ?? null,
                email: cust.email ?? null,
                address: cust.address ?? null,
                cityId: mappedCityId,
                salesmanId: mappedSalesmanId,
                customerType: String(cust.customerType || "Retail").slice(0, 40),
                openingBalance: String(cust.openingBalance ?? "0.00"),
                creditLimit: String(cust.creditLimit ?? "0.00"),
                currentBalance: String(cust.currentBalance ?? "0.00"),
                notes: cust.notes ?? null,
                isActive:
                  cust.isActive !== undefined ? Boolean(cust.isActive) : true,
              })
              .returning({ id: customers.id });
            if (cust.id) customerIdMap.set(Number(cust.id), inserted.id);
            summary.customersInserted += 1;
          }
        }
      }

      // 7. Non-destructively restore Products (map old Product ID -> live Product ID)
      const productIdMap = new Map<number, number>();
      if (Array.isArray(data.products)) {
        for (const prod of data.products) {
          const cleanSku = String(prod?.sku ?? "").trim();
          const cleanName = String(prod?.name ?? "").trim();
          if (!cleanSku || !cleanName) continue;

          const mappedCatId = prod.categoryId
            ? categoryIdMap.get(Number(prod.categoryId)) ?? null
            : null;

          const existing = await tx
            .select({ id: products.id })
            .from(products)
            .where(sql`lower(${products.sku}) = lower(${cleanSku})`)
            .limit(1);

          if (existing[0]) {
            await tx
              .update(products)
              .set({
                name: cleanName.slice(0, 180),
                categoryId: mappedCatId ?? undefined,
                unit: String(prod.unit || "Piece").slice(0, 64),
                costPrice: String(prod.costPrice ?? "0.00"),
                wholesalePrice: String(prod.wholesalePrice ?? "0.00"),
                sellingPrice: String(prod.sellingPrice ?? "0.00"),
                lowStockThreshold: Number(prod.lowStockThreshold ?? 10),
                imageUrl: remapImageUrl(prod.imageUrl) ?? undefined,
                isActive:
                  prod.isActive !== undefined ? Boolean(prod.isActive) : true,
                updatedAt: new Date(),
              })
              .where(eq(products.id, existing[0].id));
            if (prod.id) productIdMap.set(Number(prod.id), existing[0].id);
            summary.productsUpdated += 1;
          } else {
            // Check barcode uniqueness before inserting
            let safeBarcode = prod.barcode ? String(prod.barcode).trim() : null;
            if (safeBarcode) {
              const bDup = await tx
                .select({ id: products.id })
                .from(products)
                .where(sql`lower(${products.barcode}) = lower(${safeBarcode})`)
                .limit(1);
              if (bDup[0]) safeBarcode = null;
            }

            const [inserted] = await tx
              .insert(products)
              .values({
                sku: cleanSku.slice(0, 64),
                barcode: safeBarcode,
                name: cleanName.slice(0, 180),
                description: prod.description ?? null,
                categoryId: mappedCatId,
                unit: String(prod.unit || "Piece").slice(0, 64),
                costPrice: String(prod.costPrice ?? "0.00"),
                wholesalePrice: String(prod.wholesalePrice ?? "0.00"),
                sellingPrice: String(prod.sellingPrice ?? "0.00"),
                stockQuantity: Number(prod.stockQuantity ?? 0),
                lowStockThreshold: Number(prod.lowStockThreshold ?? 10),
                imageUrl: remapImageUrl(prod.imageUrl),
                isActive:
                  prod.isActive !== undefined ? Boolean(prod.isActive) : true,
              })
              .returning({ id: products.id });
            if (prod.id) productIdMap.set(Number(prod.id), inserted.id);
            summary.productsInserted += 1;
          }
        }
      }

      // 8. Non-destructively restore Orders & Order Items (preserving relationships & snapshots)
      const itemsByOldOrderId = new Map<
        number,
        Array<typeof orderItems.$inferSelect>
      >();
      if (Array.isArray(data.orderItems)) {
        for (const oi of data.orderItems) {
          const oldOid = Number(oi?.orderId ?? 0);
          if (!oldOid) continue;
          const list = itemsByOldOrderId.get(oldOid) ?? [];
          list.push(oi);
          itemsByOldOrderId.set(oldOid, list);
        }
      }

      if (Array.isArray(data.orders)) {
        for (const ord of data.orders) {
          const cleanOrderNumber = String(ord?.orderNumber ?? "").trim();
          if (!cleanOrderNumber) continue;

          const mappedCustomerId = ord.customerId
            ? customerIdMap.get(Number(ord.customerId)) ?? null
            : null;

          // Check if order already exists in target database
          const existingOrderRows = await tx
            .select({ id: orders.id })
            .from(orders)
            .where(eq(orders.orderNumber, cleanOrderNumber))
            .limit(1);

          if (existingOrderRows[0]) {
            // Non-destructive update of metadata only — never deletes existing order or its items
            await tx
              .update(orders)
              .set({
                status: (ord.status as OrderStatus) || "pending",
                paymentStatus:
                  (ord.paymentStatus as PaymentStatus) || "unpaid",
                notes: ord.notes ?? undefined,
                internalNotes: ord.internalNotes ?? undefined,
                rejectionReason: ord.rejectionReason ?? undefined,
                updatedAt: new Date(),
              })
              .where(eq(orders.id, existingOrderRows[0].id));
            summary.ordersUpdated += 1;
            continue;
          }

          if (!mappedCustomerId) {
            continue;
          }

          const mappedSalesmanId = ord.salesmanId
            ? salesmanIdMap.get(Number(ord.salesmanId)) ?? null
            : null;
          const mappedCityId = ord.cityId
            ? cityIdMap.get(Number(ord.cityId)) ?? null
            : null;

          const [insertedOrder] = await tx
            .insert(orders)
            .values({
              orderNumber: cleanOrderNumber.slice(0, 50),
              customerId: mappedCustomerId,
              salesmanId: mappedSalesmanId,
              cityId: mappedCityId,
              customerNameSnapshot: ord.customerNameSnapshot ?? null,
              shopNameSnapshot: ord.shopNameSnapshot ?? null,
              customerPhoneSnapshot: ord.customerPhoneSnapshot ?? null,
              customerAddressSnapshot: ord.customerAddressSnapshot ?? null,
              cityNameSnapshot: ord.cityNameSnapshot ?? null,
              salesmanNameSnapshot: ord.salesmanNameSnapshot ?? null,
              status: (ord.status as OrderStatus) || "pending",
              paymentStatus: (ord.paymentStatus as PaymentStatus) || "unpaid",
              itemsGrossTotal: String(ord.itemsGrossTotal ?? "0.00"),
              itemDiscountTotal: String(ord.itemDiscountTotal ?? "0.00"),
              subtotal: String(ord.subtotal ?? "0.00"),
              discountAmount: String(ord.discountAmount ?? "0.00"),
              additionalCharges: String(ord.additionalCharges ?? "0.00"),
              taxAmount: String(ord.taxAmount ?? "0.00"),
              totalAmount: String(ord.totalAmount ?? "0.00"),
              paidAmount: String(ord.paidAmount ?? "0.00"),
              notes: ord.notes ?? null,
              internalNotes: ord.internalNotes ?? null,
              rejectionReason: ord.rejectionReason ?? null,
              createdByRole: String(ord.createdByRole || "admin").slice(0, 24),
              orderDate: toSafeDate(ord.orderDate),
              statusUpdatedAt: toSafeDate(ord.statusUpdatedAt),
              approvedAt: toOptionalDate(ord.approvedAt),
              dispatchedAt: toOptionalDate(ord.dispatchedAt),
              deliveredAt: toOptionalDate(ord.deliveredAt),
              completedAt: toOptionalDate(ord.completedAt),
            })
            .returning({ id: orders.id });

          summary.ordersInserted += 1;

          const linkedItems = ord.id
            ? itemsByOldOrderId.get(Number(ord.id)) ?? []
            : [];

          for (const item of linkedItems) {
            const mappedProductId = item.productId
              ? productIdMap.get(Number(item.productId)) ?? null
              : null;

            await tx.insert(orderItems).values({
              orderId: insertedOrder.id,
              productId: mappedProductId,
              productName: String(item.productName || "Product").slice(0, 180),
              sku: String(item.sku || "SKU").slice(0, 64),
              barcodeSnapshot: item.barcodeSnapshot ?? null,
              categoryNameSnapshot: item.categoryNameSnapshot ?? null,
              imageUrlSnapshot: remapImageUrl(item.imageUrlSnapshot),
              unit: String(item.unit || "Piece").slice(0, 64),
              priceType:
                (item.priceType as OrderItemPriceType) || "retail",
              wholesalePriceSnapshot: String(
                item.wholesalePriceSnapshot ?? "0.00"
              ),
              retailPriceSnapshot: String(item.retailPriceSnapshot ?? "0.00"),
              quantity: Math.max(1, Number(item.quantity || 1)),
              unitPrice: String(item.unitPrice ?? "0.00"),
              lineGross: String(item.lineGross ?? "0.00"),
              discountAmount: String(item.discountAmount ?? "0.00"),
              lineTotal: String(item.lineTotal ?? "0.00"),
              notes: item.notes ?? null,
              stockDeducted: Number(item.stockDeducted ?? 0),
            });
            summary.orderItemsInserted += 1;
          }
        }
      }

      // 9. Restore Inventory Movements for newly inserted products where applicable
      if (Array.isArray(data.inventoryMovements) && summary.productsInserted > 0) {
        for (const mov of data.inventoryMovements) {
          const mappedPid = mov.productId
            ? productIdMap.get(Number(mov.productId))
            : undefined;
          if (!mappedPid) continue;
          // Only attach movements when product had none yet
          const existingMov = await tx
            .select({ id: inventoryMovements.id })
            .from(inventoryMovements)
            .where(eq(inventoryMovements.productId, mappedPid))
            .limit(1);
          if (!existingMov[0]) {
            await tx.insert(inventoryMovements).values({
              productId: mappedPid,
              movementType:
                (mov.movementType as InventoryMovementType) || "adjustment",
              quantityChange: Number(mov.quantityChange || 0),
              previousStock: Number(mov.previousStock || 0),
              newStock: Number(mov.newStock || 0),
              referenceId: mov.referenceId ?? null,
              notes: mov.notes ?? "Restored from backup",
              createdAt: toSafeDate(mov.createdAt),
            });
          }
        }
      }

      return {
        restoredAt: new Date().toISOString(),
        summary,
      };
    });
  },
};
