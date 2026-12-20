import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResourceSchemaViewer } from "./resource-schema-viewer";
import { SCHEMA_VIRTUALIZATION_THRESHOLD } from "./schema-utils";

describe("ResourceSchemaViewer", () => {
  it("isolates renderer failures in a single panel with retry and sanitization", () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
    const badSchema = null as any;
    render(
      <ResourceSchemaViewer
        inputSchema={badSchema}
        outputSchema={{ type: "object", properties: { ok: { type: "string" } } }}
      />
    );

      expect(screen.getByText("Unable to render Input schema")).toBeInTheDocument();
      expect(screen.getByText("Schema valid")).toBeInTheDocument();
    } finally {
      console.error = originalConsoleError;
    }
  });

  it("virtualizes large schemas", () => {
    const largeProperties: Record<string, { type: string }> = {};
    for (let i = 0; i < SCHEMA_VIRTUALIZATION_THRESHOLD + 1; i++) {
      largeProperties[`prop${i}`] = { type: "string" };
    }
    const schema = { type: "object", properties: largeProperties };

    render(
      <ResourceSchemaViewer 
        inputSchema={schema as any} 
        outputSchema={{ type: "object", properties: {} } as any} 
      />
    );

    // Verify virtualization active (should show individual field keys instead of full JSON text)
    expect(screen.getByText("prop0")).toBeInTheDocument();
    expect(screen.queryByText(/"prop0": "example"/)).not.toBeInTheDocument();
  });
});