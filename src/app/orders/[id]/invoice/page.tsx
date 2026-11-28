import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  customerService,
  orderService,
  settingsService,
} from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { InvoiceView } from "@/components/orders/invoice-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sales Invoice",
};

export default async function OrderInvoicePage(props: {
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
          ReturnType<typeof orderService.getOrderById>,
          ReturnType<typeof settingsService.getSettings>,
        ]
      >
    >
  >;

  try {
    data = await Promise.all([
      orderService.getOrderById(numericId),
      settingsService.getSettings(),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  const [order, settings] = data;
  const customerObj = await customerService
    .getCustomerSummaryById(order.customerId)
    .catch(() => null);

  return (
    <InvoiceView
      order={order}
      settings={settings}
      customerOutstandingBalance={customerObj?.outstandingBalance ?? null}
    />
  );
}
