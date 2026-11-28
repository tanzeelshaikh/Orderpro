import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cityService, salesmanService } from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { SalesmanDetailView } from "@/components/salesmen/salesman-detail-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Salesman Details",
};

export default async function SalesmanDetailsPage(props: {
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
          ReturnType<typeof salesmanService.getSalesmanDetailsById>,
          ReturnType<typeof cityService.listCities>,
        ]
      >
    >
  >;

  try {
    data = await Promise.all([
      salesmanService.getSalesmanDetailsById(numericId),
      cityService.listCities(),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  const [details, citiesResult] = data;

  return (
    <SalesmanDetailView
      initialDetails={details}
      initialCities={citiesResult.items}
    />
  );
}
