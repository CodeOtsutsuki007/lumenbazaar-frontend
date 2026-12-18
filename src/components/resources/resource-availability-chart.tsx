"use client";

import { useState } from "react";
import type { ResourceAvailabilityHistory } from "@/services/api/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type ResourceAvailabilityChartProps = {
  availabilityHistory?: ResourceAvailabilityHistory;
};

export function ResourceAvailabilityChart({ availabilityHistory }: ResourceAvailabilityChartProps) {
  const [showTable, setShowTable] = useState(false);

  if (!availabilityHistory || !availabilityHistory.intervals || availabilityHistory.intervals.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        No historical availability intervals recorded for this time range.
      </div>
    );
  }

  const { timeRange, samplingIntervalSeconds, intervals, probes } = availabilityHistory;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-950">Availability History</h3>
          <p className="text-xs text-slate-500">
            Sampling interval: {samplingIntervalSeconds}s • Range: {new Date(timeRange.startAt).toLocaleString()} to {new Date(timeRange.endAt).toLocaleString()}
          </p>
        </div>
        <Button
          onClick={() => setShowTable(!showTable)}
          size="sm"
          type="button"
          variant="secondary"
        >
          {showTable ? "View Chart" : "View Tabular Data"}
        </Button>
      </div>

      {!showTable ? (
        <div className="space-y-3">
          <div className="flex h-10 w-full overflow-hidden rounded-md bg-slate-100" role="region" aria-label="Availability intervals chart">
            {intervals.map((interval, index) => {
              const toneClass =
                interval.status === "healthy"
                  ? "bg-emerald-500 hover:bg-emerald-600"
                  : interval.status === "degraded"
                    ? "bg-amber-500 hover:bg-amber-600"
                    : interval.status === "unavailable"
                      ? "bg-red-500 hover:bg-red-600"
                      : "bg-slate-300 hover:bg-slate-400"; // unknown gaps explicitly distinguished

              const widthPercent = Math.max(2, 100 / intervals.length);

              return (
                <div
                  key={index}
                  className={`h-full transition-all ${toneClass}`}
                  style={{ width: `${widthPercent}%` }}
                  title={`${interval.status.toUpperCase()}: ${new Date(interval.startAt).toLocaleTimeString()} - ${new Date(interval.endAt).toLocaleTimeString()} (${interval.sampleCount ?? 0} samples)`}
                  tabIndex={0}
                  aria-label={`${interval.status} interval from ${interval.startAt} to ${interval.endAt}`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-emerald-500" aria-hidden="true" /> Healthy
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-amber-500" aria-hidden="true" /> Degraded
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-red-500" aria-hidden="true" /> Unavailable
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-slate-300" aria-hidden="true" /> Unknown / Gap
            </span>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-100 uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2">Start Time</th>
                <th scope="col" className="px-3 py-2">End Time</th>
                <th scope="col" className="px-3 py-2">Samples</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {intervals.map((interval, index) => (
                <tr key={index} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium">
                    <Badge
                      tone={
                        interval.status === "healthy"
                          ? "success"
                          : interval.status === "degraded"
                            ? "warning"
                            : interval.status === "unavailable"
                              ? "danger"
                              : "neutral"
                      }
                    >
                      {interval.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{new Date(interval.startAt).toLocaleString()}</td>
                  <td className="px-3 py-2 text-slate-600">{new Date(interval.endAt).toLocaleString()}</td>
                  <td className="px-3 py-2 text-slate-600">{interval.sampleCount ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {probes && probes.length > 0 ? (
        <div className="mt-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent Probe Outcomes</h4>
          <ul className="space-y-1 text-xs text-slate-600">
            {probes.slice(0, 5).map((probe, idx) => (
              <li key={idx} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                <span className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      probe.status === "healthy"
                        ? "bg-emerald-500"
                        : probe.status === "degraded"
                          ? "bg-amber-500"
                          : "bg-red-500"
                    }`}
                  />
                  <span className="font-medium text-slate-900">{probe.status}</span>
                  {probe.message ? <span className="text-slate-500">({probe.message})</span> : null}
                </span>
                <span className="text-slate-500">
                  {new Date(probe.probeAt).toLocaleTimeString()} {probe.latencyMs !== undefined ? `• ${probe.latencyMs}ms` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
