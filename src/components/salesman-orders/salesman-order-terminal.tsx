"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Barcode,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Eye,
  History,
  Lock,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Minus,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderItemPriceType } from "@/db/schema";
import type { CategoryWithStats } from "@/services/category.service";
import type { CityWithStats } from "@/services/city.service";
import type {
  CustomerDTO,
  CustomerListResponse,
  CustomerSearchField,
} from "@/services/customer.service";
import type {
  ProductDTO,
  ProductListResponse,
  ProductSearchField,
} from "@/services/product.service";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { VerifiedSalesmanSession } from "@/services/salesman-auth.service";
import type { ApiResponse } from "@/lib/errors";
import {
  calculateOrderTotals,
  fromCents,
  toCents,
  type OverallDiscountMode,
} from "@/lib/order-calculations";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-state";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select, Textarea } from "@/components/forms";
import { SearchInput } from "@/components/search";
import { ProductThumbnail } from "@/components/products/product-badges";
import { CustomerPreviousOrdersModal } from "@/components/orders/customer-previous-orders-modal";
import { WhatsAppShareButton } from "@/components/orders/whatsapp-share-button";
import { SalesmanPolicyModal } from "@/components/salesmen/salesman-policy-modal";
import type { OrderCartItem } from "@/components/orders/order-types";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import {
  SalesmanLoginCard,
  type ActiveSalesmanLoginOption,
} from "./salesman-login-card";
import { SalesmanNewCustomerModal } from "./salesman-new-customer-modal";
import { SalesmanMyOrdersPanel } from "./salesman-my-orders-panel";

export interface SalesmanOrderTerminalProps {
  initialSession: VerifiedSalesmanSession | null;
  activeSalesmen: ActiveSalesmanLoginOption[];
  cities: CityWithStats[];
  categories: CategoryWithStats[];
  initialProducts: ProductDTO[];
}

function createIdempotencyKey(): string {
  const rand = Math.random().toString(36).slice(2, 11);
  return `sm-ord-${Date.now()}-${rand}`;
}

function inferTierFromCustomer(type?: string | null): "retail" | "wholesale" {
  const lower = (type ?? "").toLowerCase();
  if (lower.includes("wholesale") || lower.includes("distributor")) {
    return "wholesale";
  }
  return "retail";
}

export function SalesmanOrderTerminal({
  initialSession,
  activeSalesmen,
  cities,
  categories,
  initialProducts,
}: SalesmanOrderTerminalProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [session, setSession] = useState<VerifiedSalesmanSession | null>(
    initialSession
  );

  // Territory & Customer state
  const [selectedCityId, setSelectedCityId] = useState<string>(() =>
    initialSession?.salesman.cityId
      ? String(initialSession.salesman.cityId)
      : ""
  );
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerDTO | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerSearchField, setCustomerSearchField] =
    useState<CustomerSearchField>("all");
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [isNewCustomerOpen, setIsNewCustomerOpen] = useState(false);
  const [isPrevOrdersOpen, setIsPrevOrdersOpen] = useState(false);

  // Products & Search state
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [productSearch, setProductSearch] = useState("");
  const [productSearchField, setProductSearchField] =
    useState<ProductSearchField>("all");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [defaultPriceTier, setDefaultPriceTier] = useState<
    "retail" | "wholesale"
  >("retail");
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);

  // Cart & Discounts state
  const [cartItems, setCartItems] = useState<OrderCartItem[]>([]);
  const [expandedItemExtras, setExpandedItemExtras] = useState<
    Record<string, boolean>
  >({});
  const [overallDiscountValue, setOverallDiscountValue] = useState<string>("");
  const [overallDiscountMode, setOverallDiscountMode] =
    useState<OverallDiscountMode>("fixed");
  const [additionalCharges, setAdditionalCharges] = useState<string>("");
  const [orderNotes, setOrderNotes] = useState<string>("");

  // Terminal Mode & Mobile Tab state
  const [terminalMode, setTerminalMode] = useState<"create" | "my-orders">(
    "create"
  );
  const [mobileTab, setMobileTab] = useState<"take-order" | "cart">(
    "take-order"
  );
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isPolicyOpen, setIsPolicyOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] =
    useState<OrderDetailsDTO | null>(null);

  // Duplicate submission guard (idempotency token + synchronous lock ref)
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const submissionLockRef = useRef<boolean>(false);

  const loadAuthorizedCustomers = useCallback(
    async (opts?: {
      search?: string;
      searchField?: CustomerSearchField;
      cityId?: string;
    }) => {
      if (!session) return;
      setIsLoadingCustomers(true);
      try {
        const url = new URL("/api/salesman-customers", window.location.origin);
        const q = opts?.search ?? customerSearch;
        const field = opts?.searchField ?? customerSearchField;
        const cId = opts?.cityId ?? selectedCityId;

        if (q.trim()) url.searchParams.set("search", q.trim());
        if (field !== "all") url.searchParams.set("searchField", field);
        if (cId) url.searchParams.set("cityId", cId);

        const res = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<CustomerListResponse>;
        if (res.ok && payload.success && payload.data) {
          setCustomers(payload.data.items);
        }
      } catch {
        // Non-blocking customer directory fetch
      } finally {
        setIsLoadingCustomers(false);
      }
    },
    [session, customerSearch, customerSearchField, selectedCityId]
  );

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/salesman-auth", { cache: "no-store" });
      const payload = (await res.json()) as ApiResponse<{
        session: VerifiedSalesmanSession | null;
      }>;
      if (res.ok && payload.success) {
        setSession(payload.data?.session ?? null);
      }
    } catch {
      // Ignore refresh error
    }
  }, []);

  const activeSalesmanId = session?.salesman.id ?? null;

  useEffect(() => {
    if (!activeSalesmanId) return;
    const controller = new AbortController();

    async function syncTerritoryCustomers() {
      try {
        const url = new URL("/api/salesman-customers", window.location.origin);
        if (selectedCityId) url.searchParams.set("cityId", selectedCityId);
        const res = await fetch(url.toString(), {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload =
          (await res.json()) as ApiResponse<CustomerListResponse>;
        if (!controller.signal.aborted && res.ok && payload.success && payload.data) {
          setCustomers(payload.data.items);
        }
      } catch {
        // Ignore aborted or transient fetch
      }
    }

    void syncTerritoryCustomers();
    return () => controller.abort();
  }, [activeSalesmanId, selectedCityId]);

  const fetchProducts = useCallback(
    async (opts?: {
      search?: string;
      searchField?: ProductSearchField;
      categoryId?: string;
    }) => {
      setIsLoadingProducts(true);
      try {
        const q = opts?.search ?? productSearch;
        const field = opts?.searchField ?? productSearchField;
        const cat = opts?.categoryId ?? selectedCategoryId;

        const url = new URL("/api/products", window.location.origin);
        url.searchParams.set("status", "active");
        url.searchParams.set("pageSize", "60");
        if (q.trim()) url.searchParams.set("search", q.trim());
        if (field !== "all") url.searchParams.set("searchField", field);
        if (cat !== "all") url.searchParams.set("categoryId", cat);

        const res = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await res.json()) as ApiResponse<ProductListResponse>;
        if (res.ok && payload.success && payload.data) {
          setProducts(payload.data.items);
        }
      } catch {
        // Ignore transient product search failure
      } finally {
        setIsLoadingProducts(false);
      }
    },
    [productSearch, productSearchField, selectedCategoryId]
  );

  const calculations = useMemo(
    () =>
      calculateOrderTotals({
        items: cartItems.map((it) => ({
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountAmount: it.discountAmount,
        })),
        overallDiscountValue: overallDiscountValue || 0,
        overallDiscountMode,
        additionalCharges: additionalCharges || 0,
      }),
    [cartItems, overallDiscountValue, overallDiscountMode, additionalCharges]
  );

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<number, number>();
    for (const it of cartItems) {
      if (it.productId) {
        map.set(it.productId, (map.get(it.productId) ?? 0) + it.quantity);
      }
    }
    return map;
  }, [cartItems]);

  // Client-side pre-validation of discounts & stock limits (mirrors strict backend rules)
  const authorizationCheck = useMemo(() => {
    if (!session) return { valid: true, issues: [] as string[] };
    const perms = session.permissions;
    const issues: string[] = [];

    for (let i = 0; i < cartItems.length; i += 1) {
      const item = cartItems[i];
      const line = calculations.lines[i];
      if (!line) continue;

      if (
        perms.enforceStockLimit &&
        item.availableStock !== null &&
        (cartQtyByProductId.get(item.productId ?? -1) ?? line.quantity) >
          item.availableStock
      ) {
        issues.push(
          `Insufficient stock for "${item.productName}": requested ${
            cartQtyByProductId.get(item.productId ?? -1) ?? line.quantity
          } ${item.unit}, available ${item.availableStock} ${item.unit}.`
        );
      }

      const itemDiscCents = toCents(line.discountAmount);
      if (itemDiscCents > 0) {
        if (
          !perms.allowItemDiscount ||
          perms.effectiveMaxItemDiscountPercent <= 0
        ) {
          issues.push(
            `Product-level discounts are disabled by Owner/Admin ("${item.productName}").`
          );
        } else {
          const maxDiscCents = Math.round(
            (toCents(line.lineGross) * perms.effectiveMaxItemDiscountPercent) /
              100
          );
          if (itemDiscCents > maxDiscCents) {
            issues.push(
              `Discount on "${item.productName}" exceeds max ${
                perms.effectiveMaxItemDiscountPercent
              }% (${formatCurrency(fromCents(maxDiscCents))}).`
            );
          }
        }
      }
    }

    const orderDiscCents = toCents(calculations.overallDiscountAmount);
    if (orderDiscCents > 0) {
      if (
        !perms.allowOrderDiscount ||
        perms.effectiveMaxOrderDiscountPercent <= 0
      ) {
        issues.push("Order-level discounts are disabled by Owner/Admin.");
      } else {
        const maxPctCents = Math.round(
          (toCents(calculations.subtotal) *
            perms.effectiveMaxOrderDiscountPercent) /
            100
        );
        const maxAmtCents = toCents(perms.maxOrderDiscountAmount);
        const capCents =
          maxAmtCents > 0 ? Math.min(maxPctCents, maxAmtCents) : maxPctCents;

        if (orderDiscCents > capCents) {
          issues.push(
            `Order discount (${formatCurrency(
              calculations.overallDiscountAmount
            )}) exceeds authorized limit (${formatCurrency(
              fromCents(capCents)
            )}).`
          );
        }
      }
    }

    return {
      valid: issues.length === 0,
      issues: Array.from(new Set(issues)),
    };
  }, [session, cartItems, calculations, cartQtyByProductId]);

  if (!session) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Salesman Order Terminal
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Sign in with your verified Salesman account to begin taking field
              orders.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<ShieldCheck className="h-4 w-4 text-blue-600" />}
            onClick={() => setIsPolicyOpen(true)}
          >
            Admin Policy
          </Button>
        </div>

        <SalesmanLoginCard
          activeSalesmen={activeSalesmen}
          onAuthenticated={(verifiedSession) => {
            setSession(verifiedSession);
            setSelectedCityId(
              verifiedSession.salesman.cityId
                ? String(verifiedSession.salesman.cityId)
                : ""
            );
            setSelectedCustomer(null);
            setCartItems([]);
            idempotencyKeyRef.current = createIdempotencyKey();
          }}
        />

        <SalesmanPolicyModal
          isOpen={isPolicyOpen}
          onClose={() => setIsPolicyOpen(false)}
        />
      </div>
    );
  }

  const { salesman, permissions } = session;
  const canSelectCity =
    permissions.effectiveAllowCitySelection || salesman.cityId === null;

  const activeCityName = selectedCityId
    ? cities.find((c) => c.id === Number(selectedCityId))?.name ??
      salesman.cityName
    : salesman.cityName;

  const handleLogout = async () => {
    try {
      await fetch("/api/salesman-auth", { method: "DELETE" });
      setSession(null);
      setSelectedCustomer(null);
      setCartItems([]);
      toast.info("Signed Out", "Salesman session ended safely.");
    } catch (err) {
      toast.error("Sign-Out Error", getErrorMessage(err));
    }
  };

  const handleCitySelectionChange = async (nextCityId: string) => {
    if (
      selectedCustomer &&
      nextCityId &&
      selectedCustomer.cityId &&
      String(selectedCustomer.cityId) !== nextCityId
    ) {
      const ok = await confirm({
        title: "Switch City Territory?",
        description: `Customer "${selectedCustomer.name}" belongs to ${
          selectedCustomer.cityName || "another city"
        }. Clear customer selection to pick a customer in the new city? Your cart items will stay intact.`,
        confirmLabel: "Switch City & Clear Customer",
        cancelLabel: "Keep Current Customer",
        tone: "warning",
      });
      setSelectedCityId(nextCityId);
      if (ok) {
        setSelectedCustomer(null);
      }
      return;
    }
    setSelectedCityId(nextCityId);
  };

  const handleSelectCustomer = (cust: CustomerDTO) => {
    setSelectedCustomer(cust);
    setValidationError(null);
    if (canSelectCity && !selectedCityId && cust.cityId) {
      setSelectedCityId(String(cust.cityId));
    }
    setDefaultPriceTier(inferTierFromCustomer(cust.customerType));
  };

  const handleAddProduct = (
    product: ProductDTO,
    priceTier: OrderItemPriceType
  ) => {
    setValidationError(null);

    if (permissions.enforceStockLimit && product.currentStock <= 0) {
      toast.warning(
        "Out of Stock",
        `"${product.name}" currently has 0 available stock.`
      );
      return;
    }

    const currentInCart = cartQtyByProductId.get(product.id) ?? 0;
    if (
      permissions.enforceStockLimit &&
      currentInCart + 1 > product.currentStock
    ) {
      toast.warning(
        "Stock Limit Reached",
        `Only ${product.currentStock} ${product.unit} available for "${product.name}".`
      );
      return;
    }

    const appliedPrice =
      priceTier === "wholesale" ? product.wholesalePrice : product.retailPrice;

    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) => it.productId === product.id && it.priceType === priceTier
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + 1,
        };
        return next;
      }

      return [
        ...prev,
        {
          cartKey: `sm-item-${product.id}-${priceTier}-${Date.now()}`,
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
          priceType: priceTier,
          quantity: 1,
          unitPrice: appliedPrice,
          discountAmount: 0,
          notes: "",
        },
      ];
    });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter") return;
    const q = productSearch.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) =>
        p.sku.toLowerCase() === q ||
        (p.barcode && p.barcode.toLowerCase() === q)
    );
    if (exact) {
      e.preventDefault();
      handleAddProduct(exact, defaultPriceTier);
      setProductSearch("");
      void fetchProducts({ search: "" });
    }
  };

  const handleQuantityChange = (cartKey: string, nextQty: number) => {
    const cleanQty = Math.max(1, Math.trunc(nextQty));
    setCartItems((prev) =>
      prev.map((it) =>
        it.cartKey === cartKey ? { ...it, quantity: cleanQty } : it
      )
    );
  };

  const handlePriceSwitch = (
    cartKey: string,
    nextPrice: number,
    priceType: OrderItemPriceType
  ) => {
    setCartItems((prev) =>
      prev.map((it) =>
        it.cartKey === cartKey
          ? { ...it, unitPrice: Math.max(0, nextPrice), priceType }
          : it
      )
    );
  };

  const handleOpenReview = () => {
    setValidationError(null);
    setSubmitError(null);

    if (!selectedCustomer) {
      setValidationError(
        "Please select a customer (or create a new customer) before submitting."
      );
      setMobileTab("take-order");
      return;
    }

    if (cartItems.length === 0) {
      setValidationError(
        "Please add at least one product to the cart before submitting."
      );
      return;
    }

    if (!authorizationCheck.valid) {
      setValidationError(authorizationCheck.issues[0]);
      return;
    }

    setIsReviewOpen(true);
  };

  const handleSubmitOrder = async () => {
    if (!selectedCustomer || cartItems.length === 0) return;
    if (submissionLockRef.current) return;

    submissionLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/salesman-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          cityId: selectedCityId ? Number(selectedCityId) : null,
          overallDiscountValue:
            Number.parseFloat(overallDiscountValue || "0") || 0,
          overallDiscountMode,
          additionalCharges: Number.parseFloat(additionalCharges || "0") || 0,
          notes: orderNotes.trim() || null,
          idempotencyKey: idempotencyKeyRef.current,
          items: cartItems.map((it) => ({
            productId: it.productId,
            priceType: it.priceType,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            discountAmount: it.discountAmount,
            notes: it.notes.trim() || null,
          })),
        }),
      });

      const payload = (await response.json()) as ApiResponse<{
        order: OrderDetailsDTO;
        duplicatePrevented: boolean;
      }>;

      if (!response.ok || !payload.success || !payload.data?.order) {
        throw new Error(
          payload.error?.message ?? "Order validation or submission failed."
        );
      }

      const saved = payload.data.order;
      setIsReviewOpen(false);
      setSubmittedOrder(saved);

      // Refresh product stock list in background
      void fetchProducts();

      toast.success(
        payload.data.duplicatePrevented
          ? "Order Already Recorded"
          : "Order Submitted Centrally",
        `Order ${saved.orderNumber} (${formatCurrency(
          saved.totalAmount
        )}) linked to ${salesman.name}.`
      );
    } catch (err) {
      setSubmitError(getErrorMessage(err, "Unable to submit order."));
    } finally {
      setIsSubmitting(false);
      submissionLockRef.current = false;
    }
  };

  const handleStartNextOrder = () => {
    setSubmittedOrder(null);
    setSelectedCustomer(null);
    setCartItems([]);
    setOverallDiscountValue("");
    setAdditionalCharges("");
    setOrderNotes("");
    setExpandedItemExtras({});
    setValidationError(null);
    setSubmitError(null);
    setMobileTab("take-order");
    idempotencyKeyRef.current = createIdempotencyKey();
  };

  // Post-Submission Order Confirmation Receipt Screen
  if (submittedOrder) {
    const statusMeta =
      APP_CONFIG.orders.statuses[submittedOrder.status] ??
      APP_CONFIG.orders.statuses.pending;

    return (
      <div className="mx-auto max-w-2xl py-4 space-y-5">
        <Card className="p-6 sm:p-8 space-y-5 border-emerald-200">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  Order Submitted Successfully
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Centrally saved &amp; verified under {salesman.name} (
                  {salesman.code})
                </p>
              </div>
            </div>
            <Badge variant={statusMeta.variant} dot>
              {statusMeta.label}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-4 text-xs sm:text-sm">
            <div>
              <span className="text-slate-400 block text-[11px] uppercase font-bold">
                Order Number
              </span>
              <span className="font-mono font-bold text-slate-900">
                {submittedOrder.orderNumber}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px] uppercase font-bold">
                Date &amp; Time
              </span>
              <span className="font-semibold text-slate-900">
                {formatDateTime(submittedOrder.orderDate)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px] uppercase font-bold">
                Customer
              </span>
              <span className="font-semibold text-slate-900">
                {submittedOrder.customerName}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px] uppercase font-bold">
                City &amp; Salesman
              </span>
              <span className="font-semibold text-slate-900">
                {submittedOrder.cityName || "Unassigned"} •{" "}
                {submittedOrder.salesmanName}
              </span>
            </div>
          </div>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm">
            {submittedOrder.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {item.productName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.quantity} {item.unit} ×{" "}
                    {formatCurrency(item.unitPrice)}
                    {item.discountAmount > 0
                      ? ` (-${formatCurrency(item.discountAmount)} disc.)`
                      : ""}
                  </p>
                </div>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatCurrency(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#0F172A] p-4 text-white flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-300 block">Grand Total</span>
              <span className="text-xs text-slate-400">
                {submittedOrder.itemCount} products ({submittedOrder.totalUnits}{" "}
                units)
              </span>
            </div>
            <span className="text-2xl font-extrabold text-blue-400 tabular-nums">
              {formatCurrency(submittedOrder.totalAmount)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={handleStartNextOrder}
              leftIcon={<Plus className="h-5 w-5" />}
            >
              Take Next Order
            </Button>
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => {
                handleStartNextOrder();
                setTerminalMode("my-orders");
              }}
              leftIcon={<History className="h-4 w-4" />}
            >
              My Orders &amp; Live Status
            </Button>
            <Link
              href={`/orders/${submittedOrder.id}/invoice`}
              className="w-full sm:w-auto"
            >
              <Button
                variant="outline"
                size="lg"
                fullWidth
                rightIcon={<ExternalLink className="h-4 w-4" />}
              >
                Open Invoice
              </Button>
            </Link>
          </div>

          <div className="pt-1 border-t border-slate-100">
            <WhatsAppShareButton
              order={submittedOrder}
              size="md"
              variant="secondary"
              label="Share Order Invoice via WhatsApp"
              showCopyAction
              fullWidth
            />
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20 xl:pb-4">
      {/* Verified Salesman Identity Top Bar */}
      <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-4 text-white shadow-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 font-bold text-base shadow-sm">
              {salesman.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm sm:text-base font-bold truncate">
                  {salesman.name}
                </span>
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-blue-300">
                  {salesman.code}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <Lock className="h-2.5 w-2.5" />
                  Verified Identity
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300 truncate">
                Territory: {activeCityName || "Unassigned"} • Authorized Disc:{" "}
                {permissions.allowItemDiscount
                  ? `Item ≤ ${permissions.effectiveMaxItemDiscountPercent}%`
                  : "No Item Disc."}{" "}
                |{" "}
                {permissions.allowOrderDiscount
                  ? `Order ≤ ${permissions.effectiveMaxOrderDiscountPercent}%`
                  : "No Order Disc."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setIsPolicyOpen(true)}
              leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
            >
              Policy
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleLogout()}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              className="bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white"
            >
              Sign Out
            </Button>
          </div>
        </div>
      </div>

      {validationError && (
        <ErrorAlert title="Action Required" message={validationError} />
      )}

      {!authorizationCheck.valid && (
        <ErrorAlert
          title="Authorization / Stock Validation Alert"
          message={authorizationCheck.issues[0]}
        />
      )}

      {/* Top-Level Terminal Mode Switcher: Take New Order vs My Orders (Live Status Sync) */}
      <div className="inline-flex w-full sm:w-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setTerminalMode("create")}
          className={cn(
            "flex flex-1 sm:flex-initial items-center justify-center gap-2 min-h-[42px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-all cursor-pointer",
            terminalMode === "create"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Plus className="h-4 w-4" />
          <span>Take New Order</span>
        </button>

        <button
          type="button"
          onClick={() => setTerminalMode("my-orders")}
          className={cn(
            "flex flex-1 sm:flex-initial items-center justify-center gap-2 min-h-[42px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-all cursor-pointer",
            terminalMode === "my-orders"
              ? "bg-[#0F172A] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <History className="h-4 w-4" />
          <span>My Orders &amp; Live Status</span>
        </button>
      </div>

      {terminalMode === "my-orders" ? (
        <SalesmanMyOrdersPanel session={session} />
      ) : (
        <>
          {/* Android / Mobile Segmented Switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs xl:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("take-order")}
          className={cn(
            "flex items-center justify-center gap-2 min-h-[46px] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer",
            mobileTab === "take-order"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Customer &amp; Catalog</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("cart")}
          className={cn(
            "flex items-center justify-center gap-2 min-h-[46px] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer",
            mobileTab === "cart"
              ? "bg-blue-600 text-white"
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

      {/* Responsive Split Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        {/* Left: City + Customer + Product Selection */}
        <div
          className={cn(
            "space-y-5 xl:col-span-7",
            mobileTab === "cart" && "hidden xl:block"
          )}
        >
          {/* Step 1 & 2: City (where permitted) + Customer Selection */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-blue-600" />
                <h2 className="text-base font-bold text-slate-900">
                  1. Territory &amp; Customer
                </h2>
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setIsNewCustomerOpen(true)}
                leftIcon={<UserPlus className="h-4 w-4" />}
              >
                Create Customer
              </Button>
            </div>

            {/* City Selection where permitted OR Locked Assigned Territory */}
            {canSelectCity ? (
              <FormField
                label="Operating City"
                htmlFor="sm-order-city"
                hint="Authorized to select active territory city"
              >
                <Select
                  id="sm-order-city"
                  value={selectedCityId}
                  onChange={(e) =>
                    void handleCitySelectionChange(e.target.value)
                  }
                  options={[
                    { value: "", label: "All Active Cities" },
                    ...cities
                      .filter((c) => c.isActive)
                      .map((c) => ({
                        value: String(c.id),
                        label: `${c.name} (${c.customerCount} customers)`,
                      })),
                  ]}
                />
              </FormField>
            ) : (
              <div className="flex items-center justify-between rounded-xl border border-slate-200/85 bg-slate-50/75 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600 flex items-center gap-1.5 font-medium">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  Assigned City Territory
                </span>
                <Badge variant="primary">
                  <Lock className="h-3 w-3 mr-1" />
                  {salesman.cityName || "Assigned Territory"}
                </Badge>
              </div>
            )}

            {/* Selected Customer Summary OR Customer Search List */}
            {selectedCustomer ? (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/45 p-4 space-y-2.5">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {selectedCustomer.name}
                      </span>
                      <Badge variant="primary">
                        {selectedCustomer.customerType}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600">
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
                    </div>

                    <p className="text-xs text-slate-600 pt-0.5">
                      <strong className="text-slate-700">Address:</strong>{" "}
                      {selectedCustomer.address || "No address on file"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setIsPrevOrdersOpen(true)}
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
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <SearchInput
                      value={customerSearch}
                      onChange={setCustomerSearch}
                      onDebouncedChange={(val) =>
                        void loadAuthorizedCustomers({ search: val })
                      }
                      isLoading={isLoadingCustomers}
                      placeholder={
                        customerSearchField === "shopName"
                          ? "Search Shop Name..."
                          : customerSearchField === "phone"
                          ? "Search Phone Number..."
                          : customerSearchField === "name"
                          ? "Search Customer Name..."
                          : "Search Customer, Shop Name, or Phone..."
                      }
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <Select
                      aria-label="Customer search scope"
                      value={customerSearchField}
                      onChange={(e) => {
                        const next = e.target.value as CustomerSearchField;
                        setCustomerSearchField(next);
                        void loadAuthorizedCustomers({ searchField: next });
                      }}
                      options={[
                        { value: "all", label: "All: Name, Shop, Phone" },
                        { value: "name", label: "Customer Name" },
                        { value: "shopName", label: "Shop Name" },
                        { value: "phone", label: "Phone Number" },
                      ]}
                    />
                  </div>
                </div>

                {customers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center space-y-2.5">
                    <p className="text-xs sm:text-sm font-semibold text-slate-800">
                      No customers found in this territory
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => setIsNewCustomerOpen(true)}
                      leftIcon={<UserPlus className="h-4 w-4" />}
                    >
                      Create New Customer
                    </Button>
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {customers.map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => handleSelectCustomer(cust)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-blue-50/50 active:bg-blue-50 cursor-pointer"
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
                          <p className="mt-0.5 text-xs text-slate-500 truncate">
                            {cust.shopName ? `${cust.shopName} • ` : ""}
                            {cust.phone || "No phone"}
                            {cust.address ? ` • ${cust.address}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-blue-600">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Step 3: Fast Android Product Selector */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    2. Add Products
                  </h2>
                  <p className="text-xs text-slate-500">
                    Search Name, Code, or Barcode • Review prices &amp; stock
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setDefaultPriceTier("retail")}
                  className={cn(
                    "min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer",
                    defaultPriceTier === "retail"
                      ? "bg-white text-emerald-700 shadow-2xs"
                      : "text-slate-500"
                  )}
                >
                  Retail
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultPriceTier("wholesale")}
                  className={cn(
                    "min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer",
                    defaultPriceTier === "wholesale"
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-500"
                  )}
                >
                  Wholesale
                </button>
              </div>
            </div>

            <div
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
              onKeyDown={handleBarcodeEnter}
            >
              <div className="sm:col-span-8">
                <SearchInput
                  value={productSearch}
                  onChange={setProductSearch}
                  onDebouncedChange={(val) =>
                    void fetchProducts({ search: val })
                  }
                  isLoading={isLoadingProducts}
                  placeholder={
                    productSearchField === "sku"
                      ? "Search Product Code / SKU..."
                      : productSearchField === "barcode"
                      ? "Scan or enter Barcode..."
                      : productSearchField === "name"
                      ? "Search Product Name..."
                      : "Search Product Name, Code, or Barcode..."
                  }
                />
              </div>
              <div className="sm:col-span-4">
                <Select
                  aria-label="Product search field"
                  value={productSearchField}
                  onChange={(e) => {
                    const next = e.target.value as ProductSearchField;
                    setProductSearchField(next);
                    void fetchProducts({ searchField: next });
                  }}
                  options={[
                    { value: "all", label: "All: Name, Code, Barcode" },
                    { value: "name", label: "Product Name" },
                    { value: "sku", label: "Product Code" },
                    { value: "barcode", label: "Barcode" },
                  ]}
                />
              </div>
            </div>

            {/* Category Filter Pills */}
            {categories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId("all");
                    void fetchProducts({ categoryId: "all" });
                  }}
                  className={cn(
                    "shrink-0 min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold cursor-pointer",
                    selectedCategoryId === "all"
                      ? "border-[#0F172A] bg-[#0F172A] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  )}
                >
                  All Categories
                </button>
                {categories.map((cat) => {
                  const active = selectedCategoryId === String(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        const next = active ? "all" : String(cat.id);
                        setSelectedCategoryId(next);
                        void fetchProducts({ categoryId: next });
                      }}
                      className={cn(
                        "shrink-0 min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold cursor-pointer",
                        active
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-white"
                      )}
                    >
                      {cat.icon ? `${cat.icon} ` : ""}
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Product Cards */}
            {products.length === 0 ? (
              <EmptyState
                icon={Package}
                compact
                title="No matching products"
                description="Adjust your product search or category filter."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-h-[560px] overflow-y-auto pr-0.5">
                {products.map((prod) => {
                  const inCart = cartQtyByProductId.get(prod.id) ?? 0;
                  const outOfStock = prod.currentStock <= 0;

                  return (
                    <div
                      key={prod.id}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border p-3.5 transition-all",
                        inCart > 0
                          ? "border-blue-500 bg-blue-50/25"
                          : "border-slate-200/90 bg-white hover:border-blue-300"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <ProductThumbnail
                          imageUrl={prod.imageUrl}
                          name={prod.name}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                              {prod.name}
                            </p>
                            {inCart > 0 && (
                              <Badge variant="navy" className="shrink-0">
                                <Check className="h-3 w-3 mr-0.5" />
                                {inCart}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono font-semibold text-slate-700">
                              {prod.sku}
                            </span>
                            {prod.barcode && (
                              <span className="inline-flex items-center gap-0.5">
                                <Barcode className="h-3 w-3" />
                                {prod.barcode}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={outOfStock ? "danger" : "success"}
                              dot
                              className="text-[11px] py-0"
                            >
                              {formatNumber(prod.currentStock)} {prod.unit}
                            </Badge>
                            {prod.categoryName && (
                              <Badge
                                variant="outline"
                                className="text-[11px] py-0"
                              >
                                {prod.categoryName}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-12 gap-2 items-center">
                        <button
                          type="button"
                          disabled={
                            permissions.enforceStockLimit && outOfStock
                          }
                          onClick={() => handleAddProduct(prod, "wholesale")}
                          className="col-span-5 flex flex-col items-start justify-center min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/75 px-2.5 py-1 text-left hover:border-blue-400 active:scale-[0.98] disabled:opacity-45 cursor-pointer"
                        >
                          <span className="text-[10px] font-bold uppercase text-blue-700">
                            Wholesale
                          </span>
                          <span className="text-xs font-bold text-slate-900 tabular-nums">
                            {formatCurrency(prod.wholesalePrice)}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            permissions.enforceStockLimit && outOfStock
                          }
                          onClick={() => handleAddProduct(prod, "retail")}
                          className="col-span-5 flex flex-col items-start justify-center min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/75 px-2.5 py-1 text-left hover:border-emerald-400 active:scale-[0.98] disabled:opacity-45 cursor-pointer"
                        >
                          <span className="text-[10px] font-bold uppercase text-emerald-700">
                            Retail
                          </span>
                          <span className="text-xs font-bold text-slate-900 tabular-nums">
                            {formatCurrency(prod.retailPrice)}
                          </span>
                        </button>

                        <Button
                          type="button"
                          size="icon"
                          variant="primary"
                          disabled={
                            permissions.enforceStockLimit && outOfStock
                          }
                          aria-label={`Add ${prod.name}`}
                          onClick={() =>
                            handleAddProduct(prod, defaultPriceTier)
                          }
                          className="col-span-2 w-full min-w-0 px-0"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Order Cart, Authorized Discounts & Submit */}
        <div
          className={cn(
            "xl:col-span-5 xl:sticky xl:top-20",
            mobileTab === "take-order" && "hidden xl:block"
          )}
        >
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                  <ShoppingCart className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    3. Order Cart ({calculations.totalItemsCount})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {formatNumber(calculations.totalUnitsQuantity)} units
                  </p>
                </div>
              </div>

              {cartItems.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setCartItems([])}
                  className="text-red-600 hover:bg-red-50"
                >
                  Clear
                </Button>
              )}
            </div>

            {cartItems.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                compact
                title="Cart is empty"
                description="Tap Wholesale, Retail, or + on any product card to add items."
              />
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-0.5">
                {cartItems.map((item, idx) => {
                  const line = calculations.lines[idx];
                  if (!line) return null;

                  const maxItemDiscAmount = permissions.allowItemDiscount
                    ? fromCents(
                        Math.round(
                          (toCents(line.lineGross) *
                            permissions.effectiveMaxItemDiscountPercent) /
                            100
                        )
                      )
                    : 0;

                  const showItemExtras =
                    Boolean(expandedItemExtras[item.cartKey]) ||
                    Boolean(item.notes.trim()) ||
                    item.discountAmount > 0;

                  const stockExceeded =
                    item.availableStock !== null &&
                    line.quantity > item.availableStock;

                  return (
                    <div
                      key={item.cartKey}
                      className="rounded-2xl border border-slate-200 bg-slate-50/55 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {item.productName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.sku} • Unit: <strong>{item.unit}</strong> •
                            Stock:{" "}
                            <strong
                              className={
                                stockExceeded
                                  ? "text-red-600"
                                  : "text-emerald-700"
                              }
                            >
                              {item.availableStock ?? "—"}
                            </strong>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setCartItems((prev) =>
                              prev.filter((x) => x.cartKey !== item.cartKey)
                            )
                          }
                          aria-label={`Remove ${item.productName}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {stockExceeded && (
                        <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Exceeds available stock ({item.availableStock}{" "}
                            {item.unit}).
                          </span>
                        </div>
                      )}

                      {/* Review Price Switcher */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              handlePriceSwitch(
                                item.cartKey,
                                item.wholesalePrice,
                                "wholesale"
                              )
                            }
                            className={cn(
                              "rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer",
                              item.priceType === "wholesale"
                                ? "bg-blue-600 text-white"
                                : "text-slate-600"
                            )}
                          >
                            W: {formatCurrency(item.wholesalePrice)}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handlePriceSwitch(
                                item.cartKey,
                                item.retailPrice,
                                "retail"
                              )
                            }
                            className={cn(
                              "rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer",
                              item.priceType === "retail"
                                ? "bg-emerald-600 text-white"
                                : "text-slate-600"
                            )}
                          >
                            R: {formatCurrency(item.retailPrice)}
                          </button>
                        </div>

                        {permissions.allowCustomPrice ? (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.unitPrice}
                            onChange={(e) => {
                              const parsed = Number.parseFloat(e.target.value);
                              handlePriceSwitch(
                                item.cartKey,
                                Number.isFinite(parsed) && parsed >= 0
                                  ? parsed
                                  : 0,
                                "custom"
                              );
                            }}
                            className="w-24 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 text-right text-xs font-bold tabular-nums"
                          />
                        ) : (
                          <span className="text-xs font-bold text-slate-700 tabular-nums">
                            {formatCurrency(item.unitPrice)} / {item.unit}
                          </span>
                        )}
                      </div>

                      {/* Quantity Stepper + Line Total */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuantityChange(
                                item.cartKey,
                                item.quantity - 1
                              )
                            }
                            aria-label="Decrease quantity"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(e) =>
                              handleQuantityChange(
                                item.cartKey,
                                Number.parseInt(e.target.value, 10) || 1
                              )
                            }
                            className="w-14 text-center text-sm font-bold text-slate-900 tabular-nums focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleQuantityChange(
                                item.cartKey,
                                item.quantity + 1
                              )
                            }
                            aria-label="Increase quantity"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="text-right">
                          {line.discountAmount > 0 && (
                            <span className="block text-[11px] text-slate-400 line-through tabular-nums">
                              {formatCurrency(line.lineGross)}
                            </span>
                          )}
                          <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                            {formatCurrency(line.lineTotal)}
                          </span>
                        </div>
                      </div>

                      {/* Item Note & Authorized Item Discount */}
                      <div className="pt-1 border-t border-slate-200/60">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedItemExtras((prev) => ({
                              ...prev,
                              [item.cartKey]: !prev[item.cartKey],
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 cursor-pointer"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          <span>
                            {permissions.allowItemDiscount
                              ? `Note / Discount (max ${permissions.effectiveMaxItemDiscountPercent}%)`
                              : "Add Product Note"}
                          </span>
                        </button>

                        {showItemExtras && (
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
                            {permissions.allowItemDiscount && (
                              <div className="sm:col-span-5">
                                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">
                                  Disc $ (≤ {formatCurrency(maxItemDiscAmount)})
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={maxItemDiscAmount}
                                  value={item.discountAmount || ""}
                                  placeholder="0.00"
                                  onChange={(e) => {
                                    const val =
                                      Number.parseFloat(e.target.value) || 0;
                                    setCartItems((prev) =>
                                      prev.map((x) =>
                                        x.cartKey === item.cartKey
                                          ? {
                                              ...x,
                                              discountAmount: Math.max(0, val),
                                            }
                                          : x
                                      )
                                    );
                                  }}
                                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold tabular-nums"
                                />
                              </div>
                            )}

                            <div
                              className={
                                permissions.allowItemDiscount
                                  ? "sm:col-span-7"
                                  : "sm:col-span-12"
                              }
                            >
                              <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">
                                Product Note
                              </label>
                              <input
                                type="text"
                                value={item.notes}
                                placeholder="Item instructions..."
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setCartItems((prev) =>
                                    prev.map((x) =>
                                      x.cartKey === item.cartKey
                                        ? { ...x, notes: nextVal }
                                        : x
                                    )
                                  );
                                }}
                                className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Authorized Order Discount, Additional Charges & Notes */}
            <div className="space-y-3 pt-2 border-t border-slate-200/80">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {permissions.allowOrderDiscount ? (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="sm-overall-discount"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Order Discount (≤{" "}
                        {permissions.effectiveMaxOrderDiscountPercent}%)
                      </label>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setOverallDiscountMode("fixed")}
                          className={cn(
                            "rounded-md px-2 py-0.5 cursor-pointer",
                            overallDiscountMode === "fixed"
                              ? "bg-white text-blue-600 shadow-2xs"
                              : "text-slate-500"
                          )}
                        >
                          $
                        </button>
                        <button
                          type="button"
                          onClick={() => setOverallDiscountMode("percent")}
                          className={cn(
                            "rounded-md px-2 py-0.5 cursor-pointer",
                            overallDiscountMode === "percent"
                              ? "bg-white text-blue-600 shadow-2xs"
                              : "text-slate-500"
                          )}
                        >
                          %
                        </button>
                      </div>
                    </div>
                    <Input
                      id="sm-overall-discount"
                      type="number"
                      step="0.01"
                      min="0"
                      value={overallDiscountValue}
                      onChange={(e) => setOverallDiscountValue(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                ) : (
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Order-level discounts disabled by Admin
                  </div>
                )}

                <FormField
                  label="Additional Charges"
                  htmlFor="sm-additional-charges"
                >
                  <Input
                    id="sm-additional-charges"
                    type="number"
                    step="0.01"
                    min="0"
                    value={additionalCharges}
                    onChange={(e) => setAdditionalCharges(e.target.value)}
                    placeholder="0.00"
                  />
                </FormField>
              </div>

              <FormField label="Order Notes" htmlFor="sm-order-notes">
                <Textarea
                  id="sm-order-notes"
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Delivery timing, route notes, or payment remarks..."
                />
              </FormField>
            </div>

            {/* Order Totals Box */}
            <div className="rounded-2xl bg-[#0F172A] p-4 text-white space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Items Gross</span>
                <span className="tabular-nums">
                  {formatCurrency(calculations.itemsGrossTotal)}
                </span>
              </div>

              {calculations.itemDiscountTotal > 0 && (
                <div className="flex items-center justify-between text-xs text-amber-300">
                  <span>Product Discounts</span>
                  <span className="tabular-nums">
                    -{formatCurrency(calculations.itemDiscountTotal)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-xs font-semibold pt-1 border-t border-slate-800">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatCurrency(calculations.subtotal)}
                </span>
              </div>

              {calculations.overallDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-xs text-amber-300">
                  <span>Order Discount</span>
                  <span className="tabular-nums">
                    -{formatCurrency(calculations.overallDiscountAmount)}
                  </span>
                </div>
              )}

              {calculations.additionalCharges > 0 && (
                <div className="flex items-center justify-between text-xs text-sky-300">
                  <span>Additional Charges</span>
                  <span className="tabular-nums">
                    +{formatCurrency(calculations.additionalCharges)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2.5 border-t border-slate-700">
                <span className="text-sm font-bold">Grand Total</span>
                <span className="text-xl font-extrabold text-blue-400 tabular-nums">
                  {formatCurrency(calculations.grandTotal)}
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              disabled={cartItems.length === 0 || !authorizationCheck.valid}
              onClick={handleOpenReview}
              leftIcon={<Eye className="h-5 w-5" />}
            >
              Review &amp; Submit Order
            </Button>
          </Card>
        </div>
      </div>

      {/* Mobile Floating Sticky Bottom Action Bar */}
      {cartItems.length > 0 && (
        <div className="fixed inset-x-3 bottom-[68px] z-30 xl:hidden">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0F172A] px-4 py-3 text-white shadow-xl">
            <div>
              <p className="text-[11px] text-slate-300">
                {calculations.totalItemsCount} items (
                {calculations.totalUnitsQuantity} units)
              </p>
              <p className="text-base font-extrabold text-blue-400 tabular-nums">
                {formatCurrency(calculations.grandTotal)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {mobileTab === "take-order" && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setMobileTab("cart")}
                >
                  Cart
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={!authorizationCheck.valid}
                onClick={handleOpenReview}
              >
                Submit
              </Button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* Pre-Submission Review & Confirm Modal */}
      <Modal
        isOpen={isReviewOpen}
        onClose={isSubmitting ? () => {} : () => setIsReviewOpen(false)}
        title="Confirm Salesman Order Submission"
        description={`Default status: ${
          APP_CONFIG.orders.statuses[permissions.defaultOrderStatus]?.label ??
          "Pending"
        } • Verified Salesman: ${salesman.name}`}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsReviewOpen(false)}
              disabled={isSubmitting}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={isSubmitting}
              onClick={() => void handleSubmitOrder()}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Submit Order Now
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {submitError && <ErrorAlert message={submitError} />}

          {selectedCustomer && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 text-xs sm:text-sm space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  {selectedCustomer.name}
                </span>
                <span className="text-xs font-semibold text-blue-700 flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5" />
                  {salesman.name}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {selectedCustomer.shopName
                  ? `${selectedCustomer.shopName} • `
                  : ""}
                {selectedCustomer.phone || "No phone"} •{" "}
                {activeCityName || "Unassigned"}
              </p>
              {selectedCustomer.address && (
                <p className="text-xs text-slate-500">
                  {selectedCustomer.address}
                </p>
              )}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm">
            {cartItems.map((it, idx) => {
              const line = calculations.lines[idx];
              if (!line) return null;
              return (
                <div
                  key={it.cartKey}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {it.productName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {line.quantity} {it.unit} ×{" "}
                      {formatCurrency(line.unitPrice)}
                      {line.discountAmount > 0
                        ? ` (-${formatCurrency(line.discountAmount)})`
                        : ""}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatCurrency(line.lineTotal)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#0F172A] p-4 text-white space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal</span>
              <span className="tabular-nums">
                {formatCurrency(calculations.subtotal)}
              </span>
            </div>
            {calculations.overallDiscountAmount > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Order Discount</span>
                <span className="tabular-nums">
                  -{formatCurrency(calculations.overallDiscountAmount)}
                </span>
              </div>
            )}
            {calculations.additionalCharges > 0 && (
              <div className="flex justify-between text-sky-300">
                <span>Additional Charges</span>
                <span className="tabular-nums">
                  +{formatCurrency(calculations.additionalCharges)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-700 text-sm font-bold">
              <span>Grand Total</span>
              <span className="text-lg font-extrabold text-blue-400 tabular-nums">
                {formatCurrency(calculations.grandTotal)}
              </span>
            </div>
          </div>
        </div>
      </Modal>

      {/* Create New Customer Modal (Salesman-Bound) */}
      <SalesmanNewCustomerModal
        isOpen={isNewCustomerOpen}
        onClose={() => setIsNewCustomerOpen(false)}
        session={session}
        cities={cities}
        selectedCityId={selectedCityId}
        onCustomerCreated={(createdCust) => {
          setCustomers((prev) => [createdCust, ...prev]);
          handleSelectCustomer(createdCust);
        }}
      />

      {/* View Customer Previous Orders Modal */}
      <CustomerPreviousOrdersModal
        isOpen={isPrevOrdersOpen}
        onClose={() => setIsPrevOrdersOpen(false)}
        customer={selectedCustomer}
      />

      {/* Owner / Admin Policy Configuration Modal */}
      <SalesmanPolicyModal
        isOpen={isPolicyOpen}
        onClose={() => setIsPolicyOpen(false)}
        onSaved={() => void refreshSession()}
      />
    </div>
  );
}
