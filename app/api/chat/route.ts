import { NextResponse } from "next/server";
import { requestSchema } from "../../../lib/chat";
import { answerWithInterpretation } from "../../../lib/interpretation";
import { snapshot } from "../../../lib/db";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const start = performance.now();
  const origin = request.headers.get("origin");
  if (origin) {
    let validOrigin = false;
    try {
      validOrigin = new URL(origin).host === request.headers.get("host");
    } catch {}
    if (!validOrigin)
      return NextResponse.json(
        { error: "Cross-origin requests are not allowed." },
        { status: 403 },
      );
  }
  if (Number(request.headers.get("content-length") || 0) > 20000)
    return NextResponse.json({ error: "Request too large." }, { status: 413 });
  try {
    const text = await request.text();
    if (text.length > 20000)
      return NextResponse.json(
        { error: "Request too large." },
        { status: 413 },
      );
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Request must contain valid JSON." },
        { status: 400 },
      );
    }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success)
      return NextResponse.json(
        {
          error:
            "Enter a message of 1–4000 characters with valid conversation context.",
        },
        { status: 400 },
      );
    const { message, context } = parsed.data;
    const sourceVersion = (snapshot() as { id: string }).id;
    const resolved = await answerWithInterpretation(message, context, "gemini");
    // Google interprets the question only. Answers always use verified local records.
    // Legacy client mode/provider fields cannot enable model-generated explanations.
    if ((snapshot() as { id: string }).id !== sourceVersion)
      return NextResponse.json(
        {
          error:
            "The datastore was updated while your question was being checked. Please ask again.",
        },
        { status: 409 },
      );
    const reply = { ...resolved, provider: "deterministic" };
    return NextResponse.json(
      {
        ...reply,
        elapsedMs: Math.round((performance.now() - start) * 100) / 100,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "The datastore could not be read or the request was invalid. Please retry; no unverified answer has been generated.",
      },
      { status: 503 },
    );
  }
}
