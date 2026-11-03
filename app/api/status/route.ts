import { NextResponse } from "next/server";
import { snapshot } from "../../../lib/db";
import { providerStatus } from "../../../lib/providers";
import { interpretationConfig } from "../../../lib/interpretation";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return NextResponse.json(
      {
        snapshot: snapshot(),
        interpretation: interpretationConfig(),
        providers: await providerStatus(),
        rag: {
          active: false,
          reason: "No approved supporting documents supplied.",
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "No validated datastore is available. Run the workbook importer.",
      },
      { status: 503 },
    );
  }
}
