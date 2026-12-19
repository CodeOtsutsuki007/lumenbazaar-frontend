# Seller webhook endpoint health

The seller dashboard requests webhook health from the active authenticated seller only:

`GET /v1/sellers/{sellerId}/webhooks`

The response contract consumed by this frontend is an object containing `sellerId`, `endpoints`, and `deliveries`. Endpoint records expose only `id`, a safe human-readable `label`, and `verificationStatus`. Delivery records expose only `id`, `endpointId`, `eventType`, `status`, `createdAt`, `responseClass`, and `retryCount`.

The frontend validates the response against an allowlist. Unknown properties (including endpoint URLs, signing secrets, signatures, and response bodies) are stripped before the view receives it. A seller ID mismatch or invalid response fails closed to an unavailable state. The requested seller ID comes from the authenticated seller session; delivery rows are additionally restricted to endpoints in that seller-scoped response. Error response bodies are never read or displayed. No copy controls or fixture data are used.

This repository's checked-in `backend/openapi.json` does not currently define the webhook endpoint. Until the backend implements the seller-scoped route and response contract above, the dashboard intentionally displays “Webhook endpoint data is currently unavailable” rather than synthetic delivery records. Demo mode also makes no webhook request and displays no fabricated health data.

## Validation

- Unit tests cover seller mismatch, malformed/unavailable responses, demo mode, response allowlisting/redaction, and delivery filtering.
- Component tests cover distinct delivered/failed/pending states and event/outcome filters.
- Playwright checks unavailable-state behavior and horizontal overflow at the desktop and mobile configured viewports.
