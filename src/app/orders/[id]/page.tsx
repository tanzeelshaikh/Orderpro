import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { orderService } from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { OrderDetailView } from "@/components/orders/order-detail-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Details",
};

export default async function OrderDetailsPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const numericId = Number.parseInt(id, 10);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  let order: Awaited<ReturnType<typeof orderService.getOrderById>>;

  try {
    order = await orderService.getOrderById(numericId);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  return <OrderDetailView order={order} />;
}
