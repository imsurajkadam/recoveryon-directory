import { isPriorityProviderPath } from "@/lib/provider-search-priority";
import type { Provider } from "@/lib/types";

export type ProviderSeoSignals = Pick<Provider,
  "name" | "organizationSlug" | "locationSlug" | "organizationLocationCount" |
  "city" | "state" | "description" | "address" | "phone" | "website" |
  "categories" | "levelsOfCare" | "treatmentTypes" | "therapies" | "insurance" |
  "sourceUrl" | "lastVerifiedAt" | "evidenceScore" | "verificationStatus"
>;

export function providerSeoPath(provider: Pick<ProviderSeoSignals, "organizationSlug" | "locationSlug" | "organizationLocationCount">) {
  return provider.organizationLocationCount > 1
    ? `/providers/${provider.organizationSlug}/${provider.locationSlug}`
    : `/providers/${provider.organizationSlug}`;
}

export function isDemandPriorityProvider(provider: Pick<ProviderSeoSignals, "organizationSlug" | "locationSlug" | "organizationLocationCount">) {
  return isPriorityProviderPath(providerSeoPath(provider));
}

export type IndexQualitySignals = {
  phone: string | null;
  hasCare: boolean;
  hasInsurance: boolean;
  verificationStatus: ProviderSeoSignals["verificationStatus"];
};

/**
 * Index quality gate, approved by the site owner on 2026-12-13 (RankLeaf P0, index ratio ~14%).
 * A listing page is indexable and in the sitemap only when it has a dialable phone, at least one
 * care type, and either named insurance or a verification label above "listed". Thinner listings
 * stay live and crawlable (follow) but noindex, and come back on their own as their data fills in.
 * Set PROVIDER_INDEX_GATE=off in Vercel to index every published listing again without a code change.
 * (An earlier, much stricter gate, 2026-10-24 to 2026-11-09, cut the sitemap to 461 URLs. This one
 * keeps roughly 60% of listings, measured on a 300-page sample.)
 */
export function meetsIndexQuality(signals: IndexQualitySignals) {
  if (process.env.PROVIDER_INDEX_GATE === "off") return true;
  const hasPhone = (signals.phone || "").replace(/\D/g, "").length >= 10;
  return hasPhone && signals.hasCare && (signals.hasInsurance || signals.verificationStatus !== "listed");
}

export function isProviderIndexable(provider: ProviderSeoSignals) {
  return meetsIndexQuality({
    phone: provider.phone,
    hasCare: provider.categories.length + provider.levelsOfCare.length + provider.treatmentTypes.length > 0,
    hasInsurance: provider.insurance.length > 0,
    verificationStatus: provider.verificationStatus,
  });
}

function truncateAtWord(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  const contentLength = Math.max(1, maxLength - 3);
  const slice = value.slice(0, contentLength + 1);
  const boundary = slice.lastIndexOf(" ");
  return `${slice.slice(0, boundary > contentLength * 0.65 ? boundary : contentLength).trim()}...`;
}

export function getProviderSeoTitle(provider: Pick<ProviderSeoSignals, "name" | "city" | "state" | "address" | "organizationLocationCount">) {
  const location = provider.organizationLocationCount > 1 && provider.address
    ? `${provider.address.split(",")[0]}, ${provider.city}, ${provider.state}`
    : `${provider.city}, ${provider.state}`;
  return fitSeoTitle(`${provider.name}: Services in ${location}`);
}

export function getOrganizationSeoTitle(name: string) {
  const suffix = " locations";
  return `${truncateAtWord(name.trim(), 60 - suffix.length)}${suffix}`;
}

export function fitSeoTitle(title: string) {
  return truncateAtWord(title.trim(), 60);
}

export function fitSeoDescription(description: string) {
  return truncateAtWord(description.trim(), 155);
}

export function getProviderSeoDescription(provider: ProviderSeoSignals) {
  const careType = provider.treatmentTypes[0] || provider.levelsOfCare[0] || provider.categories[0];
  const insurance = provider.insurance.slice(0, 2).join(" and ");
  const careCopy = careType ? ` lists ${careType}` : " has a published TreatmentLane profile";
  const insuranceCopy = insurance ? ` and insurance information including ${insurance}` : "";
  return fitSeoDescription(`${provider.name} in ${provider.city}, ${provider.state}${careCopy}${insuranceCopy}. Compare services, source evidence, and contact details.`);
}

type DuplicateSignals = { name: string; phone: string | null; address: string | null; city: string; state: string; locationSlug: string; evidenceScore: number };

/**
 * Same place listed twice: same name, same phone, same street number, same city and state.
 * Deliberately strict so two different programs that share a building are never merged.
 */
export function providerDuplicateKey(provider: DuplicateSignals) {
  const phone = (provider.phone || "").replace(/\D/g, "").slice(-10);
  const streetNumber = (provider.address || "").trim().match(/^\d+[a-z]?/i)?.[0]?.toLowerCase();
  if (phone.length !== 10 || !streetNumber) return null;
  const name = provider.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const place = `${provider.city}|${provider.state}`.toLowerCase();
  return `${name}|${phone}|${streetNumber}|${place}`;
}

/** The one listing of a duplicate group that stays canonical: richest data first, then the shortest, oldest-looking slug. */
export function primaryDuplicate<T extends DuplicateSignals>(group: T[]) {
  return [...group].sort((a, b) => b.evidenceScore - a.evidenceScore || a.locationSlug.length - b.locationSlug.length || a.locationSlug.localeCompare(b.locationSlug))[0];
}

/** Maps each non-primary duplicate (by locationSlug) to the primary it should canonicalize to. */
export function duplicateCanonicals<T extends DuplicateSignals>(providers: T[]) {
  const groups = new Map<string, T[]>();
  for (const provider of providers) {
    const key = providerDuplicateKey(provider);
    if (key) groups.set(key, [...(groups.get(key) || []), provider]);
  }
  const canonicalBySlug = new Map<string, T>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const primary = primaryDuplicate(group);
    for (const provider of group) if (provider !== primary) canonicalBySlug.set(provider.locationSlug, primary);
  }
  return canonicalBySlug;
}

/** Drops duplicate location pages (non-primary members of a duplicate group within one organization) from a sitemap list. */
export function withoutDuplicateLocations<T extends DuplicateSignals & { organizationSlug: string; organizationLocationCount: number }>(providers: T[]) {
  const byOrganization = new Map<string, T[]>();
  for (const provider of providers) {
    if (provider.organizationLocationCount > 1) byOrganization.set(provider.organizationSlug, [...(byOrganization.get(provider.organizationSlug) || []), provider]);
  }
  const duplicates = new Set<string>();
  for (const [organizationSlug, group] of byOrganization) {
    for (const locationSlug of duplicateCanonicals(group).keys()) duplicates.add(`${organizationSlug}/${locationSlug}`);
  }
  return providers.filter((provider) => !duplicates.has(`${provider.organizationSlug}/${provider.locationSlug}`));
}
