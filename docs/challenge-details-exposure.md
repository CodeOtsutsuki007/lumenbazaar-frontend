# Challenge details exposure and redaction

Issue #122 exposes exactly the x402 challenge fields needed for review and
support while preventing accidental disclosure of signed authorization data.

## What is exposed

The challenge panel renders an allow-list of reviewed fields derived from the
validated challenge only:

| Field id | Label | Source |
| --- | --- | --- |
| `network` | Network | `requirement.network` |
| `amount` | Atomic amount | `requirement.amount` (atomic units) |
| `asset` | Asset contract | `requirement.asset` (Soroban contract ID) |
| `payTo` | Pay-to address | `requirement.payTo` (Stellar account) |
| `resourceUrl` | Resource | `challenge.resource.url` |
| `authorizationWindow` | Authorization window (seconds) | `requirement.maxTimeoutSeconds` |
| `expiresAt` | Expiry (UTC) | ISO 8601 form of `expiresAt` |
| `challengeId` | Challenge identifier | validated terms fingerprint |

The catalog payment summary exposes the parallel discovery fields (network,
amount, asset issuer, asset contract when advertised, pay-to address, resource
id). The paid endpoint challenge remains authoritative; catalog values are
display-only context.

`challengeSupportSummary(challenge)` builds a plain-text support ticket block
from the same allow-list: `Label: value` lines only.

## What is never exposed

- Raw `PAYMENT-REQUIRED` header payloads, decoded challenge objects, or
  serialized requirement JSON.
- Challenge `extensions` and requirement `extra` maps, including opaque keys
  such as debug tokens or seller-private metadata.
- Preserved request headers (`PreservedPaidRequest.headers`) and the request body.
- Signed authorization data: the `PAYMENT-SIGNATURE` header, signed auth
  entries, payment payload XDR, wallet signatures, and any key or seed material.

The catalog viewer previously rendered raw requirement JSON and the full
extensions map; both dumps were removed. The paid response body remains visible
after settlement, but it passes through `redactSecretMaterial` first, which
replaces secret-looking fragments with `[redacted]`.

## Copy semantics

Every copy action is per-field and confirmation-gated:

1. The first click arms the action ("Confirm copy Pay-to address").
2. The second click writes exactly one scalar value (for example the pay-to
   address), never a serialized object.
3. Each write is screened by `assertNoSecretMaterial` before it reaches the
   clipboard. Text resembling signatures, tokens, credentials, bearer
   material, private keys, or internal headers fails closed with
   `CHALLENGE_MALFORMED` and the copy is blocked.

"Copy support summary" follows the same two-step confirmation and copies only
the allow-listed lines from `challengeSupportSummary`.

## Failure handling

Exposure fails closed alongside the existing protocol validation: unsupported
networks, assets, schemes, or versions never produce a details panel because
`requestPaymentChallenge` rejects the challenge first. If a displayed value
somehow resembles secret material, field rendering and clipboard writes are
refused rather than partially disclosed.

## Layout

Field values always render with `break-all` inside `min-w-0` containers, so
56-character contract IDs, Stellar addresses, URLs, and ISO timestamps wrap
instead of stretching the grid. Copy buttons are full-width below their field on
mobile (`w-full sm:w-auto`), so no control is clipped at a 375px viewport.

## Validation

- `pnpm check`
- `pnpm vitest run src/services/x402/challenge.test.ts
  src/components/resources/detail-field.test.tsx
  src/components/resources/payment-challenge-panel.test.tsx
  src/components/resources/payment-requirement-viewer.test.tsx
  src/components/resources/contract-address-comparison.test.tsx`
- `pnpm playwright test tests/e2e/challenge-details-redaction.spec.ts`
  (desktop and mobile projects)

Unit tests assert that displayed values match the parsed challenge, that copy
actions require confirmation and write single field values, and that signed,
token, header, and extension material never reaches the DOM or clipboard. The
Playwright spec covers the same guarantees end-to-end on desktop and mobile
viewports, including clipboard content after a confirmed copy and the absence of
horizontal overflow.

All fixtures use synthetic demo data or public Stellar testnet identifiers;
no secrets, private keys, tokens, or credentials are involved.
