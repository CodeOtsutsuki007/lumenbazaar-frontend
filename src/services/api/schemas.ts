import { z } from "zod";

import { networkIdSchema } from "@/config/networks";
import {
  isValidAbsoluteUrl,
  isValidAssetCode,
  isValidAtomicAmount,
  isValidNetworkId,
  isValidSorobanContractId,
  isValidStellarAccountAddress,
  isValidTimeoutSeconds
} from "@/services/x402/validation";

export const errorCodeSchema = z.enum([
  "PAYMENT_REQUIRED",
  "UNSUPPORTED_NETWORK",
  "UNSUPPORTED_ASSET",
  "INVALID_PAYMENT_PAYLOAD",
  "INVALID_SIGNATURE",
  "AUTH_EXPIRED",
  "REPLAY_DETECTED",
  "AMOUNT_MISMATCH",
  "ASSET_MISMATCH",
  "RECIPIENT_MISMATCH",
  "SETTLEMENT_FAILED",
  "TRUSTLINE_REQUIRED",
  "INSUFFICIENT_BALANCE",
  "RESOURCE_NOT_FOUND",
  "SELLER_NOT_FOUND",
  "SELLER_DOMAIN_UNVERIFIED",
  "CATALOG_VALIDATION_FAILED",
  "ROUTE_TEMPLATE_INVALID",
  "VALIDATION_FAILED",
  "RATE_LIMITED",
  "INTERNAL_ERROR"
]);

export const clientErrorCodeSchema = z.enum([
  "BACKEND_UNAVAILABLE",
  "DEMO_MODE",
  "INVALID_API_RESPONSE",
  "UNSUPPORTED_BACKEND_VERSION",
  "UNSUPPORTED_CAPABILITY"
]);

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    jsonObjectSchema
  ])
);

export const jsonObjectSchema: z.ZodType<JsonObject> = z.record(z.string(), jsonValueSchema);

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | {
      [key: string]: JsonValue;
    };

export type JsonObject = {
  [key: string]: JsonValue;
};

export const apiFailureSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    details: z.record(z.string(), z.unknown()).optional(),
    message: z.string()
  }),
  ok: z.literal(false),
  requestId: z.string().optional()
});

export type ApiFailure = z.infer<typeof apiFailureSchema>;
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const healthSchema = z.object({
  app: z.string(),
  ok: z.boolean(),
  service: z.string()
});

export type Health = z.infer<typeof healthSchema>;

export const versionSchema = z.object({
  commit: z.string().min(7).optional(),
  environment: z.string(),
  service: z.string(),
  version: z.string()
});

export type Version = z.infer<typeof versionSchema>;

export const capabilitySchema = z.object({
  enabled: z.boolean(),
  name: z.string(),
  version: z.string().optional()
});

export type Capability = z.infer<typeof capabilitySchema>;

export const capabilityDocumentSchema = z.object({
  catalog: z.array(capabilitySchema).default([]),
  checkedAt: z.string().optional(),
  mcp: z.array(capabilitySchema).default([]),
  operator: z.array(capabilitySchema).default([]),
  payment: z.array(capabilitySchema).default([]),
  sourceFreshness: z.string().optional(),
  version: versionSchema.optional()
});

export type CapabilityDocument = z.infer<typeof capabilityDocumentSchema>;

export const readinessCheckSchema = z.object({
  detail: z.string().optional(),
  status: z.enum(["ready", "unavailable", "not_required"])
});

export const readinessSchema = z.object({
  capabilities: z.object({
    exact: z.boolean(),
    upto: z.boolean()
  }),
  checks: z.object({
    assets: readinessCheckSchema,
    database: readinessCheckSchema,
    horizon: readinessCheckSchema,
    migrations: readinessCheckSchema,
    redis: readinessCheckSchema,
    signer: readinessCheckSchema,
    stellarRpc: readinessCheckSchema
  }),
  environment: z.string(),
  ok: z.boolean()
});

export type Readiness = z.infer<typeof readinessSchema>;

/**
 * Zod schema for SEP-41 asset metadata validation.
 * Used to validate asset metadata loaded from network configuration.
 */
export const assetMetadataSchema = z.object({
  contractId: z
    .string()
    .refine(
      isValidSorobanContractId,
      "Contract ID must be a valid Soroban contract address (C followed by 55 base32 characters)"
    ),
  decimals: z
    .number()
    .int()
    .min(0, "Decimals must be at least 0")
    .max(7, "Decimals must not exceed 7"),
  issuer: z
    .string()
    .refine(
      isValidStellarAccountAddress,
      "Issuer must be a valid Stellar account address"
    )
    .optional(),
  symbol: z
    .string()
    .refine(isValidAssetCode, "Symbol must be 1-12 alphanumeric characters")
});

export type AssetMetadata = z.infer<typeof assetMetadataSchema>;

const supportedAssetSchema = z.object({
  code: z
    .string()
    .refine(isValidAssetCode, "Asset code must be 1-12 alphanumeric characters"),
  contractId: z
    .string()
    .refine(
      isValidSorobanContractId,
      "Contract ID must be a valid Soroban contract address (C followed by 55 base32 characters)"
    )
    .optional(),
  decimals: z.number().int().min(0).max(7),
  issuer: z
    .string()
    .refine(
      isValidStellarAccountAddress,
      "Issuer must be a valid Stellar account address"
    )
});

export const networksSchema = z.object({
  networks: z.array(
    z.object({
      assets: z.array(supportedAssetSchema),
      displayName: z.string(),
      horizonUrl: z.string().url(),
      id: networkIdSchema,
      passphrase: z.string(),
      rpcUrl: z.string().url()
    })
  )
});

export type NetworksResponse = z.infer<typeof networksSchema>;

export const supportedKindSchema = z.object({
  extra: z
    .object({
      areFeesSponsored: z.boolean().optional(),
      assets: z.array(supportedAssetSchema).optional(),
      contractId: z.string().optional(),
      sessionEndpoint: z.string().optional()
    })
    .catchall(z.unknown())
    .optional(),
  network: networkIdSchema,
  scheme: z.enum(["exact", "upto"]),
  x402Version: z.literal(2)
});

export const supportedSchema = z.object({
  extensions: z.array(z.string()),
  kinds: z.array(supportedKindSchema),
  signers: z.record(z.string(), z.array(z.string()))
});

export type SupportedPaymentSchemes = z.infer<typeof supportedSchema>;

export const sellerSchema = z.object({
  createdAt: z.string(),
  displayName: z.string(),
  domain: z.string(),
  domainVerifiedAt: z.string().nullable(),
  id: z.string(),
  updatedAt: z.string(),
  walletAddress: z.string()
});

export type Seller = z.infer<typeof sellerSchema>;

export const sellerSessionSchema = z.object({
  expiresAt: z.string(),
  issuedAt: z.string(),
  seller: sellerSchema,
  sessionId: z.string()
});

export type SellerSessionRecord = z.infer<typeof sellerSessionSchema>;

export const createSellerInputSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  domain: z.string().trim().min(1),
  walletAddress: z.string().trim().min(1)
});

export type CreateSellerInput = z.infer<typeof createSellerInputSchema>;

export const verifyDomainResultSchema = z.object({
  challenge: z.string(),
  challengeToken: z.string(),
  domain: z.string(),
  domainVerifiedAt: z.string().nullable(),
  method: z.enum(["well-known", "dns"]),
  sellerId: z.string(),
  verified: z.boolean()
});

export type VerifyDomainResult = z.infer<typeof verifyDomainResultSchema>;

export const resourceTypeSchema = z.enum(["http", "mcp"]);
export const resourceStatusSchema = z.enum(["draft", "active", "inactive"]);
export type ResourceType = z.infer<typeof resourceTypeSchema>;
export type ResourceStatus = z.infer<typeof resourceStatusSchema>;

export const resourceAvailabilitySchema = z.object({
  catalogUpdatedAt: z.string().optional(),
  lastProbeAt: z.string().optional(),
  lastSuccessfulProbeAt: z.string().nullable().optional(),
  message: z.string().optional(),
  source: z.string().optional(),
  status: z.enum(["healthy", "degraded", "unavailable", "unknown"])
});

export type ResourceAvailability = z.infer<typeof resourceAvailabilitySchema>;

export const probeOutcomeSchema = z.object({
  latencyMs: z.number().int().nonnegative().optional(),
  message: z.string().optional(),
  probeAt: z.string(),
  status: z.enum(["healthy", "degraded", "unavailable"])
});

export type ProbeOutcome = z.infer<typeof probeOutcomeSchema>;

export const availabilityIntervalSchema = z.object({
  endAt: z.string(),
  sampleCount: z.number().int().nonnegative().optional(),
  startAt: z.string(),
  status: z.enum(["healthy", "degraded", "unavailable", "unknown"])
});

export type AvailabilityInterval = z.infer<typeof availabilityIntervalSchema>;

export const resourceAvailabilityHistorySchema = z.object({
  intervals: z.array(availabilityIntervalSchema),
  probes: z.array(probeOutcomeSchema),
  samplingIntervalSeconds: z.number().int().positive(),
  timeRange: z.object({
    endAt: z.string(),
    startAt: z.string()
  })
});

export type ResourceAvailabilityHistory = z.infer<typeof resourceAvailabilityHistorySchema>;

export const resourceSchema = z.object({
  amount: z.string(),
  assetCode: z.string(),
  assetIssuer: z.string(),
  availability: resourceAvailabilitySchema.optional(),
  createdAt: z.string(),
  description: z.string(),
  extensions: jsonObjectSchema,
  id: z.string(),
  inputSchema: jsonObjectSchema,
  name: z.string(),
  network: networkIdSchema,
  outputSchema: jsonObjectSchema,
  payTo: z.string(),
  routeTemplate: z.string(),
  sellerId: z.string(),
  status: resourceStatusSchema,
  type: resourceTypeSchema,
  updatedAt: z.string(),
  url: z.string().url()
});

export type Resource = z.infer<typeof resourceSchema>;

export const resourcePaymentSummarySchema = z.object({
  amount: z.string(),
  assetCode: z.string(),
  assetIssuer: z.string(),
  extensions: jsonObjectSchema,
  network: networkIdSchema,
  payTo: z.string(),
  resourceId: z.string()
});

export type ResourcePaymentSummary = z.infer<typeof resourcePaymentSummarySchema>;

export const listResourcesQuerySchema = z.object({
  asset: z.string().optional(),
  cursor: z.string().optional(),
  extension: z.string().optional(),
  limit: z.number().int().positive().max(100).optional(),
  maxPrice: z.string().optional(),
  minPrice: z.string().optional(),
  network: networkIdSchema.optional(),
  sellerId: z.string().optional(),
  status: resourceStatusSchema.optional(),
  type: resourceTypeSchema.optional()
});

export type ListResourcesQuery = z.infer<typeof listResourcesQuerySchema>;

export const resourcesPageSchema = z.object({
  nextCursor: z.string().nullable(),
  resources: z.array(resourceSchema)
});

export type ResourcesPage = z.infer<typeof resourcesPageSchema>;

export const searchResourcesQuerySchema = listResourcesQuerySchema.omit({ status: true }).extend({
  q: z.string().optional(),
  sellerVerified: z.boolean().optional()
});

export type SearchResourcesQuery = z.infer<typeof searchResourcesQuerySchema>;

export const rankedResourceSchema = resourceSchema.extend({
  ranking: z.object({
    matchedTerms: z.array(z.string()),
    score: z.number()
  })
});

export const searchResultSchema = z.object({
  nextCursor: z.string().nullable(),
  partialResults: z.boolean(),
  ranking: z.object({
    strategy: z.string()
  }),
  resources: z.array(rankedResourceSchema)
});

export type SearchResult = z.infer<typeof searchResultSchema>;

export const exactPaymentRequirementsSchema = z
  .object({
    amount: z
      .string()
      .regex(/^[1-9]\d*$/)
      .refine(
        (value) => isValidAtomicAmount(value),
        "Amount must be a positive integer without leading zeros"
      ),
    asset: z
      .string()
      .min(1, "Asset (contract ID) cannot be empty")
      .refine(
        (value) => isValidSorobanContractId(value),
        "Asset must be a valid Soroban contract ID (C followed by 55 base32 characters)"
      ),
    extra: z
      .record(z.string(), z.unknown())
      .nullish()
      .transform((value) => value ?? {}),
    maxTimeoutSeconds: z
      .number()
      .int()
      .positive()
      .refine(
        (value) => isValidTimeoutSeconds(value),
        "Timeout must be a positive integer (1 to 604,800 seconds)"
      ),
    network: networkIdSchema.refine(
      (value) => isValidNetworkId(value),
      "Network must be 'stellar:testnet' or 'stellar:pubnet'"
    ),
    payTo: z
      .string()
      .min(1, "Recipient (payTo) cannot be empty")
      .refine(
        (value) => isValidStellarAccountAddress(value),
        "Recipient must be a valid Stellar account address (G* or M* starting, 56 characters)"
      ),
    scheme: z.literal("exact")
  })
  .strict();

export type ExactPaymentRequirements = z.infer<typeof exactPaymentRequirementsSchema>;

export const paymentResourceSchema = z.object({
  description: z.string().optional(),
  iconUrl: z
    .string()
    .url()
    .refine(isValidAbsoluteUrl, "Icon URL must be a valid absolute HTTP(S) URL")
    .optional(),
  mimeType: z.string().optional(),
  serviceName: z.string().optional(),
  tags: z.array(z.string()).optional(),
  url: z
    .string()
    .url()
    .refine(isValidAbsoluteUrl, "Resource URL must be a valid absolute HTTP(S) URL")
});

export const paymentRequiredV2Schema = z.object({
  accepts: z.array(exactPaymentRequirementsSchema).min(1),
  error: z.string().optional(),
  extensions: z.record(z.string(), z.unknown()).nullish(),
  resource: paymentResourceSchema,
  x402Version: z.literal(2)
});

export type PaymentRequiredV2 = z.infer<typeof paymentRequiredV2Schema>;

export const paymentPayloadV2Schema = z.object({
  accepted: exactPaymentRequirementsSchema,
  extensions: z.record(z.string(), z.unknown()).optional(),
  payload: z.object({
    transaction: z.string().min(1)
  }),
  resource: paymentResourceSchema.optional(),
  x402Version: z.literal(2)
});

export const paymentPayloadSchema = z.object({
  paymentPayload: paymentPayloadV2Schema,
  paymentRequirements: exactPaymentRequirementsSchema,
  x402Version: z.literal(2)
});

export type PaymentPayload = z.infer<typeof paymentPayloadSchema>;

export const paymentVerificationSchema = z.object({
  extensionResponses: z.record(z.string(), z.unknown()).optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
  extra: z
    .object({
      lumenbazaar: z.object({
        adapter: z.literal("@x402/stellar"),
        correlationId: z.string(),
        network: networkIdSchema,
        paymentAttemptId: z.string(),
        paymentHash: z.string(),
        status: z.literal("verified")
      })
    })
    .optional(),
  invalidMessage: z.string().optional(),
  invalidReason: z.string().optional(),
  isValid: z.boolean(),
  payer: z.string().optional()
});

export type PaymentVerification = z.infer<typeof paymentVerificationSchema>;

export const settlementRequestSchema = paymentPayloadSchema;

export type SettlementRequest = z.infer<typeof settlementRequestSchema>;

/**
 * Stellar transaction hash schema validation.
 * Stellar transaction hashes are always 64 hexadecimal characters (SHA-256).
 * This pattern rejects synthetic identifiers like "upto-*" or other non-hex values.
 */
const stellarTransactionHashSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/i, {
    message: "Transaction hash must be a 64-character hexadecimal string (Stellar transaction format)"
  });

export const settlementSchema = z.object({
  amount: z
    .string()
    .regex(/^[1-9]\d*$/)
    .optional(),
  errorMessage: z.string().optional(),
  errorReason: z.string().optional(),
  extensionResponses: z.record(z.string(), z.unknown()).optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
  extra: z
    .object({
      lumenbazaar: z.object({
        correlationId: z.string(),
        ledger: z.number().int().nonnegative(),
        paymentAttemptId: z.string(),
        receiptId: z.string(),
        settlementId: z.string(),
        status: z.literal("confirmed"),
        transactionHash: stellarTransactionHashSchema
      })
    })
    .optional(),
  network: networkIdSchema,
  payer: z.string().optional(),
  success: z.boolean(),
  transaction: z.string()
});

export type Settlement = z.infer<typeof settlementSchema>;

export const receiptSchema = z.object({
  amount: z.string(),
  assetCode: z.string(),
  assetIssuer: z.string(),
  correlationId: z.string(),
  createdAt: z.string(),
  evidenceHash: z.string(),
  failureCode: z.string().nullable(),
  failureReason: z.string().nullable(),
  id: z.string(),
  ledger: z.number().nullable(),
  network: networkIdSchema,
  paymentAttemptId: z.string(),
  resourceId: z.string().nullable(),
  sellerId: z.string().nullable(),
  settledAt: z.string().nullable(),
  status: z.enum(["pending", "finalized", "failed"]),
  transactionHash: stellarTransactionHashSchema.nullable(),
  updatedAt: z.string()
});

export type Receipt = z.infer<typeof receiptSchema>;

export const paymentFlowStateSchema = z.enum([
  "simulation",
  "wallet-draft",
  "submitted",
  "confirmed",
  "unknown"
]);

export type PaymentFlowState = z.infer<typeof paymentFlowStateSchema>;

export const paymentFlowStateLabels: Record<PaymentFlowState, string> = {
  confirmed: "Confirmed",
  simulation: "Simulation",
  submitted: "Submitted",
  unknown: "Unknown",
  "wallet-draft": "Wallet draft"
};

export const conformanceRunSchema = z.object({
  completedAt: z.string(),
  createdAt: z.string(),
  exactResults: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  id: z.string(),
  network: networkIdSchema,
  passedCount: z.number().int().nonnegative(),
  reservedCount: z.number().int().nonnegative(),
  results: z.array(
    z.object({
      description: z.string().optional(),
      details: jsonObjectSchema.optional(),
      durationMs: z.number().int().nonnegative(),
      endpoint: z.string(),
      error: z.string().optional(),
      id: z.string(),
      method: z.enum(["GET", "POST"]),
      name: z.string(),
      network: networkIdSchema,
      passed: z.boolean(),
      reserved: z.boolean().optional(),
      scheme: z.enum(["exact", "upto"]),
      status: z.enum(["passed", "failed", "reserved"])
    })
  ),
  startedAt: z.string(),
  status: z.enum(["passed", "failed"]),
  suite: z.literal("stellar-x402")
});

export const conformanceRunsSchema = z.array(conformanceRunSchema);

export type ConformanceRun = z.infer<typeof conformanceRunSchema>;

export const createResourceInputSchema = z.object({
  sellerId: z.string().min(1),
  name: z.string().min(1).max(120),
  description: z.string().min(1).max(1000),
  type: resourceTypeSchema,
  url: z.string().url(),
  routeTemplate: z.string().min(1),
  network: networkIdSchema,
  assetCode: z.string().min(1),
  assetIssuer: z.string().min(1),
  amount: z.string().min(1),
  payTo: z.string().min(1),
  inputSchema: jsonObjectSchema,
  outputSchema: jsonObjectSchema,
  extensions: jsonObjectSchema.optional()
});

export type CreateResourceInput = z.infer<typeof createResourceInputSchema>;

const resourceValidationIssueSchema = z
  .object({
    code: z.string().optional(),
    field: z.string().optional(),
    message: z.string(),
    path: z.array(z.string()).optional()
  })
  .transform((issue) => ({
    field: issue.field ?? issue.path?.join(".") ?? issue.code ?? "general",
    message: issue.message,
    ...(issue.code === undefined ? {} : { code: issue.code })
  }));

export const resourceValidationResultSchema = z
  .object({
    errors: z.array(resourceValidationIssueSchema).optional(),
    ok: z.boolean().optional(),
    valid: z.boolean().optional(),
    warnings: z.array(resourceValidationIssueSchema).optional()
  })
  .transform((result) => ({
    valid: result.valid ?? result.ok ?? false,
    errors: result.errors ?? [],
    warnings: result.warnings ?? []
  }));

export type ResourceValidationResult = z.infer<typeof resourceValidationResultSchema>;

const webhookRecordIdSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
const webhookLabelSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine(
    (value) =>
      !/https?:\/\//i.test(value) &&
      !/\b(bearer|secret|signature|token|webhook[-_ ]?key)\b/i.test(value) &&
      !/\b(?:whsec|sk|rk|pk|sig|key|token)[_-][A-Za-z0-9_-]{8,}\b/i.test(value) &&
      !/(?:[A-F0-9]{32,}|[A-Za-z0-9+/_-]{40,}={0,2})/i.test(value)
  );

export const sellerWebhookEndpointSchema = z.object({
  id: webhookRecordIdSchema,
  label: webhookLabelSchema,
  verificationStatus: z.enum(["verified", "unverified", "pending", "failed", "unknown"])
});

const webhookResponseClassSchema = z
  .union([
    z.number().int().min(100).max(599),
    z.enum(["1xx", "2xx", "3xx", "4xx", "5xx", "unknown"])
  ])
  .transform((value) =>
    typeof value === "number"
      ? (`${Math.floor(value / 100)}xx` as "1xx" | "2xx" | "3xx" | "4xx" | "5xx")
      : value
  );

export const sellerWebhookDeliverySchema = z.object({
  createdAt: z.string().datetime({ offset: true }),
  endpointId: webhookRecordIdSchema,
  eventType: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
  id: webhookRecordIdSchema,
  responseClass: webhookResponseClassSchema.nullable(),
  retryCount: z.number().int().min(0).max(1000),
  status: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[A-Za-z_-]+$/)
});

/**
 * Allowlisted webhook response shape. Zod strips additional keys by default,
 * so signatures, endpoint URLs, secrets, and response bodies never reach UI code.
 */
export const sellerWebhookHealthSchema = z.object({
  deliveries: z.array(sellerWebhookDeliverySchema).max(500),
  endpoints: z.array(sellerWebhookEndpointSchema).max(100),
  sellerId: z.string().min(1).max(128)
});

export type SellerWebhookEndpoint = z.infer<typeof sellerWebhookEndpointSchema>;
export type SellerWebhookDelivery = z.infer<typeof sellerWebhookDeliverySchema>;
export type SellerWebhookHealth = z.infer<typeof sellerWebhookHealthSchema>;

export const endpointTlsStatusSchema = z.enum([
  "valid",
  "expired",
  "hostname_mismatch",
  "untrusted",
  "unknown"
]);

export type EndpointTlsStatus = z.infer<typeof endpointTlsStatusSchema>;

export const endpointTlsCertificateSchema = z.object({
  checkedAt: z.string(),
  hostnameMatch: z.boolean(),
  issuerSummary: z.string(),
  status: endpointTlsStatusSchema,
  validTo: z.string().nullable()
});

export type EndpointTlsCertificate = z.infer<typeof endpointTlsCertificateSchema>;
