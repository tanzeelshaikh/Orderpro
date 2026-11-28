import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  categoryService,
  cityService,
  customerService,
  orderService,
  productService,
  salesmanService,
  settingsService,
} from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { OrderBuilder } from "@/components/orders/order-builder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Order",
};

export default async function EditOrderPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const numericId = Number.parseInt(id, 10);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  let existingOrder: Awaited<ReturnType<typeof orderService.getOrderById>>;

  try {
    existingOrder = await orderService.getOrderById(numericId);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  const [
    citiesResult,
    salesmenOptions,
    customersResult,
    productsResult,
    categoriesResult,
    sysSettings,
    orderCustomerObj,
  ] = await Promise.all([
    cityService.listCities(),
    salesmanService.listAllSalesmenOptions(),
    customerService.listCustomers({ page: 1, pageSize: 100 }),
    productService.listProducts({ page: 1, pageSize: 60, status: "active" }),
    categoryService.listCategories({ onlyActive: true }),
    settingsService.getSettings(),
    customerService
      .getCustomerSummaryById(existingOrder.customerId)
      .catch(() => null),
  ]);

  const mergedCustomers = orderCustomerObj
    ? [
        orderCustomerObj,
        ...customersResult.items.filter((c) => c.id !== orderCustomerObj.id),
      ]
    : customersResult.items;

  return (
    <OrderBuilder
      cities={citiesResult.items}
      salesmen={salesmenOptions}
      initialCustomers={mergedCustomers}
      initialProducts={productsResult.items}
      categories={categoriesResult.items}
      taxConfig={sysSettings.tax}
      existingOrder={existingOrder}
    />
  );
}
