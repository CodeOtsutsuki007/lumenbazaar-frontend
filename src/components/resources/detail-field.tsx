"use client";

import { Clipboard, ClipboardCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { assertNoSecretMaterial } from "@/services/x402/challenge";

export type DetailFieldDef = {
  id: string;
  label: string;
  /** Exact scalar copied after confirmation. Never a serialized payload. */
  value: string;
};

/**
 * Renders one reviewed payment field with a confirmation-gated copy action.
 *
 * The first click only arms the copy ("Confirm copy ..."), the second click
 * writes the single scalar value to the clipboard. Before any write, the value
 * is screened by `assertNoSecretMaterial`, so signed or secret-looking material
 * fails closed instead of reaching the clipboard. Long values always wrap with
 * `break-all` so contract IDs, addresses, and URLs cannot break mobile layout.
 */
export function DetailField({
  field,
  children
}: {
  field: DetailFieldDef;
  children?: ReactNode;
}) {
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);

  async function copyValue() {
    try {
      assertNoSecretMaterial(field.value);
      await navigator.clipboard.writeText(field.value);
    } catch {
      setAwaitingConfirmation(false);
      setCopied(false);
      setBlocked(true);
      return;
    }

    setAwaitingConfirmation(false);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2_000);
  }

  function onClick() {
    setBlocked(false);
    if (awaitingConfirmation) {
      void copyValue();
      return;
    }
    setCopied(false);
    setAwaitingConfirmation(true);
  }

  return (
    <div className="min-w-0">
      <dt className="text-slate-500">{field.label}</dt>
      <dd className="mt-1 break-all font-medium text-slate-900">{children ?? field.value}</dd>
      <Button
        className="mt-2 h-8 w-full px-2 text-xs sm:w-auto"
        onClick={onClick}
        type="button"
        variant="secondary"
      >
        {copied ? (
          <ClipboardCheck aria-hidden="true" className="h-4 w-4" />
        ) : (
          <Clipboard aria-hidden="true" className="h-4 w-4" />
        )}
        {copied
          ? `Copied ${field.label}`
          : awaitingConfirmation
            ? `Confirm copy ${field.label}`
            : `Copy ${field.label}`}
      </Button>
      {blocked ? (
        <p className="mt-1 text-xs text-red-700" role="alert">
          Copy blocked: the value may contain signed or secret material.
        </p>
      ) : null}
    </div>
  );
}
