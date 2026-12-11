"use client";

import type { AnchorHTMLAttributes, ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";
import { sendListingEvent } from "@/components/listing-event-tracking";

export type ContactKind = "call" | "website" | "directions";

/**
 * A contact link on a listing. With a providerId and kind, each tap is also counted against that
 * listing in TreatmentLane's own database (no visitor details are stored), so we can tell a provider
 * how many calls, website visits and direction requests their listing sent them.
 */
export function TrackedContactLink({ children, onClick, providerId, kind, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode; providerId?: string; kind?: ContactKind }) {
  return <a {...props} onClick={(event) => {
    trackEvent("provider_contact_click");
    if (providerId && kind) sendListingEvent(providerId, kind);
    onClick?.(event);
  }}>{children}</a>;
}
