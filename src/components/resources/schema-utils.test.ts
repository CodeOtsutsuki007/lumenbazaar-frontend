import { describe, expect, it } from "vitest";

import { demoResources } from "@/fixtures/lumenbazaar";

import { buildExampleFromSchema, validateResourceSchemas, flattenSchemaForVirtualization } from "./schema-utils";

describe("schema viewer utilities", () => {
  it("builds deterministic examples from simple JSON schemas", () => {
    const example = buildExampleFromSchema(demoResources[0]!.inputSchema);

    expect(example).toEqual({
      city: "Lagos"
    });
  });

  it("reports schema validation status", () => {
    const status = validateResourceSchemas(
      demoResources[0]!.inputSchema,
      demoResources[0]!.outputSchema
    );

    expect(status.inputValid).toBe(true);
    expect(status.outputValid).toBe(true);
    expect(status.messages).toEqual([]);
  });

  it("flattens nested schemas for virtualization", () => {
    const schema = {
      type: "object",
      properties: {
        user: { type: "object", properties: { name: { type: "string" } } }
      }
    };
    const rows = flattenSchemaForVirtualization(schema as any, new Set(["user"]));
    expect(rows.length).toBe(2);
    expect(rows[0]).toEqual({ depth: 0, key: "user", path: "user", type: "object" });
    expect(rows[1]).toEqual({ depth: 1, key: "name", path: "user.name", type: "string" });
  });

  it("generates examples for nested objects and arrays with bounded recursion", () => {
    const schema = {
      type: "object",
      properties: {
        id: { type: "integer" },
        tags: { type: "array", items: { type: "string" } },
        metadata: {
          type: "object",
          properties: {
            self: { $ref: "#/$defs/node" }
          }
        }
      },
      required: ["id"]
    };

    const example = buildExampleFromSchema(schema);
    expect(example).toEqual({
      id: 1,
      tags: ["example"],
      metadata: {
        self: null
      }
    });
  });
});
