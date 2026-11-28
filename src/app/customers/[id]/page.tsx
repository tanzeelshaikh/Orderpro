import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cityService, customerService, salesmanService } from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { CustomerDetailView } from "@/components/customers/customer-detail-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customer Details",
};

export default async function CustomerDetailsPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const numericId = Number.parseInt(id, 10);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  let data: Awaited<
    ReturnType<
      typeof Promise.all<
        [
          ReturnType<typeof customerService.getCustomerDetailsById>,
          ReturnType<typeof cityService.listCities>,
          ReturnType<typeof salesmanService.listAllSalesmenOptions>,
        ]
      >
    >
  >;

  try {
    data = await Promise.all([
      customerService.getCustomerDetailsById(numericId),
      cityService.listCities(),
      salesmanService.listAllSalesmenOptions(),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  const [details, citiesResult, salesmenOptions] = data;

  return (
    <CustomerDetailView
      initialDetails={details}
      initialCities={citiesResult.items}
      initialSalesmen={salesmenOptions}
    />
  );
}
