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
  return generateSchemaExample(schema, 0, new Set());
}

export function generateSchemaExample(schema: JsonObject, depth = 0, seenRefs = new Set<string>): JsonValue {
  if (depth > 5) {
    return null;
  }

  if (!isPlainObject(schema)) {
    return null;
  }

  const ref = schema["$ref"];
  if (typeof ref === "string") {
    if (seenRefs.has(ref)) {
      return null;
    }
    seenRefs.add(ref);
  }

  const examples = schema.examples;
  if (Array.isArray(examples) && examples.length > 0) {
    return (examples[0] ?? null) as JsonValue;
  }

  const schemaType = schema.type;

  if (schemaType === "object" || schema.properties) {
    const props = isPlainObject(schema.properties) ? schema.properties : {};
    const objResult: JsonObject = {};
    for (const [key, propSchema] of Object.entries(props)) {
      if (isPlainObject(propSchema)) {
        objResult[key] = generateSchemaExample(propSchema, depth + 1, new Set(seenRefs));
      }
    }
    return objResult;
  }

  if (schemaType === "array") {
    const items = schema.items;
    if (isPlainObject(items)) {
      return [generateSchemaExample(items, depth + 1, new Set(seenRefs))];
    }
    return [];
  }

  switch (schemaType) {
    case "boolean":
      return true;
    case "integer":
    case "number":
      return 1;
    case "string":
      return "example";
    default:
      return null;
  }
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
