import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { Receipt, Resource, ResourceAvailabilityHistory, Seller } from "@/services/api/schemas";
import { useState } from "react";
import { saveSavedResourceSnapshot, type SavedResourceSnapshot } from "@/services/bookmarks";
import { resourceHealth } from "@/services/resource-health";

import { ResourceHealthPanel } from "./resource-health";
import { ResourceAvailabilityChart } from "./resource-availability-chart";

type ResourceDetailSummaryProps = {
  availabilityHistory?: ResourceAvailabilityHistory;
  receipts: Receipt[];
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

export function ResourceDetailSummary({
  availabilityHistory,
  receipts,
  resource,
  seller,
  source,
  changeSummary: initialChangeSummary
}: ResourceDetailSummaryProps) {
  const [changeSummary, setChangeSummary] = useState(initialChangeSummary);

  const handleDismissChanges = () => {
    const currentSnap: SavedResourceSnapshot = {
      price: resource.amount,
      asset: `${resource.assetCode}:${resource.assetIssuer}`,
      endpoint: resource.url,
      schema: JSON.stringify({ inputSchema: resource.inputSchema, outputSchema: resource.outputSchema }),
      availability: resourceHealth(resource).availability.label,
      capturedAt: Date.now()
    };
    saveSavedResourceSnapshot(resource.id, currentSnap);
    setChangeSummary(undefined);
  };

  return (
    <div className="space-y-5">
      {changeSummary?.hasChanges && (
        <Card className="border-amber-300 bg-amber-50">
          <CardHeader>
            <h2 className="text-lg font-semibold text-amber-900">Changes since your last visit</h2>
            <p className="mt-1 text-sm text-amber-800">
              This saved resource has been updated by the seller since you last viewed it.
            </p>
          </CardHeader>
          <CardBody className="space-y-3">
            <ul className="list-disc pl-5 text-sm text-amber-900 space-y-1">
              {changeSummary.priceChanged && (
                <li>Price changed: {changeSummary.baseline.price} → {resource.amount}</li>
              )}
              {changeSummary.assetChanged && (
                <li>Asset changed: {changeSummary.baseline.asset} → {resource.assetCode}:{resource.assetIssuer}</li>
              )}
              {changeSummary.endpointChanged && (
                <li>Endpoint URL changed: {changeSummary.baseline.endpoint} → {resource.url}</li>
              )}
              {changeSummary.schemaChanged && (
                <li>Schema updated</li>
              )}
              {changeSummary.availabilityChanged && (
                <li>Availability changed: {changeSummary.baseline.availability} → {resourceHealth(resource).availability.label}</li>
              )}
            </ul>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handleDismissChanges}
                className="rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-amber-700"
              >
                Dismiss or Replace Baseline
              </button>
            </div>
          </CardBody>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge tone={source === "api" ? "success" : "warning"}>
          {source === "api" ? "API data" : "Demo data"}
        </Badge>
        <Badge tone={resource.status === "active" ? "success" : "neutral"}>{resource.status}</Badge>
        <Badge tone={resource.type === "http" ? "info" : "neutral"}>{resource.type}</Badge>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-slate-950">{resource.name}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{resource.description}</p>
        </CardHeader>
        <CardBody className="grid gap-4 text-sm md:grid-cols-2 xl:grid-cols-3">
          <Field label="Seller" value={seller?.domain ?? resource.sellerId} />
          <Field label="Endpoint URL" value={resource.url} wrap />
          <Field label="Route template" value={resource.routeTemplate} wrap />
          <Field label="Network" value={resource.network} />
          <Field label="Pay to" value={resource.payTo} wrap />
          <Field label="Status" value={resource.status} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-slate-950">Availability and freshness</h2>
        </CardHeader>
        <CardBody className="space-y-6">
          <ResourceHealthPanel resource={resource} />
          <ResourceAvailabilityChart availabilityHistory={availabilityHistory} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-slate-950">Payment terms</h2>
        </CardHeader>
        <CardBody className="grid gap-4 text-sm md:grid-cols-2 xl:grid-cols-4">
          <Field label="Scheme" value="exact" />
          <Field label="Asset" value={`${resource.assetCode}:${resource.assetIssuer}`} wrap />
          <Field label="Amount" value={resource.amount} />
          <Field label="Recipient" value={resource.payTo} wrap />
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-950">Public settlement history</h2>
          <Badge tone={receipts.length > 0 ? "success" : "neutral"}>
            {receipts.length} receipts
          </Badge>
        </CardHeader>
        <CardBody className="space-y-3">
          {receipts.length === 0 ? (
            <p className="text-sm text-slate-600">No public settlement receipts are available.</p>
          ) : (
            receipts.map((receipt) => (
              <div
                className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm lg:grid-cols-[1fr_1fr_auto]"
                key={receipt.id}
              >
                <span className="break-all font-medium text-slate-900">{receipt.id}</span>
                <span className="break-all text-slate-600">
                  {receipt.transactionHash ?? "No transaction hash"}
                </span>
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <ExternalLink aria-hidden="true" className="h-4 w-4" />
                  Ledger {receipt.ledger ?? "pending"}
                </span>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function Field({ label, value, wrap = false }: { label: string; value: string; wrap?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-slate-500">{label}</p>
      <p
        className={
          wrap ? "mt-1 break-all font-medium text-slate-900" : "mt-1 font-medium text-slate-900"
        }
      >
        {value}
      </p>
    </div>
  );
}
