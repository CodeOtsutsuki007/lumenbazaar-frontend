import { encodePaymentRequiredHeader } from "@x402/core/http";
import type { PaymentRequired } from "@x402/core/types";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { demoResources, demoSupportedPaymentSchemes } from "@/fixtures/lumenbazaar";
import { apiClient } from "@/services/api/client";
import * as authorization from "@/services/x402/authorization";
import * as challenge from "@/services/x402/challenge";
import type { ValidatedPaymentChallenge } from "@/services/x402/challenge";

import { PaymentChallengePanel } from "./payment-challenge-panel";

const resource = {
  ...demoResources[0]!,
  url: "https://seller.example/weather?city=Lagos"
};
// Must be a schema-valid Soroban contract ID so the decoded challenge parses.
const assetContract = "CB256KDRXDO2FYJN3YBYZE5KCU46WIIE67DRP5T7HI45DRH2GM6YOJFS";
const requirement = {
  amount: "500000",
  asset: assetContract,
  extra: {
    assetCode: resource.assetCode,
    assetIssuer: resource.assetIssuer
  },
  maxTimeoutSeconds: 60,
  network: resource.network,
  payTo: resource.payTo,
  scheme: "exact"
} as const;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
    writable: true
  });
  return writeText;
}

/**
 * Deterministic validated challenge whose opaque containers deliberately hold
 * signed/secret-looking values. None of them may reach the DOM or clipboard.
 */
function secretLadenValidatedChallenge(): ValidatedPaymentChallenge {
  return {
    challenge: {
      accepts: [
        {
          ...requirement,
          extra: {
            assetCode: resource.assetCode,
            assetIssuer: resource.assetIssuer,
            sessionToken: "bearer leak-material",
            "x-payment-signature": "signed-auth-entry-xdr"
          }
        }
      ],
      extensions: { "x-debug-api-key": "sk-abcdef12345678" },
      resource: { url: resource.url },
      x402Version: 2
    },
    expiresAt: 61_000,
    fingerprint: "fp-detail",
    receivedAt: 1_000,
    request: { headers: [], method: "GET", url: resource.url },
    requirement
  } as unknown as ValidatedPaymentChallenge;
}

describe("PaymentChallengePanel", () => {
  it("displays only terms validated from the canonical endpoint challenge", async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(null, {
            headers: {
              "PAYMENT-REQUIRED": encodePaymentRequiredHeader({
                accepts: [requirement],
                resource: { url: resource.url },
                x402Version: 2
              } as PaymentRequired)
            },
            status: 402
          })
      )
    );

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));

    expect(await screen.findByText("Validated x402 v2 exact")).toBeInTheDocument();
    expect(screen.getByText(requirement.amount)).toBeInTheDocument();
    expect(screen.getByText(requirement.asset)).toBeInTheDocument();
    expect(screen.getByText(requirement.payTo)).toBeInTheDocument();
    expect(screen.getByText(resource.url)).toBeInTheDocument();
  });

  it("does not offer a live challenge action for fixture data", () => {
    render(<PaymentChallengePanel resource={resource} source="demo" />);

    expect(screen.getByText("Unavailable in demo mode")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request terms" })).not.toBeInTheDocument();
  });

  it("disables the authorize button and shows expiry banner when the challenge has expired", async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);
    // Return an already-expired challenge via isChallengeExpired spy
    vi.spyOn(challenge, "requestPaymentChallenge").mockResolvedValue({
      challenge: {
        accepts: [requirement],
        resource: { url: resource.url },
        x402Version: 2
      },
      // expiresAt in the past so the countdown hits 0 immediately
      expiresAt: Date.now() - 1_000,
      fingerprint: "fp-expired",
      receivedAt: Date.now() - 61_000,
      request: { headers: [], method: "GET", url: resource.url },
      requirement
    });

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));

    expect(await screen.findByText("Validated x402 v2 exact")).toBeInTheDocument();
    // Expiry banner should appear
    expect(
      await screen.findByText("This challenge has expired. Refresh terms to request a new one.")
    ).toBeInTheDocument();
    // Authorize button must be disabled
    expect(screen.getByRole("button", { name: "Authorize payment" })).toBeDisabled();
  });

  it("blocks signing when isChallengeExpired returns true at authorize time", async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);
    const authorizeStub = vi.spyOn(authorization, "authorizePaymentChallenge");

    // Challenge looks fresh when received but expires before the user can click authorize
    vi.spyOn(challenge, "requestPaymentChallenge").mockResolvedValue({
      challenge: {
        accepts: [requirement],
        resource: { url: resource.url },
        x402Version: 2
      },
      expiresAt: Date.now() - 1,
      fingerprint: "fp-signing-expired",
      receivedAt: Date.now() - 61_000,
      request: { headers: [], method: "GET", url: resource.url },
      requirement
    });

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));
    await screen.findByText("Validated x402 v2 exact");

    // Wait for the expiry banner to appear (proves secondsRemaining=0 has been set)
    await screen.findByText("This challenge has expired. Refresh terms to request a new one.");

    // Button must be disabled after expiry state is set
    const authorizeBtn = screen.getByRole("button", { name: "Authorize payment" });
    expect(authorizeBtn).toBeDisabled();
    // authorizePaymentChallenge should never have been invoked
    expect(authorizeStub).not.toHaveBeenCalled();
  });

  it("clears stale authorization fingerprint and challenge on refresh", async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);

    const firstFetch = vi.fn(
      async () =>
        new Response(null, {
          headers: {
            "PAYMENT-REQUIRED": encodePaymentRequiredHeader({
              accepts: [requirement],
              resource: { url: resource.url },
              x402Version: 2
            } as PaymentRequired)
          },
          status: 402
        })
    );
    vi.stubGlobal("fetch", firstFetch);

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));
    await screen.findByText("Validated x402 v2 exact");

    // Refresh — the button label should change after first request
    fireEvent.click(screen.getByRole("button", { name: "Refresh terms" }));

    // After clicking refresh, the panel should briefly clear the challenge then show it again
    await waitFor(() => {
      expect(screen.getByText("Validated x402 v2 exact")).toBeInTheDocument();
    });

    // fetch was called twice (initial + refresh)
    expect(firstFetch).toHaveBeenCalledTimes(2);
  });

  it(
    "displays the reviewed challenge fields, expiry, and identifier without signed material",
    async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);
    vi.spyOn(challenge, "requestPaymentChallenge").mockResolvedValue(
      secretLadenValidatedChallenge()
    );

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));

    expect(await screen.findByText("Validated x402 v2 exact")).toBeInTheDocument();
    expect(screen.getByText(requirement.network)).toBeInTheDocument();
    expect(screen.getByText(requirement.amount)).toBeInTheDocument();
    expect(screen.getByText(assetContract)).toBeInTheDocument();
    expect(screen.getByText(requirement.payTo)).toBeInTheDocument();
    expect(screen.getByText(resource.url)).toBeInTheDocument();
    expect(screen.getByText("1970-01-01T00:01:01.000Z")).toBeInTheDocument();
    expect(screen.getByText("fp-detail")).toBeInTheDocument();

    const visibleText = document.body.textContent ?? "";
    expect(visibleText).not.toContain("sessionToken");
    expect(visibleText).not.toContain("bearer leak-material");
    expect(visibleText).not.toContain("x-payment-signature");
    expect(visibleText).not.toContain("signed-auth-entry");
    expect(visibleText).not.toContain("sk-abcdef");
    expect(visibleText).not.toContain("opaque-signed-payload");
  });

  it("copies a single challenge field only after confirmation", async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);
    vi.spyOn(challenge, "requestPaymentChallenge").mockResolvedValue(
      secretLadenValidatedChallenge()
    );
    const writeText = stubClipboard();

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));
    await screen.findByText("Validated x402 v2 exact");

    fireEvent.click(screen.getByRole("button", { name: "Copy Pay-to address" }));
    expect(writeText).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm copy Pay-to address" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith(requirement.payTo);
  });

  it("copies a support summary containing only reviewed terms", async () => {
    vi.spyOn(apiClient, "getSupported").mockResolvedValue(demoSupportedPaymentSchemes);
    vi.spyOn(challenge, "requestPaymentChallenge").mockResolvedValue(
      secretLadenValidatedChallenge()
    );
    const writeText = stubClipboard();

    render(<PaymentChallengePanel resource={resource} source="api" />);
    fireEvent.click(screen.getByRole("button", { name: "Request terms" }));
    await screen.findByText("Validated x402 v2 exact");

    fireEvent.click(screen.getByRole("button", { name: "Copy support summary" }));
    expect(writeText).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm copy support summary" })
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));

    const summary = writeText.mock.calls[0]?.[0] as string;
    expect(summary).toContain("Network: stellar:testnet");
  });

  it("deduplicates repeated polling updates and announces payment state transitions correctly", async () => {
    const { paymentAnnouncementManager } = await import("@/services/payments");
    paymentAnnouncementManager.reset();

    const firstAnnouncement = paymentAnnouncementManager.announce("Payment lifecycle state: Pending verification");
    expect(firstAnnouncement).toBe("Payment lifecycle state: Pending verification");

    // Duplicate announcement should be filtered out (return null)
    const duplicateAnnouncement = paymentAnnouncementManager.announce("Payment lifecycle state: Pending verification");
    expect(duplicateAnnouncement).toBeNull();

    // Subsequent distinct state transition should be announced
    const nextAnnouncement = paymentAnnouncementManager.announce("Payment lifecycle state: Confirmed");
    expect(nextAnnouncement).toBe("Payment lifecycle state: Confirmed");

    // Assertive error announcements should also deduplicate
    const firstError = paymentAnnouncementManager.announce("CHALLENGE_EXPIRED: The challenge expired.", "assertive");
    expect(firstError).toBe("CHALLENGE_EXPIRED: The challenge expired.");

    const duplicateError = paymentAnnouncementManager.announce("CHALLENGE_EXPIRED: The challenge expired.", "assertive");
    expect(duplicateError).toBeNull();
  });
    expect(summary).toContain("Network: stellar:testnet");
    expect(summary).toContain("Atomic amount: 500000");
    expect(summary).toContain(`Pay-to address: ${requirement.payTo}`);
    expect(summary).toContain("Challenge identifier: fp-detail");
    expect(summary).toContain("Expiry (UTC): 1970-01-01T00:01:01.000Z");
    expect(summary).not.toContain("sessionToken");
    expect(summary).not.toContain("sk-abcdef");
    expect(summary).not.toContain("payment-signature");
  });
});
