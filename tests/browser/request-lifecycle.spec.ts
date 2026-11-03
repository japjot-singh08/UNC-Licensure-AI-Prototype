import { test, expect } from "@playwright/test";
import { chat } from "../../lib/chat";

test("reset discards a late answer and allows a fresh conversation", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const sent = new Promise<void>((resolve) => {
    started = resolve;
  });
  let requests = 0;
  await page.route("**/api/chat", async (route) => {
    const body = route.request().postDataJSON();
    requests++;
    if (requests === 1) {
      started();
      await held;
    }
    const result = chat(body.message, body.context);
    await route.fulfill({
      json: {
        ...result,
        provider: "deterministic",
        interpretation: "local",
        elapsedMs: 1,
      },
    });
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill("Mental Health Counseling in California");
  await input.press("Enter");
  await sent;
  await page.getByRole("button", { name: "New conversation" }).click();
  await input.fill("Addiction Counseling certificate in North Carolina");
  const send = page.getByRole("button", { name: "Send message" });
  await expect(send).toBeEnabled();
  release();
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("Addiction Counseling");
  await expect(page.locator(".record")).not.toContainText(
    "Mental Health Counseling",
  );
  await expect(page.locator(".record")).toContainText("North Carolina");
});

test("late failure after reset cannot restore the old question over a new draft", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const sent = new Promise<void>((resolve) => {
    started = resolve;
  });
  let completed!: () => void;
  const finished = new Promise<void>((resolve) => {
    completed = resolve;
  });
  await page.route("**/api/chat", async (route) => {
    started();
    await held;
    await route.fulfill({
      status: 503,
      json: { error: "Synthetic unavailable datastore" },
    });
    completed();
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill("Mental Health Counseling in California");
  await input.press("Enter");
  await sent;
  await page.getByRole("button", { name: "New conversation" }).click();
  await input.fill("My new draft");
  release();
  await finished;
  await expect(
    page.getByRole("button", { name: "Send message" }),
  ).toBeEnabled();
  await expect(input).toHaveValue("My new draft");
  await expect(page.locator(".error[role=alert]")).toHaveCount(0);
});

test("a failed request restores the question and a retry clears the error", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/chat", async (route) => {
    requests++;
    if (requests === 1) {
      await route.fulfill({
        status: 503,
        json: { error: "Synthetic temporary failure" },
      });
      return;
    }
    const body = route.request().postDataJSON();
    await route.fulfill({
      json: {
        ...chat(body.message, body.context),
        provider: "deterministic",
        interpretation: "local",
        elapsedMs: 1,
      },
    });
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  const question = "Mental Health Counseling in California";
  await input.fill(question);
  await input.press("Enter");
  await expect(page.locator(".error[role=alert]")).toContainText(
    "Synthetic temporary failure",
  );
  await expect(input).toHaveValue(question);
  await expect(page.locator(".record")).toHaveCount(0);
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("California");
  await expect(page.locator(".error[role=alert]")).toHaveCount(0);
  expect(requests).toBe(2);
});

test("unavailable datastore status stays usable and recovers after reload", async ({
  page,
}) => {
  let recovered = false;
  await page.route("**/api/status", async (route) => {
    if (!recovered) {
      await route.fulfill({
        status: 503,
        json: { error: "Synthetic datastore temporarily unavailable" },
      });
    } else await route.continue();
  });
  await page.goto("/");
  await expect(
    page.getByText("Synthetic datastore temporarily unavailable", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeEditable();
  recovered = true;
  await page.reload();
  await expect(
    page.getByText("282 programs · 58 jurisdictions", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Synthetic datastore temporarily unavailable", {
      exact: true,
    }),
  ).toHaveCount(0);
});
