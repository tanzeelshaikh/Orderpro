import {
  extractSessionTokenFromRequest,
  SALESMAN_SESSION_COOKIE,
  salesmanAuthService,
  salesmanService,
} from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const rawToken = extractSessionTokenFromRequest(request);
    const [session, allSalesmen] = await Promise.all([
      salesmanAuthService.verifyRawSessionToken(rawToken),
      salesmanService.listAllSalesmenOptions(),
    ]);

    return apiSuccess({
      session,
      activeSalesmen: allSalesmen.filter((s) => s.isActive),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const salesmanId =
      body.salesmanId !== undefined &&
      body.salesmanId !== null &&
      body.salesmanId !== ""
        ? Number(body.salesmanId)
        : undefined;

    const { rawToken, session } = await salesmanAuthService.loginSalesman({
      salesmanId,
      codeOrPhone: body.codeOrPhone,
      pin: String(body.pin ?? ""),
    });

    const maxAgeSeconds = 60 * 60 * 24 * 7; // 7 days
    const cookieValue = `${SALESMAN_SESSION_COOKIE}=${encodeURIComponent(
      rawToken
    )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;

    return Response.json(
      {
        success: true,
        data: { session },
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Set-Cookie": cookieValue,
        },
      }
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const rawToken = extractSessionTokenFromRequest(request);
    await salesmanAuthService.logoutRawToken(rawToken);

    const clearCookie = `${SALESMAN_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

    return Response.json(
      {
        success: true,
        data: { loggedOut: true },
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Set-Cookie": clearCookie,
        },
      }
    );
  } catch (error) {
    return apiError(error);
  }
}
