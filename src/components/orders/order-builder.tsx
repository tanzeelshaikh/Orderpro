"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Eye,
  History,
  MapPin,
  Phone,
  ShoppingCart,
  Store,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  OrderItemPriceType,
  OrderStatus,
  PaymentStatus,
} from "@/db/schema";
import type { CategoryWithStats } from "@/services/category.service";
import type { CityWithStats } from "@/services/city.service";
import type {
  CustomerDTO,
  CustomerListResponse,
} from "@/services/customer.service";
import type { ProductDTO } from "@/services/product.service";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { ApiResponse } from "@/lib/errors";
import {
  calculateOrderTotals,
  type OverallDiscountMode,
} from "@/lib/order-calculations";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Select } from "@/components/forms";
import { SearchInput } from "@/components/search";
import {
  CustomerFormModal,
  type SalesmanOptionItem,
} from "@/components/customers/customer-form-modal";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  cn,
  formatCurrency,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import type { OrderCartItem } from "./order-types";
import { ProductSelectorPanel } from "./product-selector-panel";
import { OrderCartPanel } from "./order-cart-panel";
import { OrderPreviewModal } from "./order-preview-modal";
import { CustomerPreviousOrdersModal } from "./customer-previous-orders-modal";

export interface OrderBuilderProps {
  cities: CityWithStats[];
  salesmen: SalesmanOptionItem[];
  initialCustomers: CustomerDTO[];
  initialProducts: ProductDTO[];
  categories: CategoryWithStats[];
  taxConfig?: {
    enableTax: boolean;
    taxLabel: string;
    defaultTaxPercent: number;
    taxInclusivePricing: boolean;
  };
  defaultOrderStatus?: OrderStatus;
  preselectedCityId?: number | null;
  preselectedSalesmanId?: number | null;
  preselectedCustomerId?: number | null;
  existingOrder?: OrderDetailsDTO | null;
}

function inferPriceTierForCustomer(
  customerType?: string | null
): "retail" | "wholesale" {
  const lower = (customerType ?? "").toLowerCase();
  if (lower.includes("wholesale") || lower.includes("distributor")) {
    return "wholesale";
  }
  return "retail";
}

export function OrderBuilder({
  cities: initialCities,
  salesmen: initialSalesmen,
  initialCustomers,
  initialProducts,
  categories,
  taxConfig,
  defaultOrderStatus = "pending",
  preselectedCityId = null,
  preselectedSalesmanId = null,
  preselectedCustomerId = null,
  existingOrder = null,
}: OrderBuilderProps) {
  const router = useRouter();
  const toast = useToast();
  const { confirm } = useConfirm();
  const isEditing = Boolean(existingOrder);

  const [cities, setCities] = useState<CityWithStats[]>(initialCities);
  const [salesmen] = useState<SalesmanOptionItem[]>(initialSalesmen);
  const [customers, setCustomers] = useState<CustomerDTO[]>(initialCustomers);

  // Resolve initial selected customer
  const initialSelectedCustomer = useMemo(() => {
    const targetId = existingOrder?.customerId ?? preselectedCustomerId;
    if (!targetId) return null;
    return initialCustomers.find((c) => c.id === targetId) ?? null;
  }, [existingOrder?.customerId, preselectedCustomerId, initialCustomers]);

  // Step 1 & 2: City & Salesman state
  const [selectedCityId, setSelectedCityId] = useState<string>(() => {
    if (existingOrder?.cityId) return String(existingOrder.cityId);
    if (preselectedCityId) return String(preselectedCityId);
    if (initialSelectedCustomer?.cityId) {
      return String(initialSelectedCustomer.cityId);
    }
    return "";
  });

  const [selectedSalesmanId, setSelectedSalesmanId] = useState<string>(() => {
    if (existingOrder?.salesmanId) return String(existingOrder.salesmanId);
    if (preselectedSalesmanId) return String(preselectedSalesmanId);
    if (initialSelectedCustomer?.salesmanId) {
      return String(initialSelectedCustomer.salesmanId);
    }
    return "";
  });

  const [showAllSalesmen, setShowAllSalesmen] = useState(false);

  // Step 3: Customer Selection state
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDTO | null>(
    initialSelectedCustomer
  );
  const [customerSearch, setCustomerSearch] = useState("");
  const [filterCustomersByCity, setFilterCustomersByCity] = useState(true);
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false);
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [isPrevOrdersModalOpen, setIsPrevOrdersModalOpen] = useState(false);

  // Step 4 & 5: Product Price Mode & Cart state
  const [defaultPriceTier, setDefaultPriceTier] = useState<
    "retail" | "wholesale"
  >(() => inferPriceTierForCustomer(initialSelectedCustomer?.customerType));

  const [cartItems, setCartItems] = useState<OrderCartItem[]>(() => {
    if (!existingOrder) return [];
    return existingOrder.items.map((it) => ({
      cartKey: `saved-item-${it.id}`,
      existingOrderItemId: it.id,
      productId: it.productId,
      productName: it.productName,
      sku: it.sku,
      barcode: it.barcodeSnapshot,
      categoryName: it.categoryNameSnapshot,
      imageUrl: it.imageUrlSnapshot,
      unit: it.unit,
      availableStock: it.availableStock,
      wholesalePrice: it.wholesalePriceSnapshot,
      retailPrice: it.retailPriceSnapshot,
      priceType: it.priceType,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discountAmount: it.discountAmount,
      notes: it.notes ?? "",
    }));
  });

  // Step 6 & 7: Discounts, Charges, Notes & Status
  const [overallDiscountValue, setOverallDiscountValue] = useState<string>(
    existingOrder && existingOrder.discountAmount > 0
      ? String(existingOrder.discountAmount)
      : ""
  );
  const [overallDiscountMode, setOverallDiscountMode] =
    useState<OverallDiscountMode>("fixed");
  const [additionalCharges, setAdditionalCharges] = useState<string>(
    existingOrder && existingOrder.additionalCharges > 0
      ? String(existingOrder.additionalCharges)
      : ""
  );
  const [orderNotes, setOrderNotes] = useState<string>(
    existingOrder?.notes ?? ""
  );
  const [status, setStatus] = useState<OrderStatus>(
    existingOrder?.status ?? defaultOrderStatus
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    existingOrder?.paymentStatus ?? "unpaid"
  );

  // Mobile view switcher & Review/Save modal state
  const [mobileSection, setMobileSection] = useState<"builder" | "cart">(
    "builder"
  );
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [validationBanner, setValidationBanner] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Exact real-time order calculations (including active Settings tax rules)
  const calculations = useMemo(
    () =>
      calculateOrderTotals({
        items: cartItems.map((item) => ({
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountAmount: item.discountAmount,
        })),
        overallDiscountValue: overallDiscountValue || 0,
        overallDiscountMode,
        additionalCharges: additionalCharges || 0,
        taxPercent: taxConfig?.enableTax ? taxConfig.defaultTaxPercent : 0,
        taxInclusive: taxConfig?.taxInclusivePricing ?? false,
      }),
    [
      cartItems,
      overallDiscountValue,
      overallDiscountMode,
      additionalCharges,
      taxConfig,
    ]
  );

  // Relevant salesmen for the selected city
  const filteredSalesmenOptions = useMemo(() => {
    const cityNum = selectedCityId ? Number(selectedCityId) : null;
    const cityMatched = cityNum
      ? salesmen.filter((s) => s.cityId === cityNum)
      : salesmen;

    const baseList =
      !cityNum || showAllSalesmen || cityMatched.length === 0
        ? salesmen
        : cityMatched;

    // Always include currently selected salesman so its value stays visible
    const selectedNum = selectedSalesmanId ? Number(selectedSalesmanId) : null;
    const ensuredList =
      selectedNum && !baseList.some((s) => s.id === selectedNum)
        ? [
            ...salesmen.filter((s) => s.id === selectedNum),
            ...baseList,
          ]
        : baseList;

    return ensuredList.map((rep) => ({
      value: String(rep.id),
      label: `${rep.name} (${rep.code})${
        rep.cityName ? ` — ${rep.cityName}` : ""
      }${cityNum && rep.cityId === cityNum ? " ★ Assigned" : ""}${
        rep.isActive ? "" : " (Inactive)"
      }`,
    }));
  }, [salesmen, selectedCityId, selectedSalesmanId, showAllSalesmen]);

  // Customer directory search & city filtering
  const visibleCustomers = useMemo(() => {
    const cityNum =
      filterCustomersByCity && selectedCityId ? Number(selectedCityId) : null;
    const q = customerSearch.trim().toLowerCase();

    return customers.filter((c) => {
      if (!c.isActive && c.id !== selectedCustomer?.id) return false;
      if (cityNum && c.cityId !== cityNum) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.shopName && c.shopName.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        c.code.toLowerCase().includes(q)
      );
    });
  }, [
    customers,
    filterCustomersByCity,
    selectedCityId,
    customerSearch,
    selectedCustomer?.id,
  ]);

  const handleSearchCustomersServer = useCallback(async (query: string) => {
    if (!query.trim()) return;
    setIsSearchingCustomers(true);
    try {
      const url = new URL("/api/customers", window.location.origin);
      url.searchParams.set("search", query.trim());
      url.searchParams.set("pageSize", "50");
      const res = await fetch(url.toString(), { cache: "no-store" });
      const payload =
        (await res.json()) as ApiResponse<CustomerListResponse>;
      if (res.ok && payload.success && payload.data) {
        setCustomers((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const item of payload.data!.items) {
            map.set(item.id, item);
          }
          return Array.from(map.values());
        });
      }
    } catch {
      // Ignore transient search error; local filtering still works
    } finally {
      setIsSearchingCustomers(false);
    }
  }, []);

  // Safe City Change Handler — never removes cart items, confirms before clearing incompatible customer
  const handleCityChange = async (nextCityIdStr: string) => {
    const nextCityNum = nextCityIdStr ? Number(nextCityIdStr) : null;
    const nextCityObj = nextCityNum
      ? cities.find((c) => c.id === nextCityNum)
      : null;

    if (
      selectedCustomer &&
      nextCityNum &&
      selectedCustomer.cityId &&
      selectedCustomer.cityId !== nextCityNum
    ) {
      const clearCustomer = await confirm({
        title: "Update Territory Selection?",
        description: `Customer "${selectedCustomer.name}" belongs to ${
          selectedCustomer.cityName || "another city"
        }, while you selected "${
          nextCityObj?.name || "a new city"
        }". Would you like to clear the current customer selection to pick a customer in ${
          nextCityObj?.name || "this city"
        }? Your ${cartItems.length} order item(s) will NOT be removed.`,
        confirmLabel: "Clear Customer & Switch City",
        cancelLabel: "Keep Current Customer",
        tone: "warning",
      });

      setSelectedCityId(nextCityIdStr);
      if (clearCustomer) {
        setSelectedCustomer(null);
      }
    } else {
      setSelectedCityId(nextCityIdStr);
    }

    // Suggest relevant city salesman if none selected or if previous salesman belongs to another city
    if (nextCityNum) {
      const cityReps = salesmen.filter(
        (s) => s.isActive && s.cityId === nextCityNum
      );
      const currentRep = selectedSalesmanId
        ? salesmen.find((s) => s.id === Number(selectedSalesmanId))
        : null;

      if (cityReps.length > 0 && (!currentRep || currentRep.cityId !== nextCityNum)) {
        setSelectedSalesmanId(String(cityReps[0].id));
      }
    }
  };

  // Selecting a customer syncs missing City / Salesman defaults & Price Tier
  const handleSelectCustomer = (cust: CustomerDTO) => {
    setSelectedCustomer(cust);
    setValidationBanner(null);

    if (!selectedCityId && cust.cityId) {
      setSelectedCityId(String(cust.cityId));
    }
    if (!selectedSalesmanId && cust.salesmanId) {
      setSelectedSalesmanId(String(cust.salesmanId));
    } else if (
      !selectedSalesmanId &&
      (selectedCityId || cust.cityId)
    ) {
      const targetCity = selectedCityId
        ? Number(selectedCityId)
        : cust.cityId;
      const matchingRep = salesmen.find(
        (s) => s.isActive && s.cityId === targetCity
      );
      if (matchingRep) {
        setSelectedSalesmanId(String(matchingRep.id));
      }
    }

    setDefaultPriceTier(inferPriceTierForCustomer(cust.customerType));
  };

  // Cart Operations
  const handleAddProductToCart = useCallback(
    (product: ProductDTO, chosenPriceType: OrderItemPriceType) => {
      setValidationBanner(null);
      const appliedPrice =
        chosenPriceType === "wholesale"
          ? product.wholesalePrice
          : product.retailPrice;

      setCartItems((prev) => {
        const existingIdx = prev.findIndex(
          (it) =>
            it.productId === product.id && it.priceType === chosenPriceType
        );

        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = {
            ...updated[existingIdx],
            quantity: updated[existingIdx].quantity + 1,
          };
          return updated;
        }

        const newItem: OrderCartItem = {
          cartKey: `prod-${product.id}-${chosenPriceType}-${Date.now()}`,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          barcode: product.barcode,
          categoryName: product.categoryName,
          imageUrl: product.imageUrl,
          unit: product.unit,
          availableStock: product.currentStock,
          wholesalePrice: product.wholesalePrice,
          retailPrice: product.retailPrice,
          priceType: chosenPriceType,
          quantity: 1,
          unitPrice: appliedPrice,
          discountAmount: 0,
          notes: "",
        };
        return [...prev, newItem];
      });

      toast.info(
        `Added ${product.name}`,
        `1 ${product.unit} at ${formatCurrency(appliedPrice)} (${chosenPriceType})`
      );
    },
    [toast]
  );

  const handleUpdateQuantity = useCallback(
    (cartKey: string, nextQty: number) => {
      setCartItems((prev) =>
        prev.map((it) =>
          it.cartKey === cartKey
            ? { ...it, quantity: Math.max(1, Math.trunc(nextQty)) }
            : it
        )
      );
    },
    []
  );

  const handleRemoveCartItem = useCallback((cartKey: string) => {
    setCartItems((prev) => prev.filter((it) => it.cartKey !== cartKey));
  }, []);

  const handleClearCart = async () => {
    const ok = await confirm({
      title: "Clear Order Cart?",
      description: `Remove all ${cartItems.length} product(s) from this order cart?`,
      confirmLabel: "Clear Cart",
      cancelLabel: "Keep Items",
      tone: "danger",
    });
    if (ok) {
      setCartItems([]);
    }
  };

  const handleChangeItemPrice = useCallback(
    (cartKey: string, nextPrice: number, priceType: OrderItemPriceType) => {
      setCartItems((prev) =>
        prev.map((it) =>
          it.cartKey === cartKey
            ? { ...it, unitPrice: Math.max(0, nextPrice), priceType }
            : it
        )
      );
    },
    []
  );

  const handleChangeItemDiscount = useCallback(
    (cartKey: string, nextDiscount: number) => {
      setCartItems((prev) =>
        prev.map((it) =>
          it.cartKey === cartKey
            ? { ...it, discountAmount: Math.max(0, nextDiscount) }
            : it
        )
      );
    },
    []
  );

  const handleChangeItemNotes = useCallback(
    (cartKey: string, nextNotes: string) => {
      setCartItems((prev) =>
        prev.map((it) =>
          it.cartKey === cartKey ? { ...it, notes: nextNotes } : it
        )
      );
    },
    []
  );

  const handleOpenReview = () => {
    setValidationBanner(null);
    setSaveError(null);

    if (!selectedCustomer) {
      setValidationBanner(
        "Please select a customer (or create a new customer) before reviewing the order."
      );
      setMobileSection("builder");
      return;
    }

    if (cartItems.length === 0) {
      setValidationBanner(
        "Please add at least one product to the cart before reviewing the order."
      );
      return;
    }

    setIsPreviewOpen(true);
  };

  const handleConfirmSaveOrder = async () => {
    if (!selectedCustomer || cartItems.length === 0) return;

    setIsSaving(true);
    setSaveError(null);

    try {
      const endpoint = existingOrder
        ? `/api/orders/${existingOrder.id}`
        : "/api/orders";
      const method = existingOrder ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          cityId: selectedCityId ? Number(selectedCityId) : null,
          salesmanId: selectedSalesmanId ? Number(selectedSalesmanId) : null,
          status,
          paymentStatus,
          overallDiscountValue: Number.parseFloat(overallDiscountValue || "0") || 0,
          overallDiscountMode,
          additionalCharges: Number.parseFloat(additionalCharges || "0") || 0,
          notes: orderNotes.trim() || null,
          items: cartItems.map((it) => ({
            existingOrderItemId: it.existingOrderItemId ?? null,
            productId: it.productId,
            productName: it.productName,
            sku: it.sku,
            barcodeSnapshot: it.barcode,
            categoryNameSnapshot: it.categoryName,
            imageUrlSnapshot: it.imageUrl,
            unit: it.unit,
            priceType: it.priceType,
            wholesalePriceSnapshot: it.wholesalePrice,
            retailPriceSnapshot: it.retailPrice,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            discountAmount: it.discountAmount,
            notes: it.notes.trim() || null,
          })),
        }),
      });

      const payload = (await response.json()) as ApiResponse<OrderDetailsDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to save order.");
      }

      toast.success(
        isEditing ? "Order Updated" : "Order Saved Successfully",
        `Order ${payload.data.orderNumber} (${formatCurrency(
          payload.data.totalAmount
        )}) saved.`
      );

      setIsPreviewOpen(false);
      router.push(`/orders/${payload.data.id}`);
      router.refresh();
    } catch (err) {
      setSaveError(getErrorMessage(err, "Unable to save order."));
    } finally {
      setIsSaving(false);
    }
  };

  const resolvedCityName = useMemo(() => {
    if (!selectedCityId) return selectedCustomer?.cityName ?? null;
    return (
      cities.find((c) => c.id === Number(selectedCityId))?.name ??
      existingOrder?.cityName ??
      null
    );
  }, [selectedCityId, cities, selectedCustomer?.cityName, existingOrder?.cityName]);

  const resolvedSalesmanName = useMemo(() => {
    if (!selectedSalesmanId) return null;
    return (
      salesmen.find((s) => s.id === Number(selectedSalesmanId))?.name ??
      existingOrder?.salesmanName ??
      null
    );
  }, [selectedSalesmanId, salesmen, existingOrder?.salesmanName]);

  return (
    <div className="space-y-5 pb-16 xl:pb-0">
      <PageHeader
        title={
          isEditing
            ? `Edit Order ${existingOrder?.orderNumber}`
            : "Create Sales Order"
        }
        description={
          isEditing
            ? "Modify customer, salesman, city, quantities, discounts, or notes. Historical snapshots remain protected."
            : "Select territory, salesman, and customer, add products to your cart, review calculations, and save."
        }
        badge={{
          label: isEditing ? "Reopened Order" : "Fast Order Entry",
          variant: isEditing ? "navy" : "primary",
        }}
        actions={
          <Link href={isEditing && existingOrder ? `/orders/${existingOrder.id}` : "/orders"}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              {isEditing ? "Back to Order" : "All Orders"}
            </Button>
          </Link>
        }
      />

      {/* Workflow Step Progress Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
            selectedCityId || selectedSalesmanId
              ? "border-blue-200 bg-blue-50/70 text-blue-800"
              : "border-slate-200 bg-white text-slate-600"
          )}
        >
          <MapPin className="h-4 w-4 shrink-0 text-blue-600" />
          <span className="truncate">
            1. {resolvedCityName || "Select City & Rep"}
          </span>
        </div>

        <div
          className={cn(
            "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
            selectedCustomer
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
              : "border-slate-200 bg-white text-slate-600"
          )}
        >
          <Users className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="truncate">
            2. {selectedCustomer ? selectedCustomer.name : "Select Customer"}
          </span>
        </div>

        <div
          className={cn(
            "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
            cartItems.length > 0
              ? "border-blue-200 bg-blue-50/70 text-blue-800"
              : "border-slate-200 bg-white text-slate-600"
          )}
        >
          <ShoppingCart className="h-4 w-4 shrink-0 text-blue-600" />
          <span className="truncate">
            3. Cart ({calculations.totalItemsCount} items)
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenReview}
          className="flex items-center justify-between gap-2 rounded-xl border border-[#0F172A] bg-[#0F172A] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#1E293B] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-400" />
            <span>4. Review &amp; Save</span>
          </span>
          <span className="tabular-nums text-blue-300">
            {formatCurrency(calculations.grandTotal)}
          </span>
        </button>
      </div>

      {validationBanner && (
        <ErrorAlert title="Order Incomplete" message={validationBanner} />
      )}

      {/* Mobile Workspace Switcher (< xl) */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs xl:hidden">
        <button
          type="button"
          onClick={() => setMobileSection("builder")}
          className={cn(
            "flex items-center justify-center gap-2 min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
            mobileSection === "builder"
              ? "bg-[#0F172A] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Customer &amp; Products</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileSection("cart")}
          className={cn(
            "flex items-center justify-center gap-2 min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
            mobileSection === "cart"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <ShoppingCart className="h-4 w-4" />
          <span>
            Cart ({calculations.totalItemsCount}) •{" "}
            {formatCurrency(calculations.grandTotal)}
          </span>
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left Column (7 cols on XL): City/Salesman + Customer Selection + Product Catalog */}
        <div
          className={cn(
            "space-y-6 xl:col-span-7",
            mobileSection === "cart" && "hidden xl:block"
          )}
        >
          {/* Step 1 & 2: City & Salesman Selection Card */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="h-4.5 w-4.5 text-blue-600" />
                  <span>Territory &amp; Salesman Selection</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a city to view relevant salesmen, or adjust salesman as
                  needed
                </p>
              </div>
              {selectedCityId && (
                <button
                  type="button"
                  onClick={() => setShowAllSalesmen((prev) => !prev)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  {showAllSalesmen
                    ? "Show city salesmen only"
                    : "Show salesmen from all cities"}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Select City" htmlFor="order-city-select">
                <Select
                  id="order-city-select"
                  value={selectedCityId}
                  onChange={(e) => void handleCityChange(e.target.value)}
                  options={[
                    { value: "", label: "All Cities / Unassigned" },
                    ...cities
                      .filter(
                        (c) =>
                          c.isActive || String(c.id) === selectedCityId
                      )
                      .map((c) => ({
                        value: String(c.id),
                        label: `${c.name} (${c.customerCount} customers)`,
                      })),
                  ]}
                />
              </FormField>

              <FormField
                label="Select Salesman"
                htmlFor="order-salesman-select"
              >
                <Select
                  id="order-salesman-select"
                  value={selectedSalesmanId}
                  onChange={(e) => setSelectedSalesmanId(e.target.value)}
                  options={[
                    { value: "", label: "Direct Order / No Salesman" },
                    ...filteredSalesmenOptions,
                  ]}
                />
              </FormField>
            </div>
          </Card>

          {/* Step 3: Customer Selection Card */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="h-4.5 w-4.5 text-blue-600" />
                  <span>Customer Selection</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Search customer by name, shop, or phone — or create a new
                  customer directly
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setIsNewCustomerModalOpen(true)}
                leftIcon={<UserPlus className="h-4 w-4" />}
              >
                New Customer
              </Button>
            </div>

            {/* Selected Customer Details Banner */}
            {selectedCustomer ? (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {selectedCustomer.name}
                      </span>
                      <Badge variant="primary">
                        {selectedCustomer.customerType}
                      </Badge>
                      <span className="font-mono text-xs text-slate-400">
                        {selectedCustomer.code}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {selectedCustomer.shopName && (
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <Store className="h-3.5 w-3.5 text-blue-600" />
                          {selectedCustomer.shopName}
                        </span>
                      )}
                      {selectedCustomer.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {selectedCustomer.phone}
                        </span>
                      )}
                      {selectedCustomer.cityName && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {selectedCustomer.cityName}
                        </span>
                      )}
                      {selectedCustomer.salesmanName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                          Rep: {selectedCustomer.salesmanName}
                        </span>
                      )}
                    </div>

                    {selectedCustomer.address && (
                      <p className="text-xs text-slate-500 pt-0.5 leading-relaxed">
                        Address: {selectedCustomer.address}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setIsPrevOrdersModalOpen(true)}
                      leftIcon={<History className="h-3.5 w-3.5 text-blue-600" />}
                    >
                      Previous Orders ({selectedCustomer.totalOrders})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelectedCustomer(null)}
                    >
                      Change
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-blue-200/60 text-xs">
                  <span className="text-slate-600">
                    Total Purchases:{" "}
                    <strong className="text-slate-900 tabular-nums">
                      {formatCurrency(selectedCustomer.totalPurchases)}
                    </strong>
                  </span>
                  <span className="text-slate-600">
                    Outstanding Balance:{" "}
                    <strong
                      className={cn(
                        "tabular-nums",
                        selectedCustomer.outstandingBalance > 0
                          ? "text-amber-700"
                          : "text-emerald-700"
                      )}
                    >
                      {formatCurrency(selectedCustomer.outstandingBalance)}
                    </strong>
                  </span>
                </div>
              </div>
            ) : (
              /* Customer Search & Picker List */
              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <SearchInput
                      value={customerSearch}
                      onChange={setCustomerSearch}
                      onDebouncedChange={(q) =>
                        void handleSearchCustomersServer(q)
                      }
                      isLoading={isSearchingCustomers}
                      placeholder="Search customer by Name, Shop Name, or Phone..."
                    />
                  </div>

                  {selectedCityId && (
                    <button
                      type="button"
                      onClick={() => setFilterCustomersByCity((prev) => !prev)}
                      className={cn(
                        "min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                        filterCustomersByCity
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      )}
                    >
                      {filterCustomersByCity
                        ? `In ${resolvedCityName || "Selected City"}`
                        : "Showing All Cities"}
                    </button>
                  )}
                </div>

                {visibleCustomers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center space-y-2.5">
                    <p className="text-xs sm:text-sm font-semibold text-slate-800">
                      No matching customers found
                    </p>
                    <p className="text-xs text-slate-500">
                      {selectedCityId && filterCustomersByCity
                        ? "No customers matched in the selected city. Show all cities or create a new customer."
                        : "Create a new customer right here and continue your order seamlessly."}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {selectedCityId && filterCustomersByCity && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setFilterCustomersByCity(false)}
                        >
                          Show Customers From All Cities
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => setIsNewCustomerModalOpen(true)}
                        leftIcon={<UserPlus className="h-4 w-4" />}
                      >
                        Create New Customer
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {visibleCustomers.slice(0, 30).map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => handleSelectCustomer(cust)}
                        className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-blue-50/50 sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {cust.name}
                            </span>
                            <Badge variant="primary" className="text-[10px] py-0">
                              {cust.customerType}
                            </Badge>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                            {cust.shopName && (
                              <span className="font-medium text-slate-700">
                                {cust.shopName}
                              </span>
                            )}
                            {cust.phone && <span>{cust.phone}</span>}
                            {cust.address && (
                              <span className="truncate max-w-[220px]">
                                {cust.address}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1 shrink-0 text-xs">
                          <span className="text-slate-500">
                            {cust.cityName || "No City"}
                          </span>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            Bal: {formatCurrency(cust.outstandingBalance)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Step 4: Product Selection Catalog */}
          <ProductSelectorPanel
            initialProducts={initialProducts}
            categories={categories}
            defaultPriceTier={defaultPriceTier}
            onDefaultPriceTierChange={setDefaultPriceTier}
            cartItems={cartItems}
            onAddProduct={handleAddProductToCart}
          />
        </div>

        {/* Right Column (5 cols on XL): Sticky Shopping Cart & Order Summary */}
        <div
          className={cn(
            "xl:col-span-5 xl:sticky xl:top-20",
            mobileSection === "builder" && "hidden xl:block"
          )}
        >
          <OrderCartPanel
            items={cartItems}
            calculations={calculations}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => void handleClearCart()}
            onChangeItemPrice={handleChangeItemPrice}
            onChangeItemDiscount={handleChangeItemDiscount}
            onChangeItemNotes={handleChangeItemNotes}
            overallDiscountValue={overallDiscountValue}
            onOverallDiscountValueChange={setOverallDiscountValue}
            overallDiscountMode={overallDiscountMode}
            onOverallDiscountModeChange={setOverallDiscountMode}
            additionalCharges={additionalCharges}
            onAdditionalChargesChange={setAdditionalCharges}
            orderNotes={orderNotes}
            onOrderNotesChange={setOrderNotes}
            status={status}
            onStatusChange={setStatus}
            paymentStatus={paymentStatus}
            onPaymentStatusChange={setPaymentStatus}
            onOpenReview={handleOpenReview}
            isEditing={isEditing}
            taxLabel={taxConfig?.taxLabel}
          />
        </div>
      </div>

      {/* Android / Mobile Floating Sticky Cart Summary Bar */}
      {cartItems.length > 0 && (
        <div className="fixed inset-x-3 bottom-[68px] z-30 xl:hidden">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0F172A] px-4 py-3 text-white shadow-xl shadow-slate-900/25">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-300">
                {formatNumber(calculations.totalItemsCount)} product
                {calculations.totalItemsCount === 1 ? "" : "s"} (
                {formatNumber(calculations.totalUnitsQuantity)} units)
              </p>
              <p className="text-base font-extrabold text-blue-400 tabular-nums">
                {formatCurrency(calculations.grandTotal)}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mobileSection === "builder" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setMobileSection("cart")}
                  leftIcon={<ShoppingCart className="h-4 w-4" />}
                >
                  Open Cart
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={handleOpenReview}
                leftIcon={<Eye className="h-4 w-4" />}
              >
                Review
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Create Customer Modal — Auto-selects and returns directly to Order Creation */}
      <CustomerFormModal
        isOpen={isNewCustomerModalOpen}
        onClose={() => setIsNewCustomerModalOpen(false)}
        editingCustomer={null}
        cities={cities}
        salesmen={salesmen}
        defaultCityId={selectedCityId ? Number(selectedCityId) : null}
        defaultSalesmanId={
          selectedSalesmanId ? Number(selectedSalesmanId) : null
        }
        onCityCreated={(newCity) => setCities((prev) => [...prev, newCity])}
        onSaved={(createdCustomer) => {
          setCustomers((prev) => [createdCustomer, ...prev]);
          handleSelectCustomer(createdCustomer);
        }}
      />

      {/* Customer Previous Orders Modal */}
      <CustomerPreviousOrdersModal
        isOpen={isPrevOrdersModalOpen}
        onClose={() => setIsPrevOrdersModalOpen(false)}
        customer={selectedCustomer}
      />

      {/* Pre-Save Order Preview & Confirmation Modal */}
      <OrderPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        onConfirmSave={() => void handleConfirmSaveOrder()}
        isSaving={isSaving}
        isEditing={isEditing}
        orderNumber={existingOrder?.orderNumber}
        customer={selectedCustomer}
        cityName={resolvedCityName}
        salesmanName={resolvedSalesmanName}
        status={status}
        paymentStatus={paymentStatus}
        notes={orderNotes}
        items={cartItems}
        calculations={calculations}
        saveError={saveError}
      />
    </div>
  );
}
