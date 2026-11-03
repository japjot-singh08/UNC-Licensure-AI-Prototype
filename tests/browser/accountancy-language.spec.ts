import { test, expect } from "@playwright/test";
test("screenshot question returns the verified Tax Accounting Texas record", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill(
    "I'm pursuing the Tax Accounting concentration in the Master of Accountancy. What does the datastore say for the Lone Star State?",
  );
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/chat") && r.request().method() === "POST",
  );
  await input.press("Enter");
  const reply = await (await response).json();
  expect(reply.interpretation).toBe("local");
  expect(reply.records).toHaveLength(1);
  expect(reply.records[0].id).toBe("ACCT-MACC-TAXX-M-");
  expect(reply.records[0].jurisdiction).toBe("Texas");
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("Texas");
});
