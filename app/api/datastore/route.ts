import { NextResponse } from "next/server";
import {
  authorizeUpdate,
  stageWorkbook,
  publishWorkbook,
  restoreVersion,
  updateStatus,
  UpdateError,
} from "../../../lib/datastore-admin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
function failure(error: unknown) {
  return reply(
    {
      error:
        error instanceof UpdateError
          ? error.message
          : "The datastore update could not finish. The current datastore remains available; refresh to check its version.",
    },
    error instanceof UpdateError ? error.status : 500,
  );
}
export async function GET(request: Request) {
  try {
    authorizeUpdate(request);
    return reply(await updateStatus());
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    authorizeUpdate(request);
    const limit = request.headers
      .get("content-type")
      ?.startsWith("multipart/form-data")
      ? 21 * 1024 * 1024
      : 4096;
    if (Number(request.headers.get("content-length") || 0) > limit)
      throw new UpdateError(
        "The upload is too large. Choose an Excel file smaller than 20 MB.",
        413,
      );
    const reader = request.body?.getReader();
    if (!reader) throw new UpdateError("Choose a workbook to upload.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new UpdateError("The upload is too large.", 413);
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    if (
      request.headers.get("content-type")?.startsWith("multipart/form-data")
    ) {
      const form = await new Response(bytes, {
        headers: { "Content-Type": request.headers.get("content-type")! },
      }).formData();
      const file = form.get("workbook");
      if (!(file instanceof File))
        throw new UpdateError("Choose an Excel .xlsx datastore workbook.");
      return reply(
        await stageWorkbook(
          new Uint8Array(await file.arrayBuffer()),
          file.name,
        ),
      );
    }
    let body;
    try {
      body = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new UpdateError("The update request is invalid.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new UpdateError("The update request is invalid.");
    if (body.action === "publish" && typeof body.token === "string")
      return reply(
        await publishWorkbook(body.token, body.confirmRemovals === true),
      );
    if (
      body.action === "restore" &&
      typeof body.id === "string" &&
      typeof body.baseHash === "string"
    )
      return reply(await restoreVersion(body.id, body.baseHash));
    throw new UpdateError("Choose upload, publish, or restore.");
  } catch (error) {
    return failure(error);
  }
}
