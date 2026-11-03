import { test, expect } from "@playwright/test";
test("keeps waiting beyond twenty seconds and accepts a delayed API reply", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    // Drive AbortSignal deadlines with the browser's controllable test clock.
    AbortSignal.timeout = (milliseconds: number) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("Deadline reached", "TimeoutError")), milliseconds);
      return controller.signal;
    };
  });
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let received!: () => void;
  const started = new Promise<void>(resolve => { received = resolve; });
  await page.route("**/api/chat", async route => {
    received();
    await held;
    await route.fulfill({json:{kind:"info",text:"Delayed interpretation completed",context:{programIds:[],jurisdictionIds:[],pendingIds:[]},interpretation:"gemini"}});
  });
  await page.goto("/");
  const input = page.getByRole("textbox", {name:"Message"});
  await input.fill("Please interpret my question");
  await input.press("Enter");
  await started;
  await page.clock.runFor(21000);
  await expect(page.getByRole("alert").filter({hasText:"Deadline reached"})).toHaveCount(0);
  release();
  await expect(page.getByText("Delayed interpretation completed", {exact:true})).toBeVisible();
  await expect(input).toHaveValue("");
});
