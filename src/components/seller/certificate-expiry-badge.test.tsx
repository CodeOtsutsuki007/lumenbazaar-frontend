import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CertificateExpiryBadge, computeCertificateStatus } from "./certificate-expiry-badge";

describe("computeCertificateStatus boundary tests", () => {
  const baseTime = Date.parse("2026-10-07T12:00:00.000Z");

  it("returns healthy when more than 14 days remain", () => {
    const expiresAt = "2026-11-07T12:00:00.000Z"; // 31 days
    const res = computeCertificateStatus(expiresAt, baseTime);
    expect(res.status).toBe("healthy");
    expect(res.daysRemaining).toBe(31);
  });

  it("returns expiring_soon at exactly 14 days threshold", () => {
    const expiresAt = "2026-10-21T12:00:00.000Z"; // exactly 14 days
    const res = computeCertificateStatus(expiresAt, baseTime);
    expect(res.status).toBe("expiring_soon");
    expect(res.daysRemaining).toBe(14);
  });

  it("returns expiring_soon when 1 day remains", () => {
    const expiresAt = "2026-10-08T12:00:00.000Z"; // 1 day
    const res = computeCertificateStatus(expiresAt, baseTime);
    expect(res.status).toBe("expiring_soon");
    expect(res.daysRemaining).toBe(1);
  });

  it("returns expired when expiry time is in the past", () => {
    const expiresAt = "2026-10-06T12:00:00.000Z"; // -1 day
    const res = computeCertificateStatus(expiresAt, baseTime);
    expect(res.status).toBe("expired");
    expect(res.daysRemaining).toBeLessThan(0);
  });

  it("returns unknown when expiry is null or invalid", () => {
    expect(computeCertificateStatus(null, baseTime).status).toBe("unknown");
    expect(computeCertificateStatus("not-a-date", baseTime).status).toBe("unknown");
  });
});

describe("CertificateExpiryBadge component", () => {
  it("renders remediation link and state label", () => {
    render(
      <CertificateExpiryBadge
        certificate={{
          domain: "example.com",
          expiresAt: "2026-11-07T12:00:00.000Z",
          status: "healthy",
          daysRemaining: 31
        }}
        serverTime={Date.parse("2026-10-07T12:00:00.000Z")}
      />
    );

    expect(screen.getByText(/Certificate valid/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Remediation guidance/ })).toHaveAttribute(
      "href",
      "/docs/domain-verification"
    );
  });
});
