import React from "react";
import type { Metadata } from "next";
import {
  categoryService,
  cityService,
  customerService,
  productService,
  salesmanService,
  settingsService,
} from "@/services";
import { OrderBuilder } from "@/components/orders/order-builder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create Order",
};

export default async function CreateOrderPage(props: {
  searchParams: Promise<{
    cityId?: string;
    salesmanId?: string;
    customerId?: string;
  }>;
}) {
  const query = await props.searchParams;
  const preselectedCityId = query.cityId
    ? Number.parseInt(query.cityId, 10) || null
    : null;
  const preselectedSalesmanId = query.salesmanId
    ? Number.parseInt(query.salesmanId, 10) || null
    : null;
  const preselectedCustomerId = query.customerId
    ? Number.parseInt(query.customerId, 10) || null
    : null;

  const [
    citiesResult,
    salesmenOptions,
    customersResult,
    productsResult,
    categoriesResult,
    sysSettings,
    preselectedCustomerObj,
  ] = await Promise.all([
    cityService.listCities(),
    salesmanService.listAllSalesmenOptions(),
    customerService.listCustomers({ page: 1, pageSize: 100 }),
    productService.listProducts({ page: 1, pageSize: 60, status: "active" }),
    categoryService.listCategories({ onlyActive: true }),
    settingsService.getSettings(),
    preselectedCustomerId
      ? customerService
          .getCustomerSummaryById(preselectedCustomerId)
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const mergedCustomers = preselectedCustomerObj
    ? [
        preselectedCustomerObj,
        ...customersResult.items.filter(
          (c) => c.id !== preselectedCustomerObj.id
        ),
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
      defaultOrderStatus={sysSettings.order.defaultOrderStatus}
      preselectedCityId={preselectedCityId}
      preselectedSalesmanId={preselectedSalesmanId}
      preselectedCustomerId={preselectedCustomerId}
    />
  );
}
