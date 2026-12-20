import type { JsonObject, JsonValue } from "@/services/api/schemas";

export const SCHEMA_VIRTUALIZATION_THRESHOLD = 50;

export type FlattenedSchemaRow = {
  depth: number;
  key: string;
  path: string;
  type: string;
};

export type SchemaValidationStatus = {
  inputValid: boolean;
  outputValid: boolean;
  messages: string[];
};

export function sanitizeSchemaError(error: unknown): { diagnosticCode: string; message: string } {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const diagnosticCode = "SCHEMA_RENDER_FAIL_" + Math.abs(rawMessage.split("").reduce((acc, char) => ((acc << 5) - acc) + char.charCodeAt(0), 0)).toString(36).toUpperCase().slice(0, 6);
  return {
    diagnosticCode,
    message: "The schema renderer encountered an unsupported or malformed structure."
  };
}

export function validateResourceSchemas(
  inputSchema: JsonObject,
  outputSchema: JsonObject
): SchemaValidationStatus {
  const messages: string[] = [];
  const inputValid = isObjectSchema(inputSchema);
  const outputValid = isObjectSchema(outputSchema);

  if (!inputValid) {
    messages.push("Input schema should describe an object.");
  }

  if (!outputValid) {
    messages.push("Output schema should describe an object.");
  }

  return {
    inputValid,
    messages,
    outputValid
  };
}

export function buildExampleFromSchema(schema: JsonObject): JsonObject {
  const properties = schema.properties;

  if (!isPlainObject(properties)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(properties).map(([key, value]) => [key, exampleForProperty(value)])
  );
}

export function prettyJson(value: JsonValue) {
  return JSON.stringify(value, null, 2);
}

function exampleForProperty(schema: JsonValue): JsonValue {
  if (!isPlainObject(schema)) {
    return null;
  }

  const examples = schema.examples;

  if (Array.isArray(examples) && examples.length > 0) {
    return (examples[0] ?? null) as JsonValue;
  }

  switch (schema.type) {
    case "array":
      return [];
    case "boolean":
      return true;
    case "integer":
    case "number":
      return 1;
    case "object":
      return {};
    case "string":
      return "example";
    default:
      return null;
  }
}

function isObjectSchema(schema: JsonObject) {
  return schema.type === "object" && isPlainObject(schema.properties);
}

function isPlainObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function flattenSchemaForVirtualization(
  schema: JsonObject,
  expandedPaths: Set<string>,
  searchQuery?: string
): FlattenedSchemaRow[] {
  const shouldExpand = (path: string, obj: JsonObject): boolean => {
    if (searchQuery && JSON.stringify(obj).includes(searchQuery)) return true;
    return expandedPaths.has(path);
  };
  const rows: FlattenedSchemaRow[] = [];

  function walk(obj: JsonObject, path: string, depth: number) {
    if (obj.properties && isPlainObject(obj.properties)) {
      for (const [key, val] of Object.entries(obj.properties)) {
        const currentPath = path ? `${path}.${key}` : key;
        const node = val as JsonObject;
        rows.push({
          depth,
          key,
          path: currentPath,
          type: node.type || "any"
        });

        if (node.type === "object" && shouldExpand(currentPath, node)) {
          walk(node, currentPath, depth + 1);
        }
      }
    }
  }

  walk(schema, "", 0);
  return rows;
}
