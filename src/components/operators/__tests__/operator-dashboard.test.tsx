import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { OperatorDashboard } from "../operator-dashboard";
import * as operatorsService from "@/services/operators";

vi.mock("@/services/operators", async () => {
  const actual = await vi.importActual("@/services/operators");
  return {
    ...actual,
    loadOperatorSnapshot: vi.fn()
  });
});

describe("OperatorDashboard Capabilities Panel", () => {
  it("renders grouped capabilities, freshness, and version correctly", async () => {
    vi.mocked(operatorsService.loadOperatorSnapshot).mockResolvedValueOnce({
      checkedAt: "2025-01-01T00:00:00.000Z",
      conformance: null,
      healthRows: [],
      metrics: { queueDepth: {}, settlementLatencyP95Ms: null, settlementSuccessRate: null },
      networks: [],
      source: "api",
      supported: { extensions: [], kinds: [], signers: {} },
      version: null,
      warnings: [],
      capabilities: {
        payment: [{ name: "x402-v2", enabled: true, version: "2.0" }],
        catalog: [{ name: "search-v1", enabled: false }],
        mcp: [],
        operator: [{ name: "metrics-v1", enabled: true }],
        sourceFreshness: "cached",
        checkedAt: "2025-01-01T00:00:00.000Z"
      }
    });

    render(<OperatorDashboard />);

    expect(await screen.findByText(/Operator & Backend Capabilities/i)).toBeInTheDocument();
    expect(screen.getByText(/Source Freshness: cached/i)).toBeInTheDocument();
    expect(screen.getByText(/Payment Capabilities/i)).toBeInTheDocument();
    expect(screen.getByText(/x402-v2 \(v2.0\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Enabled/i)).toBeInTheDocument();
    expect(screen.getByText(/Catalog Capabilities/i)).toBeInTheDocument();
    expect(screen.getByText(/search-v1/i)).toBeInTheDocument();
    expect(screen.getByText(/Disabled/i)).toBeInTheDocument();
    expect(screen.getByText(/MCP Capabilities/i)).toBeInTheDocument();
    expect(screen.getByText(/Operator Capabilities/i)).toBeInTheDocument();
    expect(screen.getByText(/metrics-v1/i)).toBeInTheDocument();
  });
});
