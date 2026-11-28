import { mediaService } from "@/services";
import { apiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numericId = Number.parseInt(id, 10);
    const asset = await mediaService.getMediaById(numericId);
    const binary = Buffer.from(asset.base64Data, "base64");

    return new Response(new Uint8Array(binary), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(binary.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
