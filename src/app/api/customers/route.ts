import {
  customerService,
  type CustomerSearchField,
  type CustomerSortOption,
} from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;
    const search = searchParams.get("search") ?? undefined;
    const searchField = (searchParams.get("searchField") ??
      "all") as CustomerSearchField;
    const cityId = searchParams.get("cityId") ?? "all";
    const salesmanId = searchParams.get("salesmanId") ?? "all";
    const customerType = searchParams.get("customerType") ?? "all";
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | "active"
      | "inactive";
    const sortBy = (searchParams.get("sortBy") ??
      "newest") as CustomerSortOption;

    const result = await customerService.listCustomers({
      page,
      pageSize,
      search,
      searchField,
      cityId,
      salesmanId,
      customerType,
      status,
      sortBy,
    });

    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await customerService.createCustomer({
      name: body.name,
      shopName: body.shopName,
      phone: body.phone,
      cityId:
        body.cityId === null || body.cityId === "" || body.cityId === undefined
          ? null
          : Number(body.cityId),
      salesmanId:
        body.salesmanId === null ||
        body.salesmanId === "" ||
        body.salesmanId === undefined
          ? null
          : Number(body.salesmanId),
      address: body.address,
      customerType: body.customerType,
      openingBalance: body.openingBalance,
      notes: body.notes,
      isActive: body.isActive,
    });

    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
