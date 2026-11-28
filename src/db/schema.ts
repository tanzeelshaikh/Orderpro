import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "dispatched"
  | "delivered"
  | "completed"
  | "rejected"
  | "cancelled";

export type PaymentStatus = "unpaid" | "partial" | "paid";

export type InventoryMovementType = "in" | "out" | "adjustment" | "order";

// 1. Categories Table
export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 140 }).notNull().unique(),
    description: text("description"),
    icon: varchar("icon", { length: 64 }),
    imageUrl: text("image_url"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("categories_name_idx").on(table.name)]
);

// 2. Cities Table
export const cities = pgTable(
  "cities",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    region: varchar("region", { length: 120 }),
    deliveryZone: varchar("delivery_zone", { length: 80 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("cities_name_idx").on(table.name)]
);

// 3. Salesmen Table
export const salesmen = pgTable(
  "salesmen",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 40 }).notNull().unique(),
    name: varchar("name", { length: 150 }).notNull(),
    phone: varchar("phone", { length: 40 }),
    email: varchar("email", { length: 160 }),
    cityId: integer("city_id").references(() => cities.id, { onDelete: "set null" }),
    address: text("address"),
    notes: text("notes"),
    commissionRate: numeric("commission_rate", { precision: 5, scale: 2 })
      .notNull()
      .default("0.00"),
    pinHash: varchar("pin_hash", { length: 128 }),
    canSelectAnyCity: boolean("can_select_any_city").notNull().default(false),
    maxItemDiscountPercent: numeric("max_item_discount_percent", {
      precision: 5,
      scale: 2,
    }),
    maxOrderDiscountPercent: numeric("max_order_discount_percent", {
      precision: 5,
      scale: 2,
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("salesmen_city_idx").on(table.cityId),
    index("salesmen_name_idx").on(table.name),
    index("salesmen_phone_idx").on(table.phone),
  ]
);

// 4. Customers Table
export const customers = pgTable(
  "customers",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 40 }).notNull().unique(),
    name: varchar("name", { length: 160 }).notNull(),
    businessName: varchar("business_name", { length: 180 }),
    phone: varchar("phone", { length: 40 }),
    email: varchar("email", { length: 160 }),
    address: text("address"),
    cityId: integer("city_id").references(() => cities.id, { onDelete: "set null" }),
    salesmanId: integer("salesman_id").references(() => salesmen.id, {
      onDelete: "set null",
    }),
    customerType: varchar("customer_type", { length: 40 })
      .notNull()
      .default("Retail"),
    openingBalance: numeric("opening_balance", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    creditLimit: numeric("credit_limit", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    currentBalance: numeric("current_balance", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("customers_city_idx").on(table.cityId),
    index("customers_salesman_idx").on(table.salesmanId),
    index("customers_name_idx").on(table.name),
    index("customers_shop_idx").on(table.businessName),
    index("customers_phone_idx").on(table.phone),
  ]
);

// 5. Products Table
export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    sku: varchar("sku", { length: 64 }).notNull().unique(),
    barcode: varchar("barcode", { length: 100 }).unique(),
    name: varchar("name", { length: 180 }).notNull(),
    description: text("description"),
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "restrict",
    }),
    unit: varchar("unit", { length: 64 }).notNull().default("Piece"),
    costPrice: numeric("cost_price", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    wholesalePrice: numeric("wholesale_price", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    sellingPrice: numeric("selling_price", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    stockQuantity: integer("stock_quantity").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(10),
    imageUrl: text("image_url"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("products_category_idx").on(table.categoryId),
    index("products_stock_idx").on(table.stockQuantity),
    index("products_barcode_idx").on(table.barcode),
    index("products_name_idx").on(table.name),
  ]
);

export type OrderItemPriceType = "retail" | "wholesale" | "custom";

// 6. Orders Table
export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    orderNumber: varchar("order_number", { length: 50 }).notNull().unique(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    salesmanId: integer("salesman_id").references(() => salesmen.id, {
      onDelete: "set null",
    }),
    cityId: integer("city_id").references(() => cities.id, {
      onDelete: "set null",
    }),
    customerNameSnapshot: varchar("customer_name_snapshot", { length: 160 }),
    shopNameSnapshot: varchar("shop_name_snapshot", { length: 180 }),
    customerPhoneSnapshot: varchar("customer_phone_snapshot", { length: 40 }),
    customerAddressSnapshot: text("customer_address_snapshot"),
    cityNameSnapshot: varchar("city_name_snapshot", { length: 120 }),
    salesmanNameSnapshot: varchar("salesman_name_snapshot", { length: 150 }),
    status: varchar("status", { length: 32 })
      .$type<OrderStatus>()
      .notNull()
      .default("pending"),
    paymentStatus: varchar("payment_status", { length: 32 })
      .$type<PaymentStatus>()
      .notNull()
      .default("unpaid"),
    itemsGrossTotal: numeric("items_gross_total", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    itemDiscountTotal: numeric("item_discount_total", {
      precision: 12,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    additionalCharges: numeric("additional_charges", {
      precision: 12,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    taxAmount: numeric("tax_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    notes: text("notes"),
    internalNotes: text("internal_notes"),
    rejectionReason: text("rejection_reason"),
    idempotencyKey: varchar("idempotency_key", { length: 80 }).unique(),
    createdByRole: varchar("created_by_role", { length: 24 })
      .notNull()
      .default("admin"),
    orderDate: timestamp("order_date", { withTimezone: true }).notNull().defaultNow(),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_customer_idx").on(table.customerId),
    index("orders_salesman_idx").on(table.salesmanId),
    index("orders_city_idx").on(table.cityId),
    index("orders_status_idx").on(table.status),
    index("orders_date_idx").on(table.orderDate),
    index("orders_status_date_idx").on(table.status, table.orderDate),
  ]
);

// 7. Order Items Table
export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    productName: varchar("product_name", { length: 180 }).notNull(),
    sku: varchar("sku", { length: 64 }).notNull(),
    barcodeSnapshot: varchar("barcode_snapshot", { length: 100 }),
    categoryNameSnapshot: varchar("category_name_snapshot", { length: 120 }),
    imageUrlSnapshot: text("image_url_snapshot"),
    unit: varchar("unit", { length: 64 }).notNull().default("Piece"),
    priceType: varchar("price_type", { length: 24 })
      .$type<OrderItemPriceType>()
      .notNull()
      .default("retail"),
    wholesalePriceSnapshot: numeric("wholesale_price_snapshot", {
      precision: 12,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    retailPriceSnapshot: numeric("retail_price_snapshot", {
      precision: 12,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    lineGross: numeric("line_gross", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
    notes: text("notes"),
    stockDeducted: integer("stock_deducted").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("order_items_order_idx").on(table.orderId),
    index("order_items_product_idx").on(table.productId),
  ]
);

// 8. Inventory Movements Table
export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    movementType: varchar("movement_type", { length: 32 })
      .$type<InventoryMovementType>()
      .notNull(),
    quantityChange: integer("quantity_change").notNull(),
    previousStock: integer("previous_stock").notNull(),
    newStock: integer("new_stock").notNull(),
    referenceId: varchar("reference_id", { length: 64 }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("inventory_movements_product_idx").on(table.productId),
    index("inventory_movements_created_idx").on(table.createdAt),
  ]
);

// 9. Application Settings Table
export const appSettings = pgTable("app_settings", {
  id: serial("id").primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value").notNull(),
  group: varchar("group", { length: 60 }).notNull().default("general"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// 10. Media Assets Table (Persistent Image Storage for Products & Categories)
export const mediaAssets = pgTable("media_assets", {
  id: serial("id").primaryKey(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  base64Data: text("base64_data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// 11. Salesman Sessions Table (Server-verified Identity Sessions)
export const salesmanSessions = pgTable(
  "salesman_sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    salesmanId: integer("salesman_id")
      .notNull()
      .references(() => salesmen.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("salesman_sessions_salesman_idx").on(table.salesmanId)]
);

// Drizzle Relational Definitions
export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const citiesRelations = relations(cities, ({ many }) => ({
  salesmen: many(salesmen),
  customers: many(customers),
  orders: many(orders),
}));

export const salesmenRelations = relations(salesmen, ({ one, many }) => ({
  city: one(cities, {
    fields: [salesmen.cityId],
    references: [cities.id],
  }),
  customers: many(customers),
  orders: many(orders),
  sessions: many(salesmanSessions),
}));

export const salesmanSessionsRelations = relations(salesmanSessions, ({ one }) => ({
  salesman: one(salesmen, {
    fields: [salesmanSessions.salesmanId],
    references: [salesmen.id],
  }),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  city: one(cities, {
    fields: [customers.cityId],
    references: [cities.id],
  }),
  salesman: one(salesmen, {
    fields: [customers.salesmanId],
    references: [salesmen.id],
  }),
  orders: many(orders),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  orderItems: many(orderItems),
  inventoryMovements: many(inventoryMovements),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  salesman: one(salesmen, {
    fields: [orders.salesmanId],
    references: [salesmen.id],
  }),
  city: one(cities, {
    fields: [orders.cityId],
    references: [cities.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

export const inventoryMovementsRelations = relations(inventoryMovements, ({ one }) => ({
  product: one(products, {
    fields: [inventoryMovements.productId],
    references: [products.id],
  }),
}));

// Export Inferred Domain Models
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;

export type City = typeof cities.$inferSelect;
export type NewCity = typeof cities.$inferInsert;

export type Salesman = typeof salesmen.$inferSelect;
export type NewSalesman = typeof salesmen.$inferInsert;

export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;

export type OrderItem = typeof orderItems.$inferSelect;
export type NewOrderItem = typeof orderItems.$inferInsert;

export type InventoryMovement = typeof inventoryMovements.$inferSelect;
export type NewInventoryMovement = typeof inventoryMovements.$inferInsert;

export type AppSetting = typeof appSettings.$inferSelect;
export type NewAppSetting = typeof appSettings.$inferInsert;

export type MediaAsset = typeof mediaAssets.$inferSelect;
export type NewMediaAsset = typeof mediaAssets.$inferInsert;

export type SalesmanSession = typeof salesmanSessions.$inferSelect;
export type NewSalesmanSession = typeof salesmanSessions.$inferInsert;
