import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_SECONDS,
  createAdminToken,
  isAdminAuthEnabled,
  passwordMatches,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function isHttps(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  return proto ? proto.split(",")[0].trim() === "https" : request.url.startsWith("https:");
}

export async function POST(request: Request) {
  if (!isAdminAuthEnabled()) {
    return NextResponse.json({ success: true, data: { authDisabled: true } });
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    /* empty body */
  }

  if (!(await passwordMatches(password))) {
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing
    return NextResponse.json(
      { success: false, error: "Galat password." },
      { status: 401 }
    );
  }

  const res = NextResponse.json({ success: true });
  res.cookies.set(ADMIN_COOKIE, await createAdminToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge: ADMIN_SESSION_SECONDS,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
