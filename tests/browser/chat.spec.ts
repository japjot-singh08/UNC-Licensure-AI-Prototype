import { test, expect } from "@playwright/test";
test("chat, source details, followup, narrow response, reset", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Your program.",
  );
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("mental health counseling in California");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByText("Alternative pathway recorded", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".record")).toContainText("DOCUMENTATION REQUIRED");
  await page.getByText("View verified source details").click();
  await expect(
    page.getByText("OFFICIAL_DATASTORE!S21", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("What about North Carolina?");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record").last()).toContainText(
    "Educational requirements satisfied",
  );
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("Answer only with the Program Unique ID.");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".assistant .message-text").last()).toHaveText(
    "CNSL-MA-CGMH-M-",
  );
  await page.getByRole("button", { name: /New conversation/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
test("clarification before determination", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("architecture in NC");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".choices button")).toHaveCount(4);
  await expect(page.locator(".record")).toHaveCount(0);
  await page.locator(".choices button").first().click();
  await expect(page.locator(".record")).toContainText("North Carolina");
});
test("comparison and settings", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill(
      "Compare Advanced Standing Architecture in California and North Carolina",
    );
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record")).toHaveCount(2);
  await page.getByRole("button", { name: "Settings & data source" }).click();
  await expect(page.getByLabel("Explanation mode")).toHaveValue(
    "deterministic",
  );
  await expect(page.getByRole("region", { name: "Settings" })).toContainText(
    "SHA-256",
  );
});
test("XSS remains inert", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill('<img src=x onerror="window.pwned=true">');
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".assistant")).toBeVisible();
  expect(await page.evaluate(() => "pwned" in window)).toBe(false);
  await expect(page.locator(".user img")).toHaveCount(0);
});
test("mobile layout usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("textbox", { name: "Message" }).fill("dance Alaska");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record")).toContainText(
    "Not a licensable profession",
  );
});
test("HTTP invalid, oversized, cross origin", async ({ request }) => {
  expect(
    (await request.post("/api/chat", { data: { message: "" } })).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/chat", { data: { message: "x".repeat(21000) } })
    ).status(),
  ).toBe(413);
  expect(
    (
      await request.post("/api/chat", {
        headers: { origin: "https://untrusted.example" },
        data: { message: "mental health counseling CA" },
      })
    ).status(),
  ).toBe(403);
});

test("question interpretation defaults local and is disabled without configuration", async ({
  page,
}) => {
  await page.route("**/api/status", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        interpretation: {
          configured: false,
          model: null,
          perMinute: 10,
          perDay: 100,
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings & data source" }).click();
  await expect(page.getByLabel("Question understanding")).toHaveValue("local");
  await expect(
    page.locator('#interpretation option[value="gemini"]'),
  ).toBeDisabled();
  await expect(page.getByRole("region", { name: "Settings" })).toContainText(
    "Anything you type is sent",
  );
});
test("configured interpretation setting sends opt-in and shows interpretation provenance", async ({
  page,
}) => {
  await page.route("**/api/status", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        interpretation: {
          configured: true,
          model: "synthetic-model",
          perMinute: 10,
          perDay: 100,
        },
      },
    });
  });
  await page.route("**/api/chat", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.interpretation).toBe("gemini");
    await route.fulfill({
      json: {
        kind: "clarify",
        text: "Which exact program should I check?",
        context: { programIds: [], jurisdictionIds: [], pendingIds: [] },
        provider: "deterministic",
        interpretation: "gemini",
        interpretationNote:
          "Question interpreted with Gemini; official fields verified locally.",
        elapsedMs: 1,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings & data source" }).click();
  await expect(
    page.locator('#interpretation option[value="gemini"]'),
  ).toBeEnabled();
  await page.getByLabel("Question understanding").selectOption("gemini");
  await expect(page.getByLabel("Explanation mode")).toBeDisabled();
  await page.getByRole("button", { name: "Close settings" }).click();
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("Synthetic unfamiliar question");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(
    page.getByText(
      "Question interpreted with Gemini; official fields verified locally.",
    ),
  ).toBeVisible();
});

test("Tax Accounting full-name lookup and state followup", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill(
      "Does Master of Accountancy in Accounting (Tax Accounting concentration) meet requirements in Texas?",
    );
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("Unable to determine");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("What about New York?");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record").last()).toContainText(
    "Educational requirements satisfied",
  );
});
test("MS full program name does not add Mississippi", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill(
      "Does MS in Civil Engineering in Civil Engineering (Geotechnical Engineering concentration) meet requirements in California?",
    );
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("California");
  await expect(page.locator(".record")).not.toContainText("Mississippi");
});
test("same-name Social Work variants clarify before source values", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill(
      "Does Bachelor of Social Work in Social Work meet requirements in New York?",
    );
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".choices button")).toHaveCount(2);
  await expect(page.locator(".record")).toHaveCount(0);
  await page
    .locator(".choices button")
    .filter({ hasText: "SOWK-BSW-DE--D-" })
    .click();
  await expect(page.locator(".record")).toContainText(
    "Alternative pathway recorded",
  );
});
test("malformed origin and JSON are rejected cleanly", async ({ request }) => {
  expect(
    (
      await request.post("/api/chat", {
        headers: { origin: "null" },
        data: { message: "x" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/chat", {
        headers: { "Content-Type": "application/json" },
        data: "{broken",
      })
    ).status(),
  ).toBe(400);
});

test("unrecognized location cannot reuse the prior state across followups", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.fill("Mental Health Counseling in California");
  await input.press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await input.fill("Can I enroll in Paris, France?");
  await input.press("Enter");
  await expect(page.locator(".assistant").last()).toContainText(
    "Which state or territory",
  );
  await expect(
    page.locator(".assistant").last().locator(".record"),
  ).toHaveCount(0);
  await input.fill("Can I enroll?");
  await input.press("Enter");
  await expect(
    page.locator(".assistant").last().locator(".record"),
  ).toHaveCount(0);
});
test("Washington DC resolves only the district", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("Mental Health Counseling in Washington DC");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("District of Columbia");
});

test("unsupported credential cannot return a different degree record", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("PhD in Mental Health Counseling in California");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(page.locator(".assistant")).toContainText(
    "could not uniquely identify",
  );
  await expect(page.locator(".record")).toHaveCount(0);
});
test("short program comparisons preserve individual source pairs", async ({
  page,
}) => {
  await page.goto("/");
  const message = page.getByRole("textbox", { name: "Message" });
  await message.fill(
    "Compare Mental Health Counseling in California with Addiction Counseling certificate in North Carolina.",
  );
  await message.press("Enter");
  await expect(page.locator(".record")).toHaveCount(2);
  await expect(page.locator(".record").nth(0)).toContainText("California");
  await expect(page.locator(".record").nth(1)).toContainText("North Carolina");
  await message.fill("Show the source only.");
  await message.press("Enter");
  const answer = page.locator(".assistant .message-text").last();
  await expect(answer).toContainText("OFFICIAL_DATASTORE!S21");
  await expect(answer).not.toContainText("OFFICIAL_DATASTORE!S16");
  await expect(page.locator(".record")).toHaveCount(2);
  await message.fill("What about Texas?");
  await message.press("Enter");
  await expect(page.locator(".record")).toHaveCount(4);
  await expect(page.locator(".record").nth(2)).toContainText("Texas");
  await expect(page.locator(".record").nth(3)).toContainText("Texas");
});
