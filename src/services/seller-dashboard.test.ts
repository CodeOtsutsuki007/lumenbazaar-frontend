import { describe, expect, it } from "vitest";

import type { PaymentActivity } from "./payments";
import {
  loadSellerDashboard,
  loadSellerWebhookHealth,
  summarizeSellerEarnings
} from "./seller-dashboard";

describe("seller webhook health", () => {
  const responsePayload = {
    sellerId: "seller_active",
    endpoints: [
      {
        id: "endpoint_main",
        label: "Order notifications",
        verificationStatus: "verified",
        signingSecret: "SYNTHETIC_SECRET_MUST_NOT_ESCAPE",
        url: "https://hooks.example.test/path?token=PRIVATE"
      }
    ],
    deliveries: [
      {
        id: "delivery_ok",
        endpointId: "endpoint_main",
        eventType: "order.created",
        status: "succeeded",
        createdAt: "2026-12-18T10:00:00.000Z",
        responseClass: 204,
        retryCount: 0,
        signature: "SYNTHETIC_SIGNATURE_MUST_NOT_ESCAPE",
        responseBody: "SYNTHETIC_BODY_MUST_NOT_ESCAPE"
      },
      {
        id: "orphan_delivery",
        endpointId: "not_an_active_endpoint",
        eventType: "order.created",
        status: "pending",
        createdAt: "2026-12-18T10:01:00.000Z",
        responseClass: null,
        retryCount: 2
      }
    ]
  };

  it("returns allowlisted active-seller records and drops secret, body, and orphan fields", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify(responsePayload), { status: 200 })
    );
    const result = await loadSellerWebhookHealth("seller_active", {
      baseUrl: "https://api.example.test/",
      fetchImpl,
      mode: "local"
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.example.test/v1/sellers/seller_active/webhooks",
      expect.objectContaining({ credentials: "include", cache: "no-store" })
    );
    expect(result.status).toBe("available");
    if (result.status !== "available") throw new Error("Expected available webhook data");
    expect(result.data).toEqual({
      sellerId: "seller_active",
      endpoints: [
        { id: "endpoint_main", label: "Order notifications", verificationStatus: "verified" }
      ],
      deliveries: [
        {
          id: "delivery_ok",
          endpointId: "endpoint_main",
          eventType: "order.created",
          status: "succeeded",
          createdAt: "2026-12-18T10:00:00.000Z",
          responseClass: "2xx",
          retryCount: 0
        }
      ]
    });
    expect(JSON.stringify(result)).not.toMatch(/SYNTHETIC_(?:SECRET|SIGNATURE|BODY)|PRIVATE/);
  });

  it("fails closed when the backend returns another seller's records", async () => {
    const result = await loadSellerWebhookHealth("seller_active", {
      fetchImpl: async () =>
        new Response(JSON.stringify({ ...responsePayload, sellerId: "seller_other" }), {
          status: 200
        }),
      mode: "local"
    });
    expect(result).toEqual({ status: "unavailable" });
  });

  it("does not call the API or show fixture records in demo mode", async () => {
    const fetchImpl = vi.fn();
    expect(await loadSellerWebhookHealth("seller_active", { fetchImpl, mode: "demo" })).toEqual({
      status: "unavailable"
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns unavailable when endpoint data is missing or malformed", async () => {
    for (const fetchImpl of [
      async () => new Response("{}", { status: 404 }),
      async () => new Response("not-json", { status: 200 }),
      async () =>
        new Response(
          JSON.stringify({
            sellerId: "seller_active",
            endpoints: [],
            deliveries: [{ status: "failed" }]
          }),
          { status: 200 }
        )
    ]) {
      expect(await loadSellerWebhookHealth("seller_active", { fetchImpl, mode: "local" })).toEqual({
        status: "unavailable"
      });
    }
  });
});

describe("seller dashboard", () => {
  it("summarizes seller identity, resources, and recent payments", () => {
    const dashboard = loadSellerDashboard("seller_atlas_weather", "demo");

    expect(dashboard.identityStatus).toBe("connected");
    expect(dashboard.verificationStatus).toBe("verified");
    expect(dashboard.resourceCount).toBe(1);
    expect(dashboard.recentPayments).toHaveLength(1);
  });

  it("rejects fixture seller data outside demo mode", () => {
    expect(() => loadSellerDashboard("seller_atlas_weather", "testnet")).toThrow(
      "Bundled fixtures"
    );
  });
});

function activity(
  overrides: Partial<PaymentActivity["attempt"]> = {},
  settlementStatus?: "settled" | "failed" | "pending"
): PaymentActivity {
  const attempt = {
    amount: "1.0000000",
    assetCode: "USDC",
    assetIssuer: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
    createdAt: "2026-09-02T16:00:00.000Z",
    network: "stellar:testnet" as const,
    sellerId: "seller_atlas_weather",
    status: "settled" as const,
    ...overrides
  };

  return {
    attempt,
    ...(settlementStatus === undefined
      ? {}
      : {
          settlement: {
            id: `settlement_${attempt.amount}`,
            network: attempt.network,
            paymentAttemptId: "attempt",
            status: settlementStatus
          } as PaymentActivity["settlement"]
        })
  } as PaymentActivity;
}

describe("seller earnings summary", () => {
  it("never combines the same symbol from different issuers", () => {
    const summary = summarizeSellerEarnings([
      activity({ amount: "1.5" }),
      activity({
        amount: "2.25",
        assetIssuer: "GBZXN7PIRZGNMHGAIQW7QEJWW36L5CVVNRYANMDW2G3QOF2VCR4DQSQE"
      })
    ]);

    expect(summary.groups).toHaveLength(2);
    expect(summary.groups.map((group) => group.settledTotal)).toEqual(["1.5", "2.25"]);
  });

  it("separates networks and reports the covered time range", () => {
    const summary = summarizeSellerEarnings([
      activity({ createdAt: "2026-09-01T00:00:00.000Z" }),
      activity({ createdAt: "2026-09-03T00:00:00.000Z", network: "stellar:pubnet" })
    ]);

    expect(summary.groups).toHaveLength(2);
    expect(summary.from).toBe("2026-09-01T00:00:00.000Z");
    expect(summary.to).toBe("2026-09-03T00:00:00.000Z");
  });

  it("keeps zero and very large settled totals exact", () => {
    const summary = summarizeSellerEarnings([
      activity({ amount: "0.0000000" }),
      activity({ amount: "9007199254740992.0000001" })
    ]);

    expect(summary.groups[0]?.settledTotal).toBe("9007199254740992.0000001");
  });

  it("counts pending and failed attempts without adding them to settled totals", () => {
    const summary = summarizeSellerEarnings([
      activity({ amount: "1" }),
      activity({ amount: "5", status: "verified" }, "pending"),
      activity({ amount: "7", status: "failed" }, "failed")
    ]);

    expect(summary.groups).toHaveLength(1);
    expect(summary.groups[0]).toMatchObject({
      failedCount: 1,
      pendingCount: 1,
      settledCount: 1,
      settledTotal: "1"
    });
  });

  it("marks an unparseable amount unavailable instead of dropping it", () => {
    const summary = summarizeSellerEarnings([activity({ amount: "not-a-number" })]);

    expect(summary.groups[0]).toMatchObject({ amountUnavailable: true, settledTotal: null });
    expect(summary.unavailable).toBe(true);
  });

  it("returns an empty, available summary without activity", () => {
    expect(summarizeSellerEarnings([])).toEqual({
      from: null,
      groups: [],
      to: null,
      unavailable: false
    });
  });
});
