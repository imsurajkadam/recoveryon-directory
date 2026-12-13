"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";

export type ListingEventType = "impression" | "click" | "call" | "website" | "directions";

export function sendListingEvent(providerId: string, eventType: ListingEventType) {
  const body = JSON.stringify({ providerId, eventType });

  if (eventType !== "impression" && navigator.sendBeacon) {
    const queued = navigator.sendBeacon("/api/listing-events", new Blob([body], { type: "application/json" }));
    if (queued) return;
  }

  void fetch("/api/listing-events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

// Impressions are queued and sent together once the page is idle: one request per page view instead of
// one fetch per card during hydration, which kept the main thread and the database busy on every hub load.
const pendingImpressions = new Set<string>();
let flushScheduled = false;

function flushImpressions() {
  flushScheduled = false;
  const providerIds = [...pendingImpressions];
  pendingImpressions.clear();
  if (!providerIds.length) return;
  const body = JSON.stringify({ providerIds, eventType: "impression" });
  const queued = navigator.sendBeacon?.("/api/listing-events", new Blob([body], { type: "application/json" }));
  if (queued) return;
  void fetch("/api/listing-events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}

function queueImpression(providerId: string) {
  pendingImpressions.add(providerId);
  if (flushScheduled) return;
  flushScheduled = true;
  const idle = (window as typeof window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(flushImpressions, { timeout: 4000 }); else setTimeout(flushImpressions, 2000);
}

export function ListingImpression({ providerId }: { providerId: string }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    queueImpression(providerId);
  }, [providerId]);

  return null;
}

export function ListingCta({ providerId, href, children }: { providerId: string; href: string; children: ReactNode }) {
  return <Link className="provider-card-cta" href={href} prefetch={false} onClick={() => { sendListingEvent(providerId, "click"); trackEvent("provider_profile_open"); }}>{children}</Link>;
}
