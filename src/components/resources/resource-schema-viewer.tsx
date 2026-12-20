"use client";

import { CheckCircle2, ChevronDown, ChevronRight, Clipboard, TriangleAlert } from "lucide-react";
import { useState, useMemo, Component, type ReactNode } from "react";
import { SCHEMA_VIRTUALIZATION_THRESHOLD, flattenSchemaForVirtualization, sanitizeSchemaError } from "./schema-utils";
import { ErrorState } from "@/components/ui/surfaces";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { JsonObject } from "@/services/api/schemas";

import { buildExampleFromSchema, prettyJson, validateResourceSchemas } from "./schema-utils";

type ResourceSchemaViewerProps = {
  inputSchema: JsonObject;
  outputSchema: JsonObject;
};

type SchemaBoundaryProps = {
  children: ReactNode;
  panelName: string;
};

type SchemaBoundaryState = {
  hasError: boolean;
  error: unknown;
  errorKey: number;
};

class SchemaErrorBoundary extends Component<SchemaBoundaryProps, SchemaBoundaryState> {
  state: SchemaBoundaryState = { hasError: false, error: null, errorKey: 0 };

  static getDerivedStateFromError(error: unknown): Partial<SchemaBoundaryState> {
    return { hasError: true, error };
  }

  handleRetry = () => {
    this.setState((prev) => ({ hasError: false, error: null, errorKey: prev.errorKey + 1 }));
  };

  render() {
    if (this.state.hasError) {
      const sanitized = sanitizeSchemaError(this.state.error);
      return (
        <div key={this.state.errorKey} className="space-y-3">
          <ErrorState
            code={sanitized.diagnosticCode}
            description={sanitized.message}
            onRetry={this.handleRetry}
            title={`Unable to render ${this.props.panelName}`}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export function ResourceSchemaViewer({ inputSchema, outputSchema }: ResourceSchemaViewerProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const status = validateResourceSchemas(inputSchema, outputSchema);
  const inputExample = buildExampleFromSchema(inputSchema);
  const outputExample = buildExampleFromSchema(outputSchema);

  async function copy(label: string, value: JsonObject) {
    await navigator.clipboard.writeText(prettyJson(value));
    setCopied(label);
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">Schemas</h2>
          <p className="mt-1 text-sm text-slate-600">
            Input and output contracts for this resource.
          </p>
        </div>
        <Badge tone={status.messages.length === 0 ? "success" : "warning"}>
          {status.messages.length === 0 ? (
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          {status.messages.length === 0 ? "Schema valid" : "Schema warning"}
        </Badge>
      </CardHeader>
      <CardBody className="space-y-4">
        {status.messages.length > 0 ? (
          <ul className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {status.messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : null}
        <div className="grid gap-4 xl:grid-cols-2">
          <SchemaErrorBoundary panelName="Input schema">
          <SchemaPanel
            copied={copied === "input"}
            example={inputExample}
            label="Input schema"
            onCopy={() => void copy("input", inputExample)}
            schema={inputSchema}
          />
          </SchemaErrorBoundary>
          <SchemaErrorBoundary panelName="Output schema">
          <SchemaPanel
            copied={copied === "output"}
            example={outputExample}
            label="Output schema"
            onCopy={() => void copy("output", outputExample)}
            schema={outputSchema}
          />
          </SchemaErrorBoundary>
        </div>
      </CardBody>
    </Card>
  );
}

function SchemaPanel({
  copied,
  example,
  label,
  onCopy,
  schema
}: {
  copied: boolean;
  example: JsonObject;
  label: string;
  onCopy: () => void;
  schema: JsonObject;
}) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const isLarge = useMemo(() => {
    if (!schema.properties || typeof schema.properties !== "object") return false;
    return Object.keys(schema.properties).length > SCHEMA_VIRTUALIZATION_THRESHOLD;
  }, [schema]);

  const flattened = useMemo(() => flattenSchemaForVirtualization(schema, expandedPaths, searchQuery), [schema, expandedPaths, searchQuery]);

  function togglePath(path: string) {
    const next = new Set(expandedPaths);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setExpandedPaths(next);
  }

  return (
    <section className="rounded-md border border-slate-200 bg-slate-950 text-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3">
        <h3 className="text-sm font-semibold">{label}</h3>
        <Button
          aria-label={`Copy ${label} example`}
          className="border-slate-600 bg-slate-900 text-white hover:bg-slate-800"
          onClick={onCopy}
          type="button"
          variant="secondary"
        >
          <Clipboard aria-hidden="true" className="h-4 w-4" />
          {copied ? "Copied" : "Copy example"}
        </Button>
      </div>
      {isLarge ? (
        <div className="max-h-96 overflow-y-auto p-4">
          <input
            className="mb-2 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search fields..."
            type="search"
            value={searchQuery}
          />
          <div role="tree">
            {flattened.map((row) => (
              <div
                aria-level={row.depth + 1}
                className="flex items-center gap-1 font-mono text-xs"
                key={row.path}
                role="treeitem"
                style={{ paddingLeft: `${row.depth * 16}px` }}
              >
                {row.type === "object" ? (
                  <button
                    aria-expanded={expandedPaths.has(row.path)}
                    className="p-0.5"
                    onClick={() => togglePath(row.path)}
                    type="button"
                  >
                    {expandedPaths.has(row.path) ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </button>
                ) : (
                  <span className="w-4" />
                )}
                <span className="text-teal-400">{row.key}</span>
                <span className="text-slate-500">: {row.type}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
      <div className="grid gap-0 lg:grid-cols-2">
        <pre className="max-h-96 overflow-auto border-b border-slate-800 p-4 text-xs leading-5 lg:border-b-0 lg:border-r">
          {prettyJson(schema)}
        </pre>
        <pre className="max-h-96 overflow-auto p-4 text-xs leading-5">{prettyJson(example)}</pre>
      </div>
      )}
    </section>
  );
}
