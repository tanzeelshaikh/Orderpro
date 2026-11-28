import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cityService } from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  CityDetailView,
  type CityDetailTab,
} from "@/components/cities/city-detail-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "City Details",
};

export default async function CityDetailsPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, query] = await Promise.all([props.params, props.searchParams]);
  const numericId = Number.parseInt(id, 10);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  let data: Awaited<
    ReturnType<
      typeof Promise.all<
        [
          ReturnType<typeof cityService.getCityDetailsById>,
          ReturnType<typeof cityService.listCities>,
        ]
      >
    >
  >;

  try {
    data = await Promise.all([
      cityService.getCityDetailsById(numericId),
      cityService.listCities(),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  const [details, allCitiesResult] = data;
  const initialTab: CityDetailTab =
    query.tab === "salesmen" || query.tab === "orders"
      ? query.tab
      : "customers";

  return (
    <CityDetailView
      initialDetails={details}
      allCities={allCitiesResult.items}
      initialTab={initialTab}
    />
  );
}
