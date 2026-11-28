import crypto from "crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { cities, salesmanSessions, salesmen } from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import {
  AuthenticationError,
  ForbiddenError,
  ValidationError,
} from "@/lib/errors";
import { executeDbOperation } from "./base.service";
import {
  salesmanPolicyService,
  type EffectiveSalesmanPermissions,
} from "./salesman-policy.service";

export const SALESMAN_SESSION_COOKIE = "orderpro_salesman_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthenticatedSalesmanProfile {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  canSelectAnyCity: boolean;
  maxItemDiscountPercent: number | null;
  maxOrderDiscountPercent: number | null;
  isActive: boolean;
}

export interface VerifiedSalesmanSession {
  salesman: AuthenticatedSalesmanProfile;
  permissions: EffectiveSalesmanPermissions;
  expiresAt: string;
}

export function hashSalesmanPin(pin: string): string {
  const clean = pin.trim();
  const salt = "orderpro-salesman-pin-v1";
  return crypto.scryptSync(clean, salt, 32).toString("hex");
}

export function verifySalesmanPin(
  inputPin: string,
  storedPinHash: string | null
): boolean {
  const cleanInput = inputPin.trim();
  if (!cleanInput) return false;

  if (!storedPinHash) {
    return cleanInput === APP_CONFIG.salesmanOrderDefaults.defaultAccessPin;
  }

  const computedHash = hashSalesmanPin(cleanInput);
  const a = Buffer.from(computedHash, "hex");
  const b = Buffer.from(storedPinHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function extractSessionTokenFromRequest(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie") ?? "";
  if (cookieHeader) {
    const parts = cookieHeader.split(";").map((p) => p.trim());
    for (const part of parts) {
      if (part.startsWith(`${SALESMAN_SESSION_COOKIE}=`)) {
        const val = decodeURIComponent(
          part.slice(`${SALESMAN_SESSION_COOKIE}=`.length)
        ).trim();
        if (val) return val;
      }
    }
  }

  const authHeader = request.headers.get("authorization") ?? "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return null;
}

export const salesmanAuthService = {
  async loginSalesman(params: {
    salesmanId?: number;
    codeOrPhone?: string;
    pin: string;
  }): Promise<{ rawToken: string; session: VerifiedSalesmanSession }> {
    const pin = (params.pin ?? "").trim();
    if (!pin) {
      throw new ValidationError("Please enter your Salesman Access PIN.", {
        pin: "Access PIN is required.",
      });
    }

    const row = await executeDbOperation(
      "salesmanAuthService.findSalesmanForLogin",
      async () => {
        if (params.salesmanId && Number.isInteger(params.salesmanId)) {
          const rows = await db
            .select({
              id: salesmen.id,
              code: salesmen.code,
              name: salesmen.name,
              phone: salesmen.phone,
              cityId: salesmen.cityId,
              cityName: cities.name,
              pinHash: salesmen.pinHash,
              canSelectAnyCity: salesmen.canSelectAnyCity,
              maxItemDiscountPercent: salesmen.maxItemDiscountPercent,
              maxOrderDiscountPercent: salesmen.maxOrderDiscountPercent,
              isActive: salesmen.isActive,
            })
            .from(salesmen)
            .leftJoin(cities, eq(salesmen.cityId, cities.id))
            .where(eq(salesmen.id, params.salesmanId))
            .limit(1);
          return rows[0] ?? null;
        }

        const identifier = (params.codeOrPhone ?? "").trim();
        if (!identifier) {
          throw new ValidationError(
            "Please select your salesman account or enter your Staff Code.",
            { salesmanId: "Salesman account is required." }
          );
        }

        const rows = await db
          .select({
            id: salesmen.id,
            code: salesmen.code,
            name: salesmen.name,
            phone: salesmen.phone,
            cityId: salesmen.cityId,
            cityName: cities.name,
            pinHash: salesmen.pinHash,
            canSelectAnyCity: salesmen.canSelectAnyCity,
            maxItemDiscountPercent: salesmen.maxItemDiscountPercent,
            maxOrderDiscountPercent: salesmen.maxOrderDiscountPercent,
            isActive: salesmen.isActive,
          })
          .from(salesmen)
          .leftJoin(cities, eq(salesmen.cityId, cities.id))
          .where(eq(salesmen.code, identifier.toUpperCase()))
          .limit(1);

        return rows[0] ?? null;
      }
    );

    if (!row) {
      throw new AuthenticationError(
        "Salesman account not found. Please check your selection or staff code.",
        "INVALID_CREDENTIALS"
      );
    }

    if (!row.isActive) {
      throw new ForbiddenError(
        `Salesman account "${row.name}" is currently inactive. Contact Owner/Admin.`,
        "SALESMAN_INACTIVE"
      );
    }

    if (!verifySalesmanPin(pin, row.pinHash)) {
      throw new AuthenticationError(
        "Invalid Salesman Access PIN.",
        "INVALID_PIN"
      );
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    await executeDbOperation("salesmanAuthService.createSession", async () => {
      // Opportunistically clean up expired sessions
      await db
        .delete(salesmanSessions)
        .where(lt(salesmanSessions.expiresAt, new Date()));

      await db.insert(salesmanSessions).values({
        tokenHash,
        salesmanId: row.id,
        expiresAt,
      });
    });

    const policy = await salesmanPolicyService.getPolicy();
    const maxItemOverride =
      row.maxItemDiscountPercent !== null
        ? Number.parseFloat(row.maxItemDiscountPercent)
        : null;
    const maxOrderOverride =
      row.maxOrderDiscountPercent !== null
        ? Number.parseFloat(row.maxOrderDiscountPercent)
        : null;

    const permissions = salesmanPolicyService.resolveEffectivePermissions(
      policy,
      {
        canSelectAnyCity: row.canSelectAnyCity,
        maxItemDiscountPercent: maxItemOverride,
        maxOrderDiscountPercent: maxOrderOverride,
      }
    );

    return {
      rawToken,
      session: {
        salesman: {
          id: row.id,
          code: row.code,
          name: row.name,
          phone: row.phone ?? null,
          cityId: row.cityId ?? null,
          cityName: row.cityName ?? null,
          canSelectAnyCity: row.canSelectAnyCity,
          maxItemDiscountPercent: maxItemOverride,
          maxOrderDiscountPercent: maxOrderOverride,
          isActive: row.isActive,
        },
        permissions,
        expiresAt: expiresAt.toISOString(),
      },
    };
  },

  async verifyRawSessionToken(
    rawToken: string | null | undefined
  ): Promise<VerifiedSalesmanSession | null> {
    if (!rawToken || !rawToken.trim()) return null;

    const tokenHash = hashSessionToken(rawToken.trim());
    const now = new Date();

    const row = await executeDbOperation(
      "salesmanAuthService.verifySessionToken",
      async () => {
        const rows = await db
          .select({
            sessionId: salesmanSessions.id,
            expiresAt: salesmanSessions.expiresAt,
            id: salesmen.id,
            code: salesmen.code,
            name: salesmen.name,
            phone: salesmen.phone,
            cityId: salesmen.cityId,
            cityName: cities.name,
            canSelectAnyCity: salesmen.canSelectAnyCity,
            maxItemDiscountPercent: salesmen.maxItemDiscountPercent,
            maxOrderDiscountPercent: salesmen.maxOrderDiscountPercent,
            isActive: salesmen.isActive,
          })
          .from(salesmanSessions)
          .innerJoin(salesmen, eq(salesmanSessions.salesmanId, salesmen.id))
          .leftJoin(cities, eq(salesmen.cityId, cities.id))
          .where(
            and(
              eq(salesmanSessions.tokenHash, tokenHash),
              gt(salesmanSessions.expiresAt, now)
            )
          )
          .limit(1);

        return rows[0] ?? null;
      }
    );

    if (!row || !row.isActive) {
      return null;
    }

    const policy = await salesmanPolicyService.getPolicy();
    const maxItemOverride =
      row.maxItemDiscountPercent !== null
        ? Number.parseFloat(row.maxItemDiscountPercent)
        : null;
    const maxOrderOverride =
      row.maxOrderDiscountPercent !== null
        ? Number.parseFloat(row.maxOrderDiscountPercent)
        : null;

    const permissions = salesmanPolicyService.resolveEffectivePermissions(
      policy,
      {
        canSelectAnyCity: row.canSelectAnyCity,
        maxItemDiscountPercent: maxItemOverride,
        maxOrderDiscountPercent: maxOrderOverride,
      }
    );

    return {
      salesman: {
        id: row.id,
        code: row.code,
        name: row.name,
        phone: row.phone ?? null,
        cityId: row.cityId ?? null,
        cityName: row.cityName ?? null,
        canSelectAnyCity: row.canSelectAnyCity,
        maxItemDiscountPercent: maxItemOverride,
        maxOrderDiscountPercent: maxOrderOverride,
        isActive: row.isActive,
      },
      permissions,
      expiresAt: row.expiresAt.toISOString(),
    };
  },

  async requireVerifiedSalesmanRequest(
    request: Request,
    clientProvidedSalesmanId?: unknown
  ): Promise<VerifiedSalesmanSession> {
    const rawToken = extractSessionTokenFromRequest(request);
    const verified = await this.verifyRawSessionToken(rawToken);

    if (!verified) {
      throw new AuthenticationError(
        "Salesman session is missing, expired, or inactive. Please sign in to your Salesman account.",
        "SALESMAN_AUTH_REQUIRED"
      );
    }

    // Explicitly block any client-side attempt to impersonate a different salesman ID
    if (
      clientProvidedSalesmanId !== undefined &&
      clientProvidedSalesmanId !== null &&
      clientProvidedSalesmanId !== ""
    ) {
      const requestedId = Number(clientProvidedSalesmanId);
      if (!Number.isInteger(requestedId) || requestedId !== verified.salesman.id) {
        throw new ForbiddenError(
          `Security violation: Authenticated salesman "${verified.salesman.name}" (${verified.salesman.code}) cannot submit records on behalf of another salesman.`,
          "SALESMAN_IMPERSONATION_BLOCKED",
          {
            salesmanId: "Client-side salesman impersonation is prohibited.",
          }
        );
      }
    }

    return verified;
  },

  async getServerComponentSession(): Promise<VerifiedSalesmanSession | null> {
    try {
      const cookieStore = await cookies();
      const rawToken = cookieStore.get(SALESMAN_SESSION_COOKIE)?.value ?? null;
      return await this.verifyRawSessionToken(rawToken);
    } catch {
      return null;
    }
  },

  async logoutRawToken(rawToken: string | null | undefined): Promise<void> {
    if (!rawToken || !rawToken.trim()) return;
    const tokenHash = hashSessionToken(rawToken.trim());
    await executeDbOperation("salesmanAuthService.logout", async () => {
      await db
        .delete(salesmanSessions)
        .where(eq(salesmanSessions.tokenHash, tokenHash));
    });
  },
};
