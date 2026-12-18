import { apiClient, type ApiClientError, type LumenBazaarApiClient } from "@/services/api/client";
import type { Receipt, Resource, ResourceAvailabilityHistory, ResourcePaymentSummary, Seller } from "@/services/api/schemas";
import { isDemoMode, type RuntimeEnvironment } from "@/config/runtime";

import { demoReceipts, findDemoResource, findDemoSeller } from "@/fixtures/lumenbazaar";
import { currentRuntimeMode } from "@/services/runtime-mode";
import { loadSavedResourceSnapshot, saveSavedResourceSnapshot, type SavedResourceSnapshot } from "./bookmarks";
import { resourceHealth } from "./resource-health";

export type ResourceDetailSnapshot = {
  availabilityHistory?: ResourceAvailabilityHistory;
  receipts: Receipt[];
  requirement: ResourcePaymentSummary;
  resource: Resource;
  seller?: Seller;
  source: "api" | "demo";
  changeSummary?: {
    priceChanged: boolean;
    assetChanged: boolean;
    endpointChanged: boolean;
    schemaChanged: boolean;
    availabilityChanged: boolean;
    hasChanges: boolean;
    baseline: SavedResourceSnapshot;
};
};

export type ResourceDetailError =
  | { code: "NOT_FOUND"; message: string }
  | { code: "SERVICE_UNAVAILABLE"; message: string; requestId?: string }
  | { code: "INVALID_RESPONSE"; message: string; requestId?: string }
  | { code: "UNKNOWN_ERROR"; message: string; requestId?: string };

type ResourceDetailClient = Pick<LumenBazaarApiClient, "getResource" | "getResourceAvailabilityHistory">;

/**
 * Loads resource detail from the configured backend.
 *
 * In demo mode, loads from local fixtures.
 * In live modes (testnet, mainnet), loads from the API and does NOT fall back to fixtures.
 *
 * Propagates API errors as typed failures:
 * - 404 errors throw ResourceDetailError with code "NOT_FOUND"
 * - 503 errors throw ResourceDetailError with code "SERVICE_UNAVAILABLE"
 * - Invalid responses throw ResourceDetailError with code "INVALID_RESPONSE"
 * - Other errors throw ResourceDetailError with code "UNKNOWN_ERROR"
 *
 * Receipt and seller data are only populated from fixtures in demo mode.
 * In live modes, receipts are always empty and seller data is never populated.
 */
export async function loadResourceDetail(
  resourceId: string,
  client: ResourceDetailClient = apiClient,
  mode: RuntimeEnvironment = currentRuntimeMode()
): Promise<ResourceDetailSnapshot> {
  if (isDemoMode(mode)) {
    const resource = findDemoResource(resourceId);

    if (resource === undefined) {
      throw normalizeResourceDetailError(
        new Error("RESOURCE_NOT_FOUND"),
        undefined
      );
    }

    const currentSnap: SavedResourceSnapshot = {
      price: resource.amount,
      asset: `${resource.assetCode}:${resource.assetIssuer}`,
      endpoint: resource.url,
      schema: JSON.stringify({ inputSchema: resource.inputSchema, outputSchema: resource.outputSchema }),
      availability: resourceHealth(resource).availability.label,
      capturedAt: Date.now()
    };

    const existingBaseline = loadSavedResourceSnapshot(resourceId);
    let changeSummary;
    if (existingBaseline) {
      const priceChanged = existingBaseline.price !== currentSnap.price;
      const assetChanged = existingBaseline.asset !== currentSnap.asset;
      const endpointChanged = existingBaseline.endpoint !== currentSnap.endpoint;
      const schemaChanged = existingBaseline.schema !== currentSnap.schema;
      const availabilityChanged = existingBaseline.availability !== currentSnap.availability;
      const hasChanges = priceChanged || assetChanged || endpointChanged || schemaChanged || availabilityChanged;
      changeSummary = {
        priceChanged,
        assetChanged,
        endpointChanged,
        schemaChanged,
        availabilityChanged,
        hasChanges,
        baseline: existingBaseline
      };
    } else {
      saveSavedResourceSnapshot(resourceId, currentSnap);
    }

    return {
      availabilityHistory: buildDemoAvailabilityHistory(resourceId),
      receipts: demoReceipts.filter((receipt) => receipt.resourceId === resourceId),
      requirement: buildPaymentRequirement(resource),
      resource,
      seller: findDemoSeller(resource.sellerId),
      source: "demo",
      changeSummary
    };
  }

  try {
    const [resource, availabilityHistory] = await Promise.all([
      client.getResource(resourceId),
      client.getResourceAvailabilityHistory?.(resourceId).catch(() => undefined) ?? Promise.resolve(undefined)
    ]);

    const currentSnap: SavedResourceSnapshot = {
      price: resource.amount,
      asset: `${resource.assetCode}:${resource.assetIssuer}`,
      endpoint: resource.url,
      schema: JSON.stringify({ inputSchema: resource.inputSchema, outputSchema: resource.outputSchema }),
      availability: resourceHealth(resource).availability.label,
      capturedAt: Date.now()
    };

    const existingBaseline = loadSavedResourceSnapshot(resourceId);
    let changeSummary;
    if (existingBaseline) {
      const priceChanged = existingBaseline.price !== currentSnap.price;
      const assetChanged = existingBaseline.asset !== currentSnap.asset;
      const endpointChanged = existingBaseline.endpoint !== currentSnap.endpoint;
      const schemaChanged = existingBaseline.schema !== currentSnap.schema;
      const availabilityChanged = existingBaseline.availability !== currentSnap.availability;
      const hasChanges = priceChanged || assetChanged || endpointChanged || schemaChanged || availabilityChanged;
      changeSummary = {
        priceChanged,
        assetChanged,
        endpointChanged,
        schemaChanged,
        availabilityChanged,
        hasChanges,
        baseline: existingBaseline
      };
    } else {
      saveSavedResourceSnapshot(resourceId, currentSnap);
    }

    return {
      availabilityHistory,
      receipts: [],
      requirement: buildPaymentRequirement(resource),
      resource,
      source: "api",
      changeSummary
    };
  } catch (error) {
    throw normalizeResourceDetailError(error, isApiClientError(error) ? error.requestId : undefined);
  }
}

/**
 * Normalizes API errors to typed ResourceDetailError.
 * Distinguishes between 404 (not found), 503 (service unavailable), and other errors.
 */
function normalizeResourceDetailError(
  error: unknown,
  requestId?: string
): ResourceDetailError {
  // Check if it's an ApiClientError with specific codes
  if (isApiClientError(error)) {
    if (error.code === "RESOURCE_NOT_FOUND" || error.status === 404) {
      return {
        code: "NOT_FOUND",
        message: error.message
      };
    }

    if (error.code === "UNSUPPORTED_CAPABILITY" || error.status === 503) {
      return {
        code: "SERVICE_UNAVAILABLE",
        message: error.message,
        requestId: error.requestId
      };
    }

    if (error.code === "INVALID_API_RESPONSE") {
      return {
        code: "INVALID_RESPONSE",
        message: error.message,
        requestId: error.requestId
      };
    }

    // Other API errors (authorization, validation, server errors, etc.)
    return {
      code: "UNKNOWN_ERROR",
      message: error.message,
      requestId: error.requestId
    };
  }

  // Generic error or unknown type
  if (error instanceof Error) {
    return {
      code: "UNKNOWN_ERROR",
      message: error.message,
      requestId
    };
  }

  return {
    code: "UNKNOWN_ERROR",
    message: "An unknown error occurred while loading resource detail.",
    requestId
  };
}

function isApiClientError(error: unknown): error is ApiClientError {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    "status" in error &&
    "requestId" in error
  );
}

export function buildPaymentRequirement(resource: Resource): ResourcePaymentSummary {
  return {
    amount: resource.amount,
    assetCode: resource.assetCode,
    assetIssuer: resource.assetIssuer,
    extensions: resource.extensions,
    network: resource.network,
    payTo: resource.payTo,
    resourceId: resource.id
  };
}

function buildDemoAvailabilityHistory(resourceId: string): ResourceAvailabilityHistory {
  const now = Date.now();
  const hour = 3600 * 1000;
  const startAt = new Date(now - 24 * hour).toISOString();
  const endAt = new Date(now).toISOString();

  return {
    timeRange: {
      startAt,
      endAt
    },
    samplingIntervalSeconds: 300,
    intervals: [
      {
        startAt,
        endAt: new Date(now - 12 * hour).toISOString(),
        status: "healthy",
        sampleCount: 144
      },
      {
        startAt: new Date(now - 12 * hour).toISOString(),
        endAt: new Date(now - 10 * hour).toISOString(),
        status: "unknown",
        sampleCount: 24
      },
      {
        startAt: new Date(now - 10 * hour).toISOString(),
        endAt,
        status: "healthy",
        sampleCount: 120
      }
    ],
    probes: [
      {
        probeAt: new Date(now - 300 * 1000).toISOString(),
        status: "healthy",
        latencyMs: 142,
        message: "OK"
      },
      {
        probeAt: new Date(now - 3600 * 1000).toISOString(),
        status: "healthy",
        latencyMs: 128,
        message: "OK"
      }
    ]
  };
}
