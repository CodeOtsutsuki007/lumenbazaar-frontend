import { encodePaymentRequiredHeader } from "@x402/core/http";
import type { PaymentRequired } from "@x402/core/types";
import { describe, expect, it, vi } from "vitest";

import type { Resource, SupportedPaymentSchemes } from "@/services/api/schemas";

import {
  assertNoSecretMaterial,
  assertChallengeFresh,
  challengeDetailFields,
  challengeSecondsRemaining,
  challengeSupportSummary,
  ChallengeError,
  expectedTermsForResource,
  isChallengeExpired,
  redactSecretMaterial,
  redactedChallengeValue,
  requestPaymentChallenge,
  type ExpectedChallengeTerms
} from "./challenge";

const resourceUrl = "https://seller.example/weather?city=Lagos";
const requirement = {
  amount: "500000",
  asset: "CB256KDRXDO2FYJN3YBYZE5KCU46WIIE67DRP5T7HI45DRH2GM6YOJFS",
  extra: {
    assetCode: "USDC",
    assetIssuer: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
  },
  maxTimeoutSeconds: 60,
  network: "stellar:testnet",
  payTo: "GBZXN7PIRZGNMHGAIQW7QEJWW36L5CVVNRYANMDW2G3QOF2VCR4DQSQE",
  scheme: "exact"
} as const;
const expected: ExpectedChallengeTerms = {
  amount: requirement.amount,
  asset: requirement.asset,
  network: requirement.network,
  payTo: requirement.payTo,
  resourceUrl
};
const deployedCompatibleChallenge = {
  accepts: [requirement],
  resource: {
    description: "Current weather",
    mimeType: "application/json",
    url: resourceUrl
  },
  x402Version: 2 as const
};

describe("x402 v2 challenge handling", () => {
  it("decodes a backend-compatible canonical header and preserves the unpaid request", async () => {
    const result = await requestPaymentChallenge(request(), expected, {
      fetchImpl: challengeFetch(deployedCompatibleChallenge),
      now: () => 1_000
    });

    expect(result.requirement).toEqual(requirement);
    expect(result.expiresAt).toBe(61_000);
    expect(result.request).toEqual({
      headers: [["accept", "application/json"]],
      method: "GET",
      url: resourceUrl
    });
  });

  it.each([
    ["asset", { asset: "CDIFFERENT" }],
    ["amount", { amount: "500001" }],
    ["recipient", { payTo: "GDIFFERENT" }]
  ])("rejects a mutated %s", async (_field, mutation) => {
    await expectChallengeCode(
      { ...deployedCompatibleChallenge, accepts: [{ ...requirement, ...mutation }] },
      "CHALLENGE_MISMATCH"
    );
  });

  it("rejects a mutated network", async () => {
    await expectChallengeCode(
      {
        ...deployedCompatibleChallenge,
        accepts: [{ ...requirement, network: "stellar:pubnet" }]
      },
      "CHALLENGE_UNSUPPORTED"
    );
  });

  it("rejects a mutated resource URL", async () => {
    await expectChallengeCode(
      { ...deployedCompatibleChallenge, resource: { url: "https://attacker.example/weather" } },
      "CHALLENGE_MISMATCH"
    );
  });

  it("rejects unsupported schemes and versions", async () => {
    await expectChallengeCode(
      {
        ...deployedCompatibleChallenge,
        accepts: [{ ...requirement, scheme: "upto" }]
      },
      "CHALLENGE_UNSUPPORTED"
    );
    await expectChallengeCode(
      { ...deployedCompatibleChallenge, x402Version: 1 },
      "CHALLENGE_MALFORMED"
    );
  });

  it("rejects missing and malformed canonical headers", async () => {
    await expect(
      requestPaymentChallenge(request(), expected, {
        fetchImpl: vi.fn(async () => new Response(null, { status: 402 }))
      })
    ).rejects.toMatchObject({ code: "CHALLENGE_MISSING" });
    await expect(
      requestPaymentChallenge(request(), expected, {
        fetchImpl: vi.fn(
          async () =>
            new Response(null, { headers: { "PAYMENT-REQUIRED": "not-base64" }, status: 402 })
        )
      })
    ).rejects.toMatchObject({ code: "CHALLENGE_MALFORMED" });
  });

  it("detects changed and expired terms before authorization", async () => {
    const first = await requestPaymentChallenge(request(), expected, {
      fetchImpl: challengeFetch(deployedCompatibleChallenge),
      now: () => 1_000
    });
    const changed = {
      ...deployedCompatibleChallenge,
      accepts: [{ ...requirement, maxTimeoutSeconds: 90 }]
    };

    await expect(
      requestPaymentChallenge(request(), expected, {
        fetchImpl: challengeFetch(changed),
        now: () => 2_000,
        previousFingerprint: first.fingerprint
      })
    ).rejects.toMatchObject({ code: "CHALLENGE_CHANGED" });
    expect(() => assertChallengeFresh(first, first.expiresAt)).toThrowError(
      expect.objectContaining({ code: "CHALLENGE_EXPIRED" })
    );
  });

  it("derives the expected asset contract and atomic amount from supported metadata", () => {
    const resource = {
      amount: "0.0500000",
      assetCode: "USDC",
      assetIssuer: requirement.extra.assetIssuer,
      network: requirement.network,
      payTo: requirement.payTo,
      url: resourceUrl
    } as Resource;
    const supported = {
      extensions: [],
      kinds: [
        {
          extra: {
            assets: [
              {
                code: "USDC",
                contractId: requirement.asset,
                decimals: 7,
                issuer: requirement.extra.assetIssuer
              }
            ]
          },
          network: requirement.network,
          scheme: "exact",
          x402Version: 2
        }
      ],
      signers: {}
    } satisfies SupportedPaymentSchemes;

    expect(expectedTermsForResource(resource, supported, "stellar:testnet")).toEqual(expected);
    expect(() => expectedTermsForResource(resource, supported, "stellar:pubnet")).toThrowError(
      expect.objectContaining({ code: "CHALLENGE_MISMATCH" })
    );
  });

  it("never sends an existing payment signature while requesting terms", async () => {
    await expect(
      requestPaymentChallenge(
        { ...request(), headers: [["PAYMENT-SIGNATURE", "signed"]] },
        expected,
        { fetchImpl: challengeFetch(deployedCompatibleChallenge) }
      )
    ).rejects.toMatchObject({ code: "CHALLENGE_REQUEST_FAILED" });
  });

  it("does not request a URL that differs from the selected catalog resource", async () => {
    const fetchImpl = challengeFetch(deployedCompatibleChallenge);
    await expect(
      requestPaymentChallenge({ ...request(), url: "https://attacker.example/weather" }, expected, {
        fetchImpl
      })
    ).rejects.toMatchObject({ code: "CHALLENGE_MISMATCH" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("challenge detail exposure", () => {
  const secretLadenChallenge = {
    accepts: [
      {
        ...requirement,
        extra: {
          assetCode: "USDC",
          assetIssuer: requirement.extra.assetIssuer,
          sessionToken: "bearer leak-material",
          "x-payment-signature": "signed-auth-entry-xdr"
        }
      }
    ],
    extensions: {
      "x-debug-api-key": "sk-abcdef12345678",
      paymentSignature: "opaque-signed-payload"
    },
    resource: deployedCompatibleChallenge.resource,
    x402Version: 2 as const
  };

  async function validatedWithSecretMaterial() {
    return requestPaymentChallenge(request(), expected, {
      fetchImpl: challengeFetch(secretLadenChallenge),
      now: () => 1_000
    });
  }

  it("exposes exactly the reviewed challenge fields for display and support", async () => {
    const validated = await validatedWithSecretMaterial();
    const fields = challengeDetailFields(validated);

    expect(fields.map((field) => field.id)).toEqual([
      "network",
      "amount",
      "asset",
      "payTo",
      "resourceUrl",
      "authorizationWindow",
      "expiresAt",
      "challengeId"
    ]);

    const values = Object.fromEntries(fields.map((field) => [field.id, field.value]));
    expect(values.network).toBe("stellar:testnet");
    expect(values.amount).toBe("500000");
    expect(values.asset).toBe(requirement.asset);
    expect(values.payTo).toBe(requirement.payTo);
    expect(values.resourceUrl).toBe(resourceUrl);
    expect(values.authorizationWindow).toBe("60");
    expect(values.expiresAt).toBe("1970-01-01T00:01:01.000Z");
    expect(values.challengeId).toBe(validated.fingerprint);
  });

  it("keeps signed, token, and header material out of the support summary", async () => {
    const validated = await validatedWithSecretMaterial();
    const summary = challengeSupportSummary(validated);

    expect(summary).toContain("Network: stellar:testnet");
    expect(summary).toContain("Atomic amount: 500000");
    expect(summary).toContain(`Asset contract: ${requirement.asset}`);
    expect(summary).toContain(`Pay-to address: ${requirement.payTo}`);
    expect(summary).toContain(`Challenge identifier: ${validated.fingerprint}`);
    expect(summary).not.toContain("sessionToken");
    expect(summary).not.toContain("bearer");
    expect(summary).not.toContain("sk-");
    expect(summary).not.toContain("payment-signature");
    expect(summary).not.toContain("paymentSignature");
    expect(summary).not.toContain("signed-auth-entry");
    expect(summary).not.toContain("opaque-signed-payload");
  });

  it("redacts signed and secret fragments from free-form text", () => {
    const redacted = redactSecretMaterial(
      [
        "PAYMENT-SIGNATURE: opaque-signed-value",
        '{"token":"bearer leak-material","api_key":"sk-abcdef12345678"}',
        "x-internal-secret: hidden"
      ].join("\n")
    );

    expect(redacted).not.toContain("opaque-signed-value");
    expect(redacted).not.toContain("bearer leak-material");
    expect(redacted).not.toContain("sk-abcdef12345678");
    expect(redacted).toContain(redactedChallengeValue);
  });

  it("fails closed when copy text resembles signed or secret material", () => {
    expect(() => assertNoSecretMaterial("payment-signature: opaque")).toThrowError(
      expect.objectContaining({ code: "CHALLENGE_MALFORMED" })
    );
    expect(() => assertNoSecretMaterial("api_key=sk-abcdef12345678")).toThrowError(
      expect.objectContaining({ code: "CHALLENGE_MALFORMED" })
    );
    expect(() => assertNoSecretMaterial("token: abc")).toThrowError(
      expect.objectContaining({ code: "CHALLENGE_MALFORMED" })
    );
    expect(() => assertNoSecretMaterial("Network: stellar:testnet")).not.toThrow();
    expect(() =>
      assertNoSecretMaterial(`Pay-to address: ${requirement.payTo}`)
    ).not.toThrow();
  });
});

describe("challengeSecondsRemaining", () => {
  it("returns the whole seconds until expiry, rounded up", () => {
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 59_001)).toBe(1);
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 59_000)).toBe(1);
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 58_001)).toBe(2);
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 0)).toBe(60);
  });

  it("clamps to zero when the challenge has already expired", () => {
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 60_000)).toBe(0);
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 60_001)).toBe(0);
    expect(challengeSecondsRemaining({ expiresAt: 60_000 }, 999_999)).toBe(0);
  });

  it("returns zero exactly at the expiry boundary (clock drift edge)", () => {
    const expiresAt = 100_000;
    // One millisecond before: still alive
    expect(challengeSecondsRemaining({ expiresAt }, expiresAt - 1)).toBe(1);
    // Exactly at expiry: zero
    expect(challengeSecondsRemaining({ expiresAt }, expiresAt)).toBe(0);
  });

  it("correctly handles a 1-second window remaining after clock drift", () => {
    // Challenge was issued with a 60s window.  Network round-trip consumed 59.5s.
    const issuedAt = 1_000;
    const maxTimeoutSeconds = 60;
    const expiresAt = issuedAt + maxTimeoutSeconds * 1_000; // 61_000
    const clockDriftNow = 60_001; // 999ms before expiry
    expect(challengeSecondsRemaining({ expiresAt }, clockDriftNow)).toBe(1);
    expect(isChallengeExpired({ expiresAt }, clockDriftNow)).toBe(false);
  });
});

function request() {
  return {
    headers: [["Accept", "application/json"]] as const,
    method: "GET" as const,
    url: resourceUrl
  };
}

function challengeFetch(challenge: unknown) {
  return vi.fn(
    async () =>
      new Response(null, {
        headers: {
          "PAYMENT-REQUIRED": encodePaymentRequiredHeader(challenge as PaymentRequired)
        },
        status: 402
      })
  );
}

async function expectChallengeCode(challenge: unknown, code: ChallengeError["code"]) {
  await expect(
    requestPaymentChallenge(request(), expected, { fetchImpl: challengeFetch(challenge) })
  ).rejects.toMatchObject({ code });
}
