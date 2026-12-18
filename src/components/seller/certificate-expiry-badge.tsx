"use client";

import { ShieldAlert, ShieldCheck, ShieldX, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { EndpointCertificateInfo, CertificateExpiryStatus } from "@/services/seller-dashboard";

export type CertificateExpiryBadgeProps = {
  certificate: EndpointCertificateInfo;
  serverTime?: number;
};

export function computeCertificateStatus(
  expiresAt: string | null,
  now = Date.now()
): { status: CertificateExpiryStatus; daysRemaining: number | null } {
  if (!expiresAt) {
    return { status: "unknown", daysRemaining: null };
  }
  const expiryMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiryMs)) {
    return { status: "unknown", daysRemaining: null };
  }
  const diffMs = expiryMs - now;
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return { status: "expired", daysRemaining };
  }
  if (daysRemaining <= 14) {
    return { status: "expiring_soon", daysRemaining };
  }
  return { status: "healthy", daysRemaining };
}

export function CertificateExpiryBadge({
  certificate,
  serverTime = Date.now()
}: CertificateExpiryBadgeProps) {
  const computed = computeCertificateStatus(certificate.expiresAt, serverTime);
  const status = computed.status;
  const days = computed.daysRemaining;

  let tone: "success" | "warning" | "danger" | "neutral" = "neutral";
  let label = "Certificate status unknown";

  if (status === "healthy") {
    tone = "success";
    label = `Certificate valid (${days}d remaining)`;
  } else if (status === "expiring_soon") {
    tone = "warning";
    label = `Certificate expiring in ${days}d`;
  } else if (status === "expired") {
    tone = "danger";
    label = "Certificate expired";
  } else {
    tone = "neutral";
    label = "Certificate status unknown";
  }

  return (
    <div className="inline-flex items-center gap-2">
      <Badge tone={tone}>
        {status === "healthy" && <ShieldCheck className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />}
        {status === "expiring_soon" && <ShieldAlert className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />}
        {status === "expired" && <ShieldX className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />}
        {status === "unknown" && <HelpCircle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />}
        {label}
      </Badge>
      <a
        href="/docs/domain-verification"
        className="text-xs text-teal-700 underline hover:text-teal-900"
        target="_blank"
        rel="noopener noreferrer"
      >
        Remediation guidance
      </a>
    </div>
  );
}
