import { AlertCircle, Copy, Check, Inbox, LoaderCircle } from "lucide-react";
import { useState } from "react";

import { useMotion } from "@/hooks/motion-context";
import { Button } from "./button";
import { Card, CardBody } from "./card";

/**
 * LoadingState component with motion token support.
 * Shows a spinning loader when motion is enabled, or a static icon when reduced-motion is preferred.
 * The visual intent (indicating loading) is preserved either way.
 */
export function LoadingState({ label = "Loading" }: { label?: string }) {
  const { enableMotion } = useMotion();

  return (
    <Card>
      <CardBody className="flex min-h-32 items-center gap-3 text-slate-600">
        <LoaderCircle
          aria-hidden="true"
          className={`h-5 w-5 text-teal-700 ${enableMotion ? "animate-spin" : ""}`}
        />
        <span>{label}</span>
      </CardBody>
    </Card>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <CardBody className="flex min-h-32 items-start gap-3">
        <Inbox aria-hidden="true" className="mt-1 h-5 w-5 text-slate-400" />
        <div>
          <h2 className="text-base font-semibold text-slate-950">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
        </div>
      </CardBody>
    </Card>
  );
}

export function ErrorState({
  code,
  title,
  description,
  onRetry,
  requestId
}: {
  code?: string;
  title: string;
  description: string;
  onRetry?: () => void;
  requestId?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyRequestId = async () => {
    if (!requestId) return;
    try {
      await navigator.clipboard.writeText(requestId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback or ignore clipboard errors securely
    }
  };

  return (
    <div role="alert">
      <Card>
        <CardBody className="flex min-h-32 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle aria-hidden="true" className="mt-1 h-5 w-5 text-red-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-950">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
              {code || requestId ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {code ? (
                    <span className="rounded border border-red-200 bg-red-50 px-2 py-1 font-medium text-red-700">
                      {code}
                    </span>
                  ) : null}
                  {requestId ? (
                    <div className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-600">
                      <span className="break-all">{requestId}</span>
                      <button
                        type="button"
                        onClick={handleCopyRequestId}
                        className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        title="Copy correlation ID"
                        aria-label="Copy correlation ID"
                      >
                        {copied ? (
                          <Check aria-hidden="true" className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy aria-hidden="true" className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          {onRetry ? (
            <Button type="button" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
