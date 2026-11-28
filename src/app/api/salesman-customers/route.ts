import {
  customerService,
  salesmanAuthService,
  type CustomerSearchField,
} from "@/services";
import { apiError, apiSuccess, ForbiddenError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
      request
    );
    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search") ?? undefined;
    const searchField = (searchParams.get("searchField") ??
      "all") as CustomerSearchField;
    const requestedCityId = searchParams.get("cityId") ?? "all";

    let effectiveCityFilter = "all";
    if (!verified.permissions.effectiveAllowCitySelection) {
      if (verified.salesman.cityId) {
        effectiveCityFilter = String(verified.salesman.cityId);
      }
    } else if (requestedCityId && requestedCityId !== "all") {
      effectiveCityFilter = requestedCityId;
    }

    const result = await customerService.listCustomers({
      page: 1,
      pageSize: 80,
      search,
      searchField,
      cityId: effectiveCityFilter,
      status: "active",
      sortBy: "name_asc",
    });

    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
      request,
      body.salesmanId
    );

    let resolvedCityId: number | null = verified.salesman.cityId;

    if (
      body.cityId !== undefined &&
      body.cityId !== null &&
      body.cityId !== ""
    ) {
      const requestedCity = Number(body.cityId);
      if (
        !verified.permissions.effectiveAllowCitySelection &&
        verified.salesman.cityId !== null &&
        requestedCity !== verified.salesman.cityId
      ) {
        throw new ForbiddenError(
          `Territory restriction: New customers must be registered in your assigned city ("${
            verified.salesman.cityName || "Assigned City"
          }").`,
          "UNAUTHORIZED_CITY_SELECTION",
          { cityId: "Cannot create customer outside assigned city." }
        );
      }
      resolvedCityId = requestedCity > 0 ? requestedCity : null;
    }

    // Centrally save customer and automatically associate with verified salesman & authorized city
    const created = await customerService.createCustomer({
      name: body.name,
      shopName: body.shopName,
      phone: body.phone,
      cityId: resolvedCityId,
      salesmanId: verified.salesman.id,
      customerType: body.customerType,
      openingBalance: body.openingBalance ?? 0,
      address: body.address,
      notes: body.notes,
      isActive: true,
    });

    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
