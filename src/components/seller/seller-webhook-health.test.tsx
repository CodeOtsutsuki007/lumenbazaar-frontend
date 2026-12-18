import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SellerWebhookHealth } from "./seller-webhook-health";

const mockLoadWebhookHealth = vi.hoisted(() => vi.fn());
vi.mock("@/services/seller-dashboard", () => ({
  loadSellerWebhookHealth: mockLoadWebhookHealth
}));
vi.mock("@/components/seller/seller-session-provider", () => ({
  useSellerSession: () => ({
    session: { seller: { id: "seller_active" } },
    state: { status: "authenticated" }
  })
}));

const syntheticResponse = {
  status: "available",
  data: {
    sellerId: "seller_active",
    endpoints: [{ id: "endpoint_one", label: "Order events", verificationStatus: "verified" }],
    deliveries: [
      {
        id: "delivery_success",
        endpointId: "endpoint_one",
        eventType: "order.created",
        status: "succeeded",
        createdAt: "2026-12-18T10:00:00.000Z",
        responseClass: "2xx",
        retryCount: 0
      },
      {
        id: "delivery_fail",
        endpointId: "endpoint_one",
        eventType: "order.updated",
        status: "failed",
        createdAt: "2026-12-18T10:01:00.000Z",
        responseClass: "5xx",
        retryCount: 3
      },
      {
        id: "delivery_pending",
        endpointId: "endpoint_one",
        eventType: "order.updated",
        status: "queued",
        createdAt: "2026-12-18T10:02:00.000Z",
        responseClass: null,
        retryCount: 1
      }
    ]
  }
};

describe("SellerWebhookHealth", () => {
  beforeEach(() => {
    mockLoadWebhookHealth.mockReset();
    mockLoadWebhookHealth.mockResolvedValue(syntheticResponse);
  });

  it("shows safe endpoint and delivery information with working event and outcome filters", async () => {
    const { container } = render(<SellerWebhookHealth />);
    expect(await screen.findByText("Order events")).toBeInTheDocument();
    expect(screen.getByText("verified")).toBeInTheDocument();
    expect(screen.getByText("Failed", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Pending", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("3", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText("5xx")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by outcome" }), {
      target: { value: "failed" }
    });
    expect(screen.getByText("Failed", { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByText("Pending", { selector: "span" })).not.toBeInTheDocument();
    expect(screen.queryByText("Delivered", { selector: "span" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by event type" }), {
      target: { value: "order.created" }
    });
    expect(await screen.findByText("No deliveries match these filters.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(
      /signingSecret|signature|responseBody|hooks\.example/i
    );
  });

  it("states unavailable without rendering records when endpoint data cannot be loaded", async () => {
    mockLoadWebhookHealth.mockResolvedValue({ status: "unavailable" });
    render(<SellerWebhookHealth />);
    expect(await screen.findByRole("status")).toHaveTextContent(/currently unavailable/i);
    expect(screen.queryByText("Order events")).not.toBeInTheDocument();
    await waitFor(() => expect(mockLoadWebhookHealth).toHaveBeenCalledWith("seller_active"));
  });
});
