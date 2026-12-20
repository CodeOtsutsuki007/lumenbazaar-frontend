import React from "";
import { useOperatorSnapshot } from "@/components/operators/use-operator-snapshot";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { loadOperatorSnapshot, statusTone } from "@/services/operators";


function StatusMetric({
  icon: Icon,
  label,
  status,
  value
}: {
  icon: LucideIcon;
  label: string;
  status: "operational" | "degraded" | "down" | "unknown";
  value: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-600">{label}</h2>
        <Icon aria-hidden="true" className="h-5 w-5 text-teal-700" />
      </CardHeader>
      <CardBody>
        <p className="break-words text-2xl font-semibold capitalize text-slate-950">{value}</p>
        <Badge className="mt-3" tone={statusTone(status)}>
          {status}
        </Badge>
      </CardBody>
    </Card>
  );
}

function EvidenceLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      <ExternalLink aria-hidden="true" className="h-4 w-4" />
      {label}
    </a>
  );
}

function sourceLabel(source: "api" | "demo" | "partial" | "unavailable") {
  if (source === "api") return "Live API data";
  if (source === "demo") return "Explicit demo data";
  if (source === "partial") return "Partial API data";
  return "API unavailable";
}
import { approvedOperatorRefreshIntervals } from "@/services/operators";
import { Button } from "@/components/ui/button";

export function OperatorDashboard({ viewKey = "dashboard" }: { viewKey?: import("@/services/settings").OperatorViewKey }) {
  const { snapshot, loading, error, refreshInterval, setRefreshInterval, lastSuccessfulRefresh, refresh } = useOperatorSnapshot(viewKey);

  if (loading && !snapshot) {
    return <div className="p-6">Loading operator snapshot...</div>;
  }

  if (error && !snapshot) {
    return <div className="p-6 text-red-600">Error loading operator snapshot: {error.message}</div>;
  }

  const caps = snapshot?.capabilities;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">Operator & Backend Capabilities</h1>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="refresh-interval-select" className="font-medium text-slate-700">
              Refresh Interval:
            </label>
            <select
              id="refresh-interval-select"
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value) as any)}
            >
              {approvedOperatorRefreshIntervals.map((interval) => (
                <option key={interval} value={interval}>
                  {interval === 0 ? "Off" : `${interval}s`}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            onClick={() => refresh()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Manual Refresh"}
          </Button>
        </div>
      </div>
      {lastSuccessfulRefresh && (
        <p className="text-xs text-muted-foreground">
          Last successful refresh: {lastSuccessfulRefresh}
        </p>
      )}
      {error && (
        <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 border border-amber-200">
          Refresh warning: {error.message}
        </div>
      )}
      {caps && (
        <div className="border rounded p-4 space-y-4 bg-card">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Source Freshness: {caps.sourceFreshness ?? "Unknown"}</span>
            <span>Checked At: {caps.checkedAt ?? snapshot?.checkedAt ?? "Unknown"}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: "Payment Capabilities", items: caps.payment },
              { title: "Catalog Capabilities", items: caps.catalog },
              { title: "MCP Capabilities", items: caps.mcp },
              { title: "Operator Capabilities", items: caps.operator }
            ].map((group) => (
              <div key={group.title} className="border rounded p-3 space-y-2">
                <h3 className="font-semibold text-sm">{group.title}</h3>
                <ul className="space-y-1 text-sm">
                  {(group.items ?? []).map((cap, idx) => (
                    <li key={idx} className="flex justify-between items-center">
                      <span>{cap.name} {cap.version ? `(v${cap.version})` : ""}</span>
                      <span className={`px-2 py-0.5 text-xs rounded ${cap.enabled ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}`}>
                        {cap.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </li>
                  ))}
                  {(!group.items || group.items.length === 0) && (
                    <li className="text-muted-foreground text-xs">No capabilities reported</li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
