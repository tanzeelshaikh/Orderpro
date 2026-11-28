import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { executeDbOperation } from "./base.service";

export interface UploadedMediaDTO {
  id: number;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export const mediaService = {
  async uploadImage(input: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    base64Data: string;
  }): Promise<UploadedMediaDTO> {
    const allowedTypes: readonly string[] = APP_CONFIG.products.acceptedImageMimeTypes;
    if (!allowedTypes.includes(input.mimeType)) {
      throw new ValidationError(
        "Unsupported image format. Please upload a JPG, PNG, WEBP, or GIF image.",
        { file: "Unsupported image MIME type." }
      );
    }

    if (input.sizeBytes <= 0) {
      throw new ValidationError("Uploaded image file is empty.", {
        file: "Image file cannot be empty.",
      });
    }

    if (input.sizeBytes > APP_CONFIG.products.maxUploadSizeBytes) {
      throw new ValidationError("Image exceeds the maximum 5 MB file size limit.", {
        file: "Maximum allowed size is 5 MB.",
      });
    }

    return executeDbOperation("mediaService.uploadImage", async () => {
      const [created] = await db
        .insert(mediaAssets)
        .values({
          fileName: input.fileName.slice(0, 255) || "image",
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          base64Data: input.base64Data,
        })
        .returning({
          id: mediaAssets.id,
          fileName: mediaAssets.fileName,
          mimeType: mediaAssets.mimeType,
          sizeBytes: mediaAssets.sizeBytes,
          createdAt: mediaAssets.createdAt,
        });

      return {
        id: created.id,
        url: `/api/media/${created.id}`,
        fileName: created.fileName,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
        createdAt: created.createdAt.toISOString(),
      };
    });
  },

  async getMediaById(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new NotFoundError("Image asset");
    }

    return executeDbOperation("mediaService.getMediaById", async () => {
      const rows = await db
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.id, id))
        .limit(1);

      const asset = rows[0];
      if (!asset) {
        throw new NotFoundError("Image asset");
      }
      return asset;
    });
  },
};
