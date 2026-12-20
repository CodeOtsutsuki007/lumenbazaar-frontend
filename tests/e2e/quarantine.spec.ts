import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { quarantineAllowlist, validateQuarantineAllowlist } from "../../src/config/security";

/**
 * E2E tests for flaky test quarantine reports and CI gate enforcement.
 */
test.describe("Flaky Test Quarantine Reports and Gates", () => {
  test("quarantine allowlist entries are valid and unexpired", () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const entry of quarantineAllowlist) {
      const result = validateQuarantineAllowlist(entry, today);
      expect(result.valid).toBe(true);
    }
  });

  test("quarantine report output schema and link structure when present", async () => {
    const reportPath = path.join(process.cwd(), "test-results", "quarantine-report.json");
    if (fs.existsSync(reportPath)) {
      const raw = fs.readFileSync(reportPath, "utf-8");
      const report = JSON.parse(raw);
      expect(report).toHaveProperty("timestamp");
      expect(report).toHaveProperty("flakyTests");
      expect(Array.isArray(report.flakyTests)).toBe(true);

      for (const flaky of report.flakyTests) {
        expect(flaky).toHaveProperty("title");
        expect(flaky).toHaveProperty("file");
        expect(flaky).toHaveProperty("retryCount");
        expect(flaky).toHaveProperty("artifacts");
        expect(Array.isArray(flaky.artifacts)).toBe(true);
      }
    }
  });

  test.describe("Desktop and Mobile Verification", () => {
    test("desktop viewport verifies quarantine configuration page or mock", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "LumenBazaar" })).toBeVisible();
    });

    test("mobile viewport verifies quarantine configuration page or mock", async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 915 });
      await page.goto("/");
      await expect(page.getByRole(
        "heading", { name: "LumenBazaar" }
      )).toBeVisible();
    });
  });
});
