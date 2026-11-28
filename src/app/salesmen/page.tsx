import React from "react";
import type { Metadata } from "next";
import { cityService, salesmanService } from "@/services";
import { SalesmenView } from "@/components/salesmen/salesmen-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Salesmen",
};

export default async function SalesmenPage(props: {
  searchParams: Promise<{ cityId?: string }>;
}) {
  const query = await props.searchParams;
  const initialCityFilter = query.cityId ?? "all";

  const [initialSalesmen, cityResult] = await Promise.all([
    salesmanService.listSalesmen({
      page: 1,
      pageSize: 20,
      cityId: initialCityFilter,
    }),
    cityService.listCities(),
  ]);

  return (
    <SalesmenView
      initialSalesmen={initialSalesmen}
      initialCities={cityResult.items}
      initialCityFilter={initialCityFilter}
    />
  );
}
