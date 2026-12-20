import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { OperatorDashboard } from "../operator-dashboard";
import * as operatorsService from "@/services/operators";
import {
  loadOperatorRefreshInterval,
  saveOperatorRefreshInterval,
  operatorRefreshIntervals
} from "@/services/settings";

vi.mock("@/services/operators", async () => {
  const actual = await vi.importActual("@/services/operators");
  return {
    ...actual,
    loadOperatorSnapshot: vi.fn()
  };
});

describe("Operator View Auto-Refresh Intervals & Preferences", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("only approved bounded intervals are selectable and persisted locally", () => {
    expect(operatorRefreshIntervals).toEqual([0, 10, 30, 60, 300]);

    const viewKey = "dashboard";
    expect(loadOperatorRefreshInterval(viewKey)).toBe(30); // Default

    saveOperatorRefreshInterval(viewKey, 60);
    expect(loadOperatorRefreshInterval(viewKey)).toBe(60);

    saveOperatorRefreshInterval(viewKey, 0);
    expect(loadOperatorRefreshInterval(viewKey)).toBe(0);
  });

  it("renders refresh interval selector and handles manual refresh correctly", async () => {
    vi.mocked(operatorsService.loadOperatorSnapshot).mockResolvedValue({
      checkedAt: "2026-03-30T00:00:00.000Z",
      conformance: null,
      healthRows: [],
      metrics: { queueDepth: {}, settlementLatencyP95Ms: null, settlementSuccessRate: null },
      networks: [],
      source: "api",
      supported: { extensions: [], kinds: [], signers: {} },
      version: null,
      warnings: []
    });

    render(<OperatorDashboard viewKey="dashboard" />);

    expect(await screen.findByText(/Refresh Interval:/i)).toBeInTheDocument();
    const select = screen.getByRole("combobox");
    expect(select).toHaveValue("30");

    fireEvent.change(select, { target: { value: "60" } });
    expect(select).toHaveValue("60");
    expect(loadOperatorRefreshInterval("dashboard")).toBe(60);

    const manualButton = screen.getByRole("button", { name: /Manual Refresh/i });
    expect(manualButton).toBeInTheDocument();

    fireEvent.click(manualButton);
    expect(operatorsService.loadOperatorSnapshot).toHaveBeenCalled();
  });

  it("triggers backoff on failures instead of tight retry loops", async () => {
    vi.mocked(operatorsService.loadOperatorSnapshot)
      .mockRejectedValueOnce(new Error("Network error 1"))
      .mockRejectedValueOnce(new Error("Network error 2"))
      .mockResolvedValue({
        checkedAt: "2026-03-30T00:00:00.000Z",
        conformance: null,
        healthRows: [],
        metrics: { queueDepth: {}, settlementLatencyP95Ms: null, settlementSuccessRate: null },
        networks: [],
        source: "api",
        supported: { extensions: [], kinds: [], signers: {} },
        version: null,
        warnings: []
      });

    render(<OperatorDashboard viewKey="health" />);

    await waitFor(() => {
      expect(screen.getByText(/Refresh warning:/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Network error 1/i)).toBeInTheDocument();
  });
});
