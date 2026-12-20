import { describe, it, expect } from "vitest";
import { validateQuarantineAllowlist, type TestQuarantineEntry } from "../../src/config/security";

describe("Test Quarantine Allowlist Validation", () => {
  it("accepts a valid unexpired quarantine entry", () => {
    const entry: TestQuarantineEntry = {
      specPattern: "tests/e2e/flaky.spec.ts",
      owner: "dev@lumenbazaar.com",
      expiry: "2029-01-01",
      reason: "Flaky UI transition"
    };
    const result = validateQuarantineAllowlist(entry, "2026-10-07");
    expect(result.valid).toBe(true);
  });

  it("rejects an expired quarantine entry", () => {
    const entry: TestQuarantineEntry = {
      specPattern: "tests/e2e/flaky.spec.ts",
      owner: "dev@lumenbazaar.com",
      expiry: "2025-01-01",
      reason: "Expired"
    };
    const result = validateQuarantineAllowlist(entry, "2026-10-07");
    expect(result.valid).toBe(false);
    expect(result.error).toBe("EXPIRED_QUARANTINE_ENTRY");
  });

  it("rejects release-critical payment quarantine entries", () => {
    const entry: TestQuarantineEntry = {
      specPattern: "tests/release-e2e/payment-release.spec.ts",
      owner: "operator@lumenbazaar.com",
      expiry: "2029-01-01",
      reason: "Attempting to quarantine payment release check"
    };
    const result = validateQuarantineAllowlist(entry, "2026-10-07");
    expect(result.valid).toBe(false);
    expect(result.error).toBe("PAYMENT_RELEASE_QUARANTINE_PROHIBITED");
  });
});
