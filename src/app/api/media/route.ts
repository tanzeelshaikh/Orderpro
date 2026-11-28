import { mediaService } from "@/services";
import { apiError, apiSuccess, ValidationError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ValidationError("Please select an image file to upload.", {
        file: "No image file provided.",
      });
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await mediaService.uploadImage({
      fileName: fileEntry.name || "product-image",
      mimeType: fileEntry.type || "application/octet-stream",
      sizeBytes: buffer.byteLength,
      base64Data: buffer.toString("base64"),
    });

    return apiSuccess(uploaded, 201);
  } catch (error) {
    return apiError(error);
  }
}
