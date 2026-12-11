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

export function ListingImpression({ providerId }: { providerId: string }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    sendListingEvent(providerId, "impression");
  }, [providerId]);

  return null;
}

export function ListingCta({ providerId, href, children }: { providerId: string; href: string; children: ReactNode }) {
  return <Link className="provider-card-cta" href={href} prefetch={false} onClick={() => { sendListingEvent(providerId, "click"); trackEvent("provider_profile_open"); }}>{children}</Link>;
}
