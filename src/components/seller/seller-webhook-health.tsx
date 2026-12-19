"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { useSellerSession } from "@/components/seller/seller-session-provider";
import type { SellerWebhookDelivery } from "@/services/api/schemas";
import {
  loadSellerWebhookHealth,
  type SellerWebhookHealthResult
} from "@/services/seller-dashboard";

type LoadState = "loading" | "unavailable" | "available";
type DeliveryOutcome = "delivered" | "failed" | "pending" | "unknown";

export function sellerWebhookDeliveryOutcome(status: string): DeliveryOutcome {
  const normalized = status.toLowerCase();
  if (["delivered", "success", "succeeded", "sent"].includes(normalized)) return "delivered";
  if (["failed", "dead"].includes(normalized)) return "failed";
  if (["pending", "queued", "retrying", "in_progress"].includes(normalized)) return "pending";
  return "unknown";
}

export function SellerWebhookHealth() {
  const { session } = useSellerSession();
  const sellerId = session?.seller.id ?? null;
  return <SellerWebhookHealthPanel key={sellerId ?? "no-active-seller"} sellerId={sellerId} />;
}

function SellerWebhookHealthPanel({ sellerId }: { sellerId: string | null }) {
  const [result, setResult] = useState<SellerWebhookHealthResult | null>(null);
  const [loadState, setLoadState] = useState<LoadState>(sellerId ? "loading" : "unavailable");
  const [eventFilter, setEventFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState("all");

  useEffect(() => {
    let active = true;
    if (!sellerId)
      return () => {
        active = false;
      };

    void loadSellerWebhookHealth(sellerId).then((next) => {
      if (!active) return;
      setResult(next);
      setLoadState(next.status);
    });

    return () => {
      active = false;
    };
  }, [sellerId]);

  const data = result?.status === "available" ? result.data : null;
  const endpointLabels = useMemo(
    () => new Map(data?.endpoints.map((endpoint) => [endpoint.id, endpoint.label]) ?? []),
    [data]
  );
  const eventTypes = useMemo(
    () => [...new Set(data?.deliveries.map((delivery) => delivery.eventType) ?? [])].sort(),
    [data]
  );
  const filteredDeliveries = useMemo(() => {
    if (!data) return [];
    return data.deliveries.filter((delivery) => {
      const outcome = sellerWebhookDeliveryOutcome(delivery.status);
      return (
        (eventFilter === "all" || delivery.eventType === eventFilter) &&
        (outcomeFilter === "all" || outcome === outcomeFilter)
      );
    });
  }, [data, eventFilter, outcomeFilter]);

  return (
    <Card>
      <CardHeader className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-950">Webhook endpoint health</h2>
          <p className="text-sm text-slate-600">
            Safe endpoint verification and delivery outcomes for this seller.
          </p>
        </div>
        <Activity aria-hidden="true" className="h-5 w-5 shrink-0 text-teal-700" />
      </CardHeader>
      <CardBody className="space-y-5">
        {loadState === "loading" ? (
          <p aria-live="polite" className="text-sm text-slate-600">
            Loading webhook health…
          </p>
        ) : loadState === "unavailable" || !data ? (
          <p
            className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"
            role="status"
          >
            Webhook endpoint data is currently unavailable. No sample or cached records are shown.
          </p>
        ) : (
          <>
            <section aria-labelledby="webhook-endpoints-heading" className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900" id="webhook-endpoints-heading">
                Configured endpoints
              </h3>
              {data.endpoints.length === 0 ? (
                <p className="text-sm text-slate-600">No webhook endpoints are configured.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {data.endpoints.map((endpoint) => (
                    <li
                      className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 p-3"
                      key={endpoint.id}
                    >
                      <span className="min-w-0 break-words text-sm font-medium text-slate-900">
                        {endpoint.label}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck aria-hidden="true" className="h-4 w-4 text-slate-500" />
                        <Badge
                          tone={
                            endpoint.verificationStatus === "verified"
                              ? "success"
                              : endpoint.verificationStatus === "failed"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {endpoint.verificationStatus.replace("_", " ")}
                        </Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="webhook-deliveries-heading" className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3
                    className="text-sm font-semibold text-slate-900"
                    id="webhook-deliveries-heading"
                  >
                    Recent deliveries
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Response content and signing data are never displayed.
                  </p>
                </div>
                <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-medium text-slate-700">
                    Event type
                    <select
                      aria-label="Filter by event type"
                      className="min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
                      onChange={(event) => setEventFilter(event.target.value)}
                      value={eventFilter}
                    >
                      <option value="all">All event types</option>
                      {eventTypes.map((eventType) => (
                        <option key={eventType} value={eventType}>
                          {eventType}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-slate-700">
                    Outcome
                    <select
                      aria-label="Filter by outcome"
                      className="min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
                      onChange={(event) => setOutcomeFilter(event.target.value)}
                      value={outcomeFilter}
                    >
                      <option value="all">All outcomes</option>
                      <option value="delivered">Delivered</option>
                      <option value="failed">Failed</option>
                      <option value="pending">Pending / retrying</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </label>
                </div>
              </div>
              {data.deliveries.length === 0 ? (
                <p className="text-sm text-slate-600">No webhook deliveries are available.</p>
              ) : filteredDeliveries.length === 0 ? (
                <p className="text-sm text-slate-600" role="status">
                  No deliveries match these filters.
                </p>
              ) : (
                <ul className="space-y-3">
                  {filteredDeliveries.map((delivery) => (
                    <DeliveryRow
                      delivery={delivery}
                      endpointLabel={endpointLabels.get(delivery.endpointId) ?? "Endpoint"}
                      key={delivery.id}
                    />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function DeliveryRow({
  delivery,
  endpointLabel
}: {
  delivery: SellerWebhookDelivery;
  endpointLabel: string;
}) {
  const outcome = sellerWebhookDeliveryOutcome(delivery.status);
  const tone =
    outcome === "delivered"
      ? "success"
      : outcome === "failed"
        ? "danger"
        : outcome === "pending"
          ? "warning"
          : "neutral";
  const label =
    outcome === "delivered"
      ? "Delivered"
      : outcome === "failed"
        ? "Failed"
        : outcome === "pending"
          ? "Pending"
          : "Unknown";

  return (
    <li className="grid min-w-0 gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0 space-y-1">
        <p className="break-words text-sm font-semibold text-slate-900">{delivery.eventType}</p>
        <p className="break-words text-xs text-slate-600">Endpoint: {endpointLabel}</p>
        <time className="block text-xs text-slate-600" dateTime={delivery.createdAt}>
          {Number.isFinite(Date.parse(delivery.createdAt))
            ? new Date(delivery.createdAt).toLocaleString()
            : "Timestamp unavailable"}
        </time>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:min-w-44">
        <div>
          <dt className="text-slate-500">Outcome</dt>
          <dd className="mt-1">
            <Badge tone={tone}>{label}</Badge>
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Response class</dt>
          <dd className="mt-1 font-medium text-slate-900">{delivery.responseClass ?? "Unknown"}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Retries</dt>
          <dd className="mt-1 font-medium text-slate-900">{delivery.retryCount}</dd>
        </div>
      </dl>
    </li>
  );
}
