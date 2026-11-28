import React from "react";
import type { Metadata } from "next";
import { cityService, customerService, salesmanService } from "@/services";
import { CustomersView } from "@/components/customers/customers-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customers",
};

export default async function CustomersPage(props: {
  searchParams: Promise<{ cityId?: string; salesmanId?: string }>;
}) {
  const query = await props.searchParams;
  const initialCityFilter = query.cityId ?? "all";
  const initialSalesmanFilter = query.salesmanId ?? "all";

  const [initialCustomers, citiesResult, salesmenOptions] = await Promise.all([
    customerService.listCustomers({
      page: 1,
      pageSize: 20,
      cityId: initialCityFilter,
      salesmanId: initialSalesmanFilter,
    }),
    cityService.listCities(),
    salesmanService.listAllSalesmenOptions(),
  ]);

  return (
    <CustomersView
      initialCustomers={initialCustomers}
      initialCities={citiesResult.items}
      initialSalesmen={salesmenOptions}
      initialCityFilter={initialCityFilter}
      initialSalesmanFilter={initialSalesmanFilter}
    />
  );
}
