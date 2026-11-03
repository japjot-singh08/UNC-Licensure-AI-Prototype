import { test, expect } from "@playwright/test";
import { lookup, catalog } from "../../lib/db";

test("parallel deterministic conversations retain their own program and state", async ({
  request,
}) => {
  const programs = ["CNSL-MA-CGMH-M-", "ADDI-PCER--M-", "ACCT-MACC-TAXX-M-"];
  const jurisdictions = catalog().jurisdictions.filter((j) =>
    ["california", "texas", "north-carolina", "kansas"].includes(j.id),
  );
  const cases = Array.from({ length: 6 }, () =>
    programs.flatMap((programId) =>
      jurisdictions.map((j) => ({ programId, j })),
    ),
  ).flat();
  for (let start = 0; start < cases.length; start += 12) {
    const results = await Promise.all(
      cases.slice(start, start + 12).map(async ({ programId, j }) => {
        const res = await request.post("/api/chat", {
          data: {
            message: `What about ${j.name}?`,
            context: {
              programIds: [programId],
              jurisdictionIds: [j.id === "texas" ? "california" : "texas"],
              pendingIds: [],
            },
            interpretation: "local",
            provider: "deterministic",
          },
        });
        expect(res.status()).toBe(200);
        const reply = await res.json();
        expect(reply.records).toHaveLength(1);
        const expected = lookup(programId, j.id)!;
        for (const field of [
          "id",
          "jurisdiction",
          "raw",
          "enrollment",
          "disclosure",
          "determinationSource",
        ] as const)
          expect(reply.records[0][field]).toEqual(expected[field]);
        expect(reply.context.programIds).toEqual([programId]);
        expect(reply.context.jurisdictionIds).toEqual([j.id]);
        expect(reply.interpretation).toBe("local");
        return true;
      }),
    );
    expect(results.every(Boolean)).toBe(true);
  }
});

test("mobile keyboard can ask, inspect sources and reset", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill("Mental Health Counseling MA in California");
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  const details = page.locator(".record details");
  await page.getByText("View verified source details").focus();
  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");
  await expect(
    page.getByText("OFFICIAL_DATASTORE!S21", { exact: true }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  await input.fill("Show the source only.");
  await input.press("Enter");
  await expect(page.locator(".assistant .message-text").last()).toContainText(
    "OFFICIAL_DATASTORE!S21",
  );
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page.locator(".record")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("an unknown comparison location asks for clarification without borrowing another state", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill(
    "Compare Mental Health Counseling in Atlantis with Addiction Counseling certificate in North Carolina.",
  );
  await input.press("Enter");
  await expect(page.locator(".assistant .message-text").last()).toContainText(
    "could not verify every location",
  );
  await expect(page.locator(".record")).toHaveCount(0);
  await input.fill(
    "Compare both Mental Health Counseling in California and Addiction Counseling certificate in North Carolina.",
  );
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(2);
  await expect(page.locator(".record").nth(0)).toContainText("California");
  await expect(page.locator(".record").nth(1)).toContainText("North Carolina");
});

test("incomplete comparisons discard partial state and a plain state completes a fresh clarification", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill("Mental Health Counseling in California");
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await input.fill(
    "Compare Mental Health Counseling in Atlantis with Addiction Counseling certificate in North Carolina.",
  );
  await input.press("Enter");
  await expect(page.locator(".assistant .message-text").last()).toContainText(
    "could not verify every location",
  );
  await input.fill("Mental Health Counseling");
  await input.press("Enter");
  await expect(page.locator(".assistant .message-text").last()).toContainText(
    "Which state or territory",
  );
  await expect(page.locator(".record")).toHaveCount(1);
  await input.fill("nc");
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(2);
  await expect(page.locator(".record").last()).toContainText("North Carolina");
  await expect(page.locator(".record").last()).toContainText(
    "Mental Health Counseling",
  );
});
