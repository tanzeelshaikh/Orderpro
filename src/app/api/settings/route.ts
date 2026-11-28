import { settingsService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await settingsService.getSettings();
    return apiSuccess(settings);
  } catch (error) {
    return apiError(error);
  }
}

async function handleUpdateSettings(request: Request) {
  try {
    const body = await request.json();
    const updated = await settingsService.updateSettings({
      company: body.company,
      currency: body.currency,
      invoice: body.invoice,
      tax: body.tax,
      discount: body.discount,
      stock: body.stock,
      order: body.order,
      units: body.units,
    });
    return apiSuccess(updated);
  } catch (error) {
    return apiError(error);
  }
}

export const PATCH = handleUpdateSettings;
export const PUT = handleUpdateSettings;
