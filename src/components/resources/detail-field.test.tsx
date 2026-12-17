import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DetailField } from "./detail-field";

const payTo = "GBZXN7PIRZGNMHGAIQW7QEJWW36L5CVVNRYANMDW2G3QOF2VCR4DQSQE";

function stubClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
    writable: true
  });
  return writeText;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DetailField", () => {
  it("copies a single scalar value only after an explicit confirmation", async () => {
    const writeText = stubClipboard();

    render(
      <dl>
        <DetailField field={{ id: "payTo", label: "Pay-to address", value: payTo }} />
      </dl>
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy Pay-to address" }));
    expect(writeText).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm copy Pay-to address" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith(payTo);

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Copied Pay-to address" })
      ).toBeInTheDocument()
    );
  });

  it("never copies values that resemble signed or secret material", () => {
    const writeText = stubClipboard();

    render(
      <dl>
        <DetailField
          field={{
            id: "debug",
            label: "Debug",
            value: "payment-signature: opaque-signed-value"
          }}
        />
      </dl>
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy Debug" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm copy Debug" }));

    expect(writeText).not.toHaveBeenCalled();
    expect(
      screen.getByText(/value may contain signed or secret material/)
    ).toBeInTheDocument();
  });

  it("wraps long values so they cannot break narrow layouts", () => {
    const longContractId = `C${"B".repeat(55)}`;

    render(
      <dl>
        <DetailField
          field={{ id: "asset", label: "Asset contract", value: longContractId }}
        />
      </dl>
    );

    const rendered = screen.getByText(longContractId);
    expect(rendered.className).toContain("break-all");
    expect(rendered.parentElement?.className).toContain("min-w-0");
  });
});
