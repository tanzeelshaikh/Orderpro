import { backupService } from "@/services";
import { apiError, apiSuccess, ValidationError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") ?? "json").toLowerCase();
    const includeMedia = searchParams.get("includeMedia") !== "false";
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "xlsx") {
      const xlsxBuffer = await backupService.exportWorkbookBuffer();
      return new Response(new Uint8Array(xlsxBuffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="orderpro-full-export-${dateStamp}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const backupPayload = await backupService.exportFullBackup({
      includeMedia,
    });

    if (searchParams.get("download") === "true") {
      const jsonBytes = Buffer.from(
        JSON.stringify(backupPayload, null, 2),
        "utf-8"
      );
      return new Response(new Uint8Array(jsonBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="orderpro-backup-${dateStamp}.json"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return apiSuccess(backupPayload);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let parsedJson: unknown;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file");
      if (!fileEntry || !(fileEntry instanceof File)) {
        throw new ValidationError(
          "Please select a valid OrderPro .json backup file to restore.",
          { file: "Backup file is required." }
        );
      }
      const text = await fileEntry.text();
      try {
        parsedJson = JSON.parse(text);
      } catch {
        throw new ValidationError("Uploaded file is not valid JSON.", {
          file: "Malformed JSON backup file.",
        });
      }
    } else {
      parsedJson = await request.json();
    }

    const result = await backupService.restoreBackup(parsedJson);
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
