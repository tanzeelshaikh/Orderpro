import {
  customerService,
  orderService,
  settingsService,
} from "@/services";
import { exportInvoiceToPdf } from "@/lib/invoice-pdf";
import { apiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numericId = Number.parseInt(id, 10);

    const [order, settings] = await Promise.all([
      orderService.getOrderById(numericId),
      settingsService.getSettings(),
    ]);

    let accountBalance: number | null = null;
    if (settings.invoice.showCustomerBalanceOnInvoice) {
      const cust = await customerService
        .getCustomerSummaryById(order.customerId)
        .catch(() => null);
      accountBalance = cust?.outstandingBalance ?? null;
    }

    const pdfBuffer = exportInvoiceToPdf(order, settings, accountBalance);
    const filename = `invoice-${order.orderNumber.toLowerCase()}.pdf`;

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
