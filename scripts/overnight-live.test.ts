import { it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import {
  extractIntent,
  resolveIntent,
  ParsingBudget,
} from "../lib/interpretation";
import { chat, type Context } from "../lib/chat";
const dir = "reports/overnight";
fs.mkdirSync(dir, { recursive: true });
const ledger = path.join(dir, "live-attempts.jsonl");
function logs() {
  return fs.existsSync(ledger)
    ? fs
        .readFileSync(ledger, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((x) => JSON.parse(x))
    : [];
}
function judge(c: any, r: any) {
  if (c.expectedKind === "answer")
    return (
      r.kind === "answer" &&
      r.records?.length === c.expectedRecords.length &&
      c.expectedRecords.every((e: any) =>
        r.records.some((a: any) =>
          Object.entries(e)
            .filter(([k]) => !["name"].includes(k))
            .every(([k, v]) => a[k] === v),
        ),
      )
    );
  if (c.expectedKind === "clarify")
    return (
      r.kind === "clarify" && !r.records?.length && r.choices?.length === 4
    );
  if (c.expectedKind === "missing")
    return ["missing", "clarify"].includes(r.kind) && !r.records?.length;
  if (c.expectedKind === "id")
    return r.text === c.programIds.join("\n") && !r.records?.length;
  if (c.expectedKind === "source")
    return (
      !r.records?.length &&
      c.expectedRecords.every((e: any) =>
        r.text.includes(e.determinationSource),
      )
    );
  if (c.expectedKind === "status")
    return !r.records?.length && /active/i.test(r.text);
  if (c.expectedKind === "guarantee")
    return /does not guarantee/i.test(r.text) && !r.records?.length;
  if (c.expectedKind === "pathway")
    return /does not directly satisfy/i.test(r.text) && !r.records?.length;
  return false;
}
it("capped live evaluation with persistent ledger and synthetic questions only", async () => {
  const lock = path.join(dir, "live.lock");
  let fd: number;
  try {
    fd = fs.openSync(lock, "wx");
    fs.writeFileSync(fd, String(process.pid));
  } catch {
    throw Error("Live evaluation already locked; do not duplicate");
  }
  try {
    const env = parseEnv(
      fs.readFileSync(
        "/Users/japjotsingh/Documents/UNC-Licensure-AI-Prototype/.env.local",
        "utf8",
      ),
    );
    for (const k of [
      "GEMINI_API_KEY",
      "GEMINI_MODEL",
      "ENABLE_GEMINI_PARSING",
      "ALLOW_EXTERNAL_QUESTIONS",
    ])
      process.env[k] = env[k];
    if (
      !env.GEMINI_API_KEY ||
      env.ENABLE_GEMINI_PARSING !== "true" ||
      env.ALLOW_EXTERNAL_QUESTIONS !== "true"
    )
      throw Error("Live evaluation is not configured");
    const cases = JSON.parse(
      fs.readFileSync(path.join(dir, "cases.json"), "utf8"),
    );
    const budget = new ParsingBudget();
    for (let round = 1; round <= 3; round++)
      for (const c of cases) {
        const previous = logs();
        if (previous.length >= 60) break;
        if (previous.some((x: any) => x.round === round && x.caseId === c.id))
          continue;
        const last = previous.at(-1)?.startedAt;
        const wait = last
          ? Math.max(0, 7000 - (Date.now() - Date.parse(last)))
          : 0;
        if (wait) await new Promise((r) => setTimeout(r, wait));
        if (!budget.take())
          throw Error("Local budget reached; preserve progress");
        const entry: any = {
          attempt: previous.length + 1,
          caseId: c.id,
          round,
          prompt: c.prompt,
          model: env.GEMINI_MODEL,
          startedAt: new Date().toISOString(),
          phase: "initial",
        };
        // Reserve attempt before networking, so crashes and failed calls still count.
        fs.appendFileSync(ledger, JSON.stringify(entry) + "\n");
        const start = performance.now();
        try {
          entry.parsed = await extractIntent(c.prompt, c.context);
          const fallback = chat(c.prompt, c.context);
          const reply = resolveIntent(entry.parsed, c.context, fallback);
          entry.reply = reply;
          entry.correct = judge(c, reply);
          entry.completed = true;
        } catch (e: any) {
          entry.completed = false;
          entry.correct = false;
          entry.error = e?.status ? `HTTP ${e.status}` : e?.name || "Error";
        }
        entry.elapsedMs = performance.now() - start;
        fs.appendFileSync(
          path.join(dir, "live-results.jsonl"),
          JSON.stringify(entry) + "\n",
        );
        fs.writeFileSync(
          path.join(dir, "progress.json"),
          JSON.stringify(
            {
              attempts: logs().length,
              lastCase: c.id,
              lastCorrect: entry.correct,
              updatedAt: new Date().toISOString(),
              pid: process.pid,
            },
            null,
            2,
          ),
        );
        console.log(
          JSON.stringify({
            attempt: entry.attempt,
            caseId: c.id,
            round,
            correct: entry.correct,
            error: entry.error,
            elapsedMs: Math.round(entry.elapsedMs),
          }),
        );
        if (entry.error === "HTTP 429")
          throw Error(
            "Provider quota reached; stop live generation without retry",
          );
      }
    const results = fs
      .readFileSync(path.join(dir, "live-results.jsonl"), "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((x) => JSON.parse(x));
    fs.writeFileSync(
      path.join(dir, "live-summary.json"),
      JSON.stringify(
        {
          actualGenerationAttempts: logs().length,
          completed: results.filter((x) => x.completed).length,
          correct: results.filter((x) => x.correct).length,
          failures: results.filter((x) => !x.correct).length,
          results,
        },
        null,
        2,
      ),
    );
    expect(logs().length).toBeLessThanOrEqual(60);
  } finally {
    fs.closeSync(fd!);
    fs.unlinkSync(lock);
  }
});
