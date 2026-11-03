import { test, expect } from "@playwright/test";
import { catalog } from "../../lib/db";
for (const p of catalog().programs.filter((p) => p.id.includes("\n"))) {
  test(`source identifier copy preserves the complete official key ${p.id.replaceAll("\n", " / ")}`, async ({
    page,
  }) => {
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "Message" });
    await input.fill(`${p.id} in California`);
    await input.press("Enter");
    await expect(page.locator(".record")).toHaveCount(1);
    await page.getByText("View verified source details").click();
    const rendered = await page
      .locator(".record .sources dd")
      .first()
      .innerText();
    expect(rendered).toBe(p.id);
    await page.getByRole("button", { name: "New conversation" }).click();
    await input.fill(`${rendered} in California`);
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/api/chat") && r.request().method() === "POST",
    );
    await input.press("Enter");
    const reply = await (await response).json();
    expect(reply.records).toHaveLength(1);
    expect(reply.records[0].id).toBe(p.id);
    await expect(page.locator(".record")).toHaveCount(1);
  });
}
