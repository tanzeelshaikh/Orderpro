import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  ClipboardList,
  PlusCircle,
  Package,
  Users,
  Grid,
  Tags,
  MapPin,
  UserCheck,
  Smartphone,
  Warehouse,
  BarChart3,
  Settings,
} from "lucide-react";

export interface NavItemConfig {
  id: string;
  label: string;
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  description: string;
  isPrimaryCta?: boolean;
  isPlaceholder?: boolean;
  plannedPart?: string;
  plannedFeatures?: string[];
}

export const MAIN_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    shortLabel: "Home",
    href: "/",
    icon: LayoutDashboard,
    description: "Real-time sales overview, order telemetry, and quick operational actions.",
    isPlaceholder: false,
  },
  {
    id: "orders",
    label: "Orders",
    shortLabel: "Orders",
    href: "/orders",
    icon: ClipboardList,
    description:
      "Browse, search, inspect, and reopen saved customer sales orders with full item snapshots.",
    isPlaceholder: false,
  },
  {
    id: "create-order",
    label: "Create Order",
    shortLabel: "Create",
    href: "/orders/new",
    icon: PlusCircle,
    description:
      "Fast, mobile-friendly order builder with city/salesman/customer selection, product cart, discounts, and order preview.",
    isPrimaryCta: true,
    isPlaceholder: false,
  },
  {
    id: "products",
    label: "Products",
    shortLabel: "Products",
    href: "/products",
    icon: Package,
    description:
      "Centralized product catalog with SKU & barcode search, purchase/wholesale/retail pricing, stock tracking, and CSV/Excel import-export.",
    isPlaceholder: false,
  },
  {
    id: "customers",
    label: "Customers",
    shortLabel: "Customers",
    href: "/customers",
    icon: Users,
    description:
      "Manage retail & wholesale customer profiles, shop names, territories, assigned salesmen, balances, and order history.",
    isPlaceholder: false,
  },
  {
    id: "more",
    label: "More",
    shortLabel: "More",
    href: "/more",
    icon: Grid,
    description: "Access master data modules, inventory controls, analytics reports, and settings.",
    isPlaceholder: false,
  },
];

export const MORE_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "categories",
    label: "Categories",
    href: "/categories",
    icon: Tags,
    description:
      "Organize products into categories with icons/images, live product counts, and safe reassignment protection.",
    isPlaceholder: false,
  },
  {
    id: "cities",
    label: "Cities",
    href: "/cities",
    icon: MapPin,
    description:
      "Manage cities and territories with city-wise customers, assigned salesmen, and regional order visibility.",
    isPlaceholder: false,
  },
  {
    id: "salesmen",
    label: "Salesmen",
    href: "/salesmen",
    icon: UserCheck,
    description:
      "Manage field sales representatives, city assignments, customer portfolios, and sales performance.",
    isPlaceholder: false,
  },
  {
    id: "salesman-order",
    label: "Salesman Order",
    href: "/salesman-order",
    icon: Smartphone,
    description:
      "Fast Android field order-taking terminal with verified salesman identity and discount authorization.",
    isPlaceholder: false,
  },
  {
    id: "inventory",
    label: "Inventory",
    href: "/inventory",
    icon: Warehouse,
    description:
      "Live warehouse stock monitoring, low-stock alerts, incoming restocks, stock adjustments, and movement ledger.",
    isPlaceholder: false,
  },
  {
    id: "reports",
    label: "Reports",
    href: "/reports",
    icon: BarChart3,
    description:
      "16 live business reports, revenue & order charts, top performers, and PDF/CSV/Excel exports.",
    isPlaceholder: false,
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    icon: Settings,
    description:
      "Configure company profile, logo, currency, invoice, tax, discount, stock, order, units, and full data backup/restore.",
    isPlaceholder: false,
  },
];

export const ALL_NAV_ITEMS: NavItemConfig[] = [...MAIN_NAV_ITEMS, ...MORE_NAV_ITEMS];

export function getNavItemById(id: string): NavItemConfig | undefined {
  return ALL_NAV_ITEMS.find((item) => item.id === id);
}

export function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/orders") {
    return (
      pathname === "/orders" ||
      (pathname.startsWith("/orders/") && !pathname.startsWith("/orders/new"))
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isMoreRoute(pathname: string): boolean {
  if (pathname === "/more") return true;
  return MORE_NAV_ITEMS.some((item) => isNavItemActive(item.href, pathname));
}
