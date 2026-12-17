/**
 * Challenge details exposure - focused E2E coverage.
 *
 * Verifies, on both desktop and mobile projects, that the resource detail page
 * exposes reviewed payment fields with confirmation-gated copy actions, keeps
 * opaque extension payloads and signed material out of the DOM, and wraps long
 * values so narrow viewports never scroll horizontally.
 */

import { expect, test } from "@playwright/test";

const demoResourcePath = "/resources/resource_weather_lagos";
const demoPayTo = "GBZXN7PIRZGNMHGAIQW7QEJWW36L5CVVNRYANMDW2G3QOF2VCR4DQSQE";

test.describe("Challenge details exposure", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(demoResourcePath);
    await expect(page.getByRole("heading", { name: "Catalog payment summary" })).toBeVisible();
  });

  test("shows reviewed fields with per-field copy actions and no raw payload dump", async ({
    page
  }) => {
    await expect(page.getByRole("button", { name: "Copy Network" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy Amount" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy Asset issuer" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy Pay-to address" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy Resource" })).toBeVisible();

    // The whole-payload "Copy JSON" action is gone.
    await expect(page.getByRole("button", { name: "Copy JSON" })).toHaveCount(0);

    const visibleText = await page.locator("body").innerText();
    // Opaque discovery extensions are not rendered.
    expect(visibleText).not.toContain("metadataQuality");
    expect(visibleText).not.toContain("recentSettlementStatus");
    expect(visibleText).not.toContain("assetContract");
    // Serialized requirement JSON is not rendered.
    expect(visibleText).not.toContain('"resourceId"');
    expect(visibleText).not.toContain('"assetIssuer"');
    // Signed material never appears in the visible DOM.
    expect(visibleText).not.toContain("PAYMENT-SIGNATURE");
    expect(visibleText).not.toContain("signed-auth-entry");
    expect(visibleText).not.toContain("sk-");
  });

  test("requires confirmation before copying a field, then copies only that value", async ({
    page,
    context
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(page.url()).origin
    });

    const copyButton = page.getByRole("button", { name: "Copy Pay-to address" });
    await copyButton.click();

    const confirmButton = page.getByRole("button", { name: "Confirm copy Pay-to address" });
    await expect(confirmButton).toBeVisible();

    // First click only armed the copy; nothing has been written yet.
    const beforeConfirm = await page.evaluate(() => navigator.clipboard.readText());
    expect(beforeConfirm).not.toBe(demoPayTo);

    await confirmButton.click();
    await expect(page.getByRole("button", { name: "Copied Pay-to address" })).toBeVisible();

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toBe(demoPayTo);
  });

  test("keeps the demo challenge panel read-only without live payment terms", async ({ page }) => {
    await expect(page.getByText("Unavailable in demo mode")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Request terms|Refresh terms/ })
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Authorize payment" })).toHaveCount(0);
  });

  test("wraps long values and avoids horizontal overflow on narrow viewports", async ({ page }) => {
    const payToField = page
      .locator("dl div")
      .filter({ hasText: "Pay-to address" })
      .filter({ hasText: demoPayTo })
      .first();
    const payToValue = payToField.locator("dd");
    await expect(payToValue).toBeVisible();

    const wordBreak = await payToValue.evaluate(
      (element) => getComputedStyle(element).wordBreak
    );
    expect(wordBreak).toBe("break-all");

    const overflowPx = await page.evaluate(
      () =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflowPx).toBeLessThanOrEqual(1);
  });
});
