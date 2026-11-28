import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_COOKIE,
  isAdminAuthEnabled,
  verifyAdminToken,
} from "@/lib/admin-auth";

// Paths that must stay reachable without the admin password.
// Salesman endpoints do their own PIN/session checks.
const PUBLIC_PATHS = [
  "/login",
  "/api/admin-auth",
  "/api/health",
  "/salesman-order",
  "/api/salesman-auth",
  "/api/salesman-customers",
  "/api/salesman-orders",
];

function isPublic(pathname: string, method: string): boolean {
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }
  // Product images are shown to salesmen; uploading stays admin-only.
  if (pathname.startsWith("/api/media/") && method === "GET") return true;
  return false;
}

export async function proxy(request: NextRequest) {
  if (!isAdminAuthEnabled()) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (isPublic(pathname, request.method)) return NextResponse.next();

  const ok = await verifyAdminToken(request.cookies.get(ADMIN_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { success: false, error: "Unauthorized. Please log in." },
      { status: 401 }
    );
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/|icons/|favicon.ico|manifest.webmanifest).*)"],
};
