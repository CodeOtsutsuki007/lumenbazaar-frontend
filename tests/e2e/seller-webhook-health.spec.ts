import { expect, test } from "@playwright/test";

test.describe("seller webhook health safe view", () => {
  test("shows a fail-closed unavailable state without fixtures and fits the viewport", async ({
    page
  }) => {
    await page.goto("/seller");

    await expect(page.getByRole("heading", { name: "Webhook endpoint health" })).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: "No sample or cached records are shown." })
    ).toBeVisible();
    await expect(page.getByText("SYNTHETIC_SECRET_MUST_NOT_ESCAPE")).toHaveCount(0);

    const dimensions = await page.evaluate(() => ({
      bodyClientWidth: document.body.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
      viewportWidth: window.innerWidth
    }));
    expect(dimensions.bodyScrollWidth).toBeLessThanOrEqual(dimensions.bodyClientWidth);
    expect(dimensions.bodyClientWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  });
});
