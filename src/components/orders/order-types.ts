import type { OrderItemPriceType } from "@/db/schema";

export interface OrderCartItem {
  cartKey: string;
  existingOrderItemId?: number | null;
  productId: number | null;
  productName: string;
  sku: string;
  barcode: string | null;
  categoryName: string | null;
  imageUrl: string | null;
  unit: string;
  availableStock: number | null;
  wholesalePrice: number;
  retailPrice: number;
  priceType: OrderItemPriceType;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  notes: string;
}
