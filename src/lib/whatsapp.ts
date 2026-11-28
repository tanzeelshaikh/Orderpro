import { APP_CONFIG } from "@/config/app.config";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { OrderProSettings } from "@/services/settings.service";

export function normalizeWhatsAppPhone(phone?: string | null): string {
  if (!phone) return "";
  let digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  return digits.length >= 7 ? digits : "";
}

function formatMoneySimple(amount: number, symbol = "$"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildOrderWhatsAppMessage(
  order: OrderDetailsDTO,
  options?: {
    settings?: Partial<OrderProSettings>;
    invoiceUrl?: string;
  }
): string {
  const companyName =
    options?.settings?.company?.companyName || APP_CONFIG.name;
  const currencySymbol =
    options?.settings?.currency?.currencySymbol ||
    APP_CONFIG.company.currencySymbol;
  const invoicePrefix = options?.settings?.invoice?.invoicePrefix || "INV-";
  const footerNote =
    options?.settings?.invoice?.invoiceFooterNote ||
    "Thank you for your business!";
  const statusLabel =
    APP_CONFIG.orders.statuses[order.status]?.label ?? order.status;
  const payLabel =
    APP_CONFIG.orders.paymentStatuses[order.paymentStatus]?.label ??
    order.paymentStatus;

  const invoiceNumber = `${invoicePrefix}${String(order.id).padStart(4, "0")}`;
  const formattedDate = new Date(order.orderDate).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const lines: string[] = [
    `*${companyName}*`,
    `📄 *Invoice:* ${invoiceNumber} (${order.orderNumber})`,
    `📅 *Date:* ${formattedDate}`,
    `👤 *Customer:* ${order.customerName}${
      order.shopName ? ` (${order.shopName})` : ""
    }`,
  ];

  if (order.cityName) {
    lines.push(`📍 *City:* ${order.cityName}`);
  }
  if (order.salesmanName) {
    lines.push(`🧑‍💼 *Salesman:* ${order.salesmanName}`);
  }

  lines.push(`📌 *Status:* ${statusLabel} | *Payment:* ${payLabel}`);
  lines.push("");
  lines.push("*Order Items:*");

  order.items.forEach((it, index) => {
    const discSuffix =
      it.discountAmount > 0
        ? ` (-${formatMoneySimple(it.discountAmount, currencySymbol)} disc)`
        : "";
    lines.push(
      `${index + 1}. ${it.productName} (${it.sku})\n   ${it.quantity} ${
        it.unit
      } × ${formatMoneySimple(it.unitPrice, currencySymbol)}${discSuffix} = *${formatMoneySimple(
        it.lineTotal,
        currencySymbol
      )}*`
    );
  });

  lines.push("");
  lines.push(
    `Subtotal: ${formatMoneySimple(order.subtotal, currencySymbol)}`
  );
  if (order.discountAmount > 0) {
    lines.push(
      `Order Discount: -${formatMoneySimple(
        order.discountAmount,
        currencySymbol
      )}`
    );
  }
  if (order.taxAmount > 0) {
    const taxLbl = options?.settings?.tax?.taxLabel || "Tax";
    lines.push(
      `${taxLbl}: +${formatMoneySimple(order.taxAmount, currencySymbol)}`
    );
  }
  if (order.additionalCharges > 0) {
    lines.push(
      `Additional Charges: +${formatMoneySimple(
        order.additionalCharges,
        currencySymbol
      )}`
    );
  }
  lines.push(
    `💰 *GRAND TOTAL: ${formatMoneySimple(order.totalAmount, currencySymbol)}*`
  );

  if (order.notes?.trim()) {
    lines.push("");
    lines.push(`📝 *Notes:* ${order.notes.trim()}`);
  }

  if (options?.invoiceUrl) {
    lines.push("");
    lines.push(`🔗 Invoice Link: ${options.invoiceUrl}`);
  }

  lines.push("");
  lines.push(`_${footerNote}_`);

  return lines.join("\n");
}

export function buildWhatsAppShareUrl(
  phone: string | null | undefined,
  message: string
): string {
  const encodedText = encodeURIComponent(message);
  const cleanPhone = normalizeWhatsAppPhone(phone);
  if (cleanPhone) {
    return `https://wa.me/${cleanPhone}?text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?text=${encodedText}`;
}
