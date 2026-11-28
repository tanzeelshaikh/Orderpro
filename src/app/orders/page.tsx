import React from "react";
import type { Metadata } from "next";
import {
  cityService,
  customerService,
  orderService,
  salesmanService,
} from "@/services";
import { OrdersListView } from "@/components/orders/orders-list-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Owner Order Management & Team Control",
};

export default async function OrdersPage() {
  const [initialOrders, initialTeamActivity, citiesResult, salesmenOptions, customersResult] =
    await Promise.all([
      orderService.listOrders({ page: 1, pageSize: 20 }),
      orderService.getTeamOrderActivity(),
      cityService.listCities(),
      salesmanService.listAllSalesmenOptions(),
      customerService.listCustomers({ page: 1, pageSize: 100 }),
    ]);

  return (
    <OrdersListView
      initialOrders={initialOrders}
      initialTeamActivity={initialTeamActivity}
      cities={citiesResult.items}
      salesmen={salesmenOptions}
      customers={customersResult.items}
    />
  );
}
