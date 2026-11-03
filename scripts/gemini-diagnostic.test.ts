import { it, expect } from "vitest";
import fs from "node:fs";
import { extractIntent, resolveIntent, interpretationConfig } from "../lib/interpretation";
import { chat } from "../lib/chat";
it("performs exactly one separately authorized Gemini diagnostic", async () => {
  if (process.env.RUN_GEMINI_DIAGNOSTIC !== "one-call") throw Error("Explicit one-call diagnostic opt-in required");
  process.loadEnvFile(".env.local");
  expect(interpretationConfig().configured).toBe(true);
  const dir = "reports/gemini-diagnostic";
  fs.mkdirSync(dir,{recursive:true});
  // Exclusive creation prevents reruns or automatic retries of this authorization.
  fs.writeFileSync(`${dir}/reservation.json`, JSON.stringify({authorizedAttempts:1,reservedAt:new Date().toISOString(),separateFromFrozenOvernightBatch:true}), {flag:"wx"});
  const message = "I'm pursuing the Tax Accounting concentration in the Master of Accountancy. What does the datastore say for the Lone Star State?";
  const context = {programIds:[],jurisdictionIds:[],pendingIds:[]};
  const started = performance.now();
  let requests = 0;
  let status: number | undefined;
  const fetcher: typeof fetch = async (url, init) => {
    if (++requests > 1) throw Error("Diagnostic call cap reached");
    const result = await fetch(url, init);
    status = result.status;
    return result;
  };
  let result: Record<string,unknown>;
  try {
    const intent = await extractIntent(message, context, fetcher);
    const reply = resolveIntent(intent,context,chat(message),message);
    result = {outcome:"response",status,elapsedMs:Math.round(performance.now()-started),requests,intent,replyKind:reply.kind,recordIds:reply.records?.map(r=>r.id),jurisdictions:reply.records?.map(r=>r.jurisdiction)};
  } catch(error) {
    result = {outcome:"error",status,elapsedMs:Math.round(performance.now()-started),requests,errorType:error instanceof Error ? error.name : "UnknownError"};
  }
  fs.writeFileSync(`${dir}/result.json`, JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
  expect(requests).toBe(1);
});
