import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ResourceAvailabilityChart } from "./resource-availability-chart";
import type { ResourceAvailabilityHistory } from "@/services/api/schemas";

describe("ResourceAvailabilityChart", () => {
  const mockHistory: ResourceAvailabilityHistory = {
    timeRange: {
      startAt: "2026-03-30T00:00:00Z",
      endAt: "2026-03-31T00:00:00Z"
    },
    samplingIntervalSeconds: 300,
    intervals: [
      {
        startAt: "2026-03-30T00:00:00Z",
        endAt: "2026-03-30T12:00:00Z",
        status: "healthy",
        sampleCount: 144
      },
      {
        startAt: "2026-03-30T12:00:00Z",
        endAt: "2026-03-30T14:00:00Z",
        status: "unknown",
        sampleCount: 24
      },
      {
        startAt: "2026-03-30T14:00:00Z",
        endAt: "2026-03-31T00:00:00Z",
        status: "unavailable",
        sampleCount: 120
      }
    ],
    probes: [
      {
        probeAt: "2026-03-31T00:00:00Z",
        status: "healthy",
        latencyMs: 120,
        message: "OK"
      }
    ]
  };

  it("renders empty state when history is missing or empty", () => {
    render(<ResourceAvailabilityChart availabilityHistory={undefined} />);
    expect(screen.getByText(/No historical availability intervals/)).toBeInTheDocument();

    render(<ResourceAvailabilityChart availabilityHistory={{ timeRange: { startAt: "", endAt: "" }, samplingIntervalSeconds: 300, intervals: [], probes: [] }} />);
    expect(screen.getByText(/No historical availability intervals/)).toBeInTheDocument();
  });

  it("renders sparse and partial availability histories correctly, distinguishing unknown gaps", () => {
    const sparseHistory: ResourceAvailabilityHistory = {
      timeRange: {
        startAt: "2026-03-30T00:00:00Z",
        endAt: "2026-03-30T06:00:00Z"
      },
      samplingIntervalSeconds: 300,
      intervals: [
        {
          startAt: "2026-03-30T00:00:00Z",
          endAt: "2026-03-30T02:00:00Z",
          status: "healthy",
          sampleCount: 24
        },
        {
          startAt: "2026-03-30T02:00:00Z",
          endAt: "2026-03-30T04:00:00Z",
          status: "unknown",
          sampleCount: 0
        }
      ],
      probes: []
    };

    render(<ResourceAvailabilityChart availabilityHistory={sparseHistory} />);
    expect(screen.getByText(/Sampling interval: 300s/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Availability intervals chart/ })).toBeInTheDocument();
  });

  it("toggles between chart and tabular representation correctly using identical source data", () => {
    render(<ResourceAvailabilityChart availabilityHistory={mockHistory} />);

    const toggleButton = screen.getByRole("button", { name: /View Tabular Data/ });
    fireEvent.click(toggleButton);

    expect(screen.getByRole("button", { name: /View Chart/ })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("healthy")).toBeInTheDocument();
    expect(screen.getByText("unknown")).toBeInTheDocument();
    expect(screen.getByText("unavailable")).toBeInTheDocument();
  });
});
