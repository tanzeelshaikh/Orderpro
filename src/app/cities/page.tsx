import React from "react";
import type { Metadata } from "next";
import { cityService } from "@/services";
import { CitiesView } from "@/components/cities/cities-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cities",
};

export default async function CitiesPage() {
  const initialData = await cityService.listCities();
  return <CitiesView initialData={initialData} />;
}
