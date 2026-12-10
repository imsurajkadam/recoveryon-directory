import "server-only";

import { CITY_INDEX_MIN_LISTINGS, careSearchFilter, careTypeForText, careTypePillar, cityCarePath, cityCareTypes, cityPath, isIndexedCityCarePage, stateByCode, type CityCareType } from "@/lib/city-pages";
import { guidesForPillar, getLinkableGuides, rankRelated, type LinkableGuide } from "@/lib/internal-links";
import { getCitiesWithMinListings, getFilteredCityCounts, type CityCount, type FilteredCityCount } from "@/lib/providers";
import type { Provider } from "@/lib/types";

// Two-way links between guides and the directory (Dec 2026 growth plan, move 1):
//  - guides point readers to the city and care-type pages that match their topic,
//  - city, care-type and provider pages point to the guides that answer their visitors' questions.

export type DirectoryLink = { href: string; title: string; detail: string };

function unique<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(key(item)) && Boolean(seen.add(key(item))));
}

// One national list per care type (cached for an hour and shared with cities.xml), filtered in memory.
// Asking the database per state or per provider would multiply queries during builds.
const NATIONAL_CITY_LIMIT = 2000;
// In-flight and recent lookups are shared inside one server instance, so dozens of pages rendering at
// once (during a build) send one query per care type instead of one each.
const NATIONAL_CACHE_MS = 10 * 60 * 1000;
const nationalCache = new Map<string, { at: number; value: Promise<FilteredCityCount[]> }>();
export function nationalCityCounts(type: CityCareType): Promise<FilteredCityCount[]> {
  const hit = nationalCache.get(type.slug);
  if (hit && Date.now() - hit.at < NATIONAL_CACHE_MS) return hit.value;
  const value = getFilteredCityCounts(careSearchFilter(type), NATIONAL_CITY_LIMIT).catch(() => [] as FilteredCityCount[]);
  nationalCache.set(type.slug, { at: Date.now(), value });
  return value;
}

/** The largest indexable city pages for one care type, across the country or within a state. */
export async function topCityCareLinks(type: CityCareType, options: { state?: string; limit?: number; excludeCity?: string } = {}): Promise<DirectoryLink[]> {
  const limit = options.limit ?? 8;
  const counts = await nationalCityCounts(type);
  return counts
    .filter((item) => (!options.state || item.state === options.state) && item.city !== options.excludeCity && isIndexedCityCarePage(item.state, item.city, type.slug, item.count))
    .flatMap((item) => {
      const state = stateByCode(item.state);
      return state ? [{ href: cityCarePath(state, item.city, type.slug), title: `${type.label} in ${item.city}, ${state.code}`, detail: `${item.count.toLocaleString("en-US")} listings` }] : [];
    })
    .slice(0, limit);
}

let indexedCitiesCache: { at: number; value: Promise<CityCount[]> } | null = null;
function indexedCities(): Promise<CityCount[]> {
  if (indexedCitiesCache && Date.now() - indexedCitiesCache.at < NATIONAL_CACHE_MS) return indexedCitiesCache.value;
  const value = getCitiesWithMinListings(CITY_INDEX_MIN_LISTINGS).catch(() => [] as CityCount[]);
  indexedCitiesCache = { at: Date.now(), value };
  return value;
}

/** The largest indexable city pages overall. */
export async function topCityLinks(limit = 8, stateCode?: string): Promise<DirectoryLink[]> {
  const cities = await indexedCities();
  return cities
    .filter((item) => !stateCode || item.state === stateCode)
    .flatMap((item) => {
      const state = stateByCode(item.state);
      return state ? [{ href: cityPath(state, item.city), title: `Treatment in ${item.city}, ${state.code}`, detail: `${item.count.toLocaleString("en-US")} listings` }] : [];
    })
    .slice(0, limit);
}

/** Directory pages a guide should send readers to: matching city and care-type pages, or the biggest cities. */
export async function directoryLinksForGuide(slug: string, title: string): Promise<{ heading: string; intro: string; pillar?: DirectoryLink; links: DirectoryLink[] }> {
  const type = careTypeForText(`${slug} ${title}`);
  if (type) {
    const links = await topCityCareLinks(type, { limit: 8 });
    const pillarHref = careTypePillar[type.slug];
    return {
      heading: `Where can you compare ${type.label.toLowerCase()} near you?`,
      intro: `Browse ${type.label.toLowerCase()} by city, with insurance, services and contact details for each listing.`,
      pillar: pillarHref ? { href: pillarHref, title: `All ${type.label.toLowerCase()}`, detail: "Every state and city" } : undefined,
      links,
    };
  }
  return {
    heading: "Where can you compare treatment near you?",
    intro: "Browse published treatment listings by city, with insurance, services and contact details for each provider.",
    pillar: { href: "/locations", title: "All states and cities", detail: "Browse the full directory" },
    links: await topCityLinks(8),
  };
}

const PAYING_KEYWORDS = ["cost", "insurance", "cover", "pay"];
const CHOOSING_KEYWORDS = ["choose", "verify", "questions", "levels", "care"];

/** Guides for a city and care-type page: guides written for the care pillar, then cost and insurance guides. */
export async function guidesForCityCare(type: CityCareType, limit = 5): Promise<LinkableGuide[]> {
  const pillar = careTypePillar[type.slug] || "";
  const focused = await guidesForPillar(pillar, [type.short, type.singular, type.label], limit).catch(() => []);
  if (focused.length >= limit) return focused;
  const all = await getLinkableGuides().catch(() => []);
  const extra = rankRelated({ title: `${type.singular} ${type.short}`, extra: PAYING_KEYWORDS }, all, limit);
  return unique([...focused, ...extra], (guide) => guide.slug).slice(0, limit);
}

/** Guides for a city or state page: paying for treatment, Medicaid in that state, and choosing a provider. */
export async function guidesForPlace(stateName: string, limit = 5): Promise<LinkableGuide[]> {
  const all = await getLinkableGuides().catch(() => []);
  const medicaid = rankRelated({ title: `Medicaid rehab coverage ${stateName}`, extra: ["medicaid"] }, all, 2);
  const paying = rankRelated({ title: "how much does rehab cost insurance", extra: PAYING_KEYWORDS }, all, 3);
  const choosing = rankRelated({ title: "how to choose verify a treatment center", extra: CHOOSING_KEYWORDS }, all, 3);
  return unique([...medicaid, ...paying, ...choosing], (guide) => guide.slug).slice(0, limit);
}

/** Care types a provider offers, matched to city care types. */
export function providerCareTypes(provider: Pick<Provider, "categories" | "levelsOfCare" | "treatmentTypes">): CityCareType[] {
  const values = new Set([...provider.categories, ...provider.levelsOfCare, ...provider.treatmentTypes]);
  return cityCareTypes.filter((type) => (type.category && values.has(type.category)) || type.levels?.some((level) => values.has(level)));
}

/** Guides that answer questions a visitor to this provider is likely to have (its care types and insurance). */
export async function guidesForProvider(provider: Pick<Provider, "categories" | "levelsOfCare" | "treatmentTypes" | "insurance">, limit = 4): Promise<LinkableGuide[]> {
  const all = await getLinkableGuides().catch(() => []);
  const types = providerCareTypes(provider);
  const values = [...provider.categories, ...provider.levelsOfCare, ...provider.treatmentTypes].join(" ").toLowerCase();
  // Keep guides about a care type the provider does not offer (detox, sober living, residential) off its page.
  const offered = new Set(types.map((type) => type.slug));
  const fits = (guide: LinkableGuide) => {
    const text = `${guide.slug} ${guide.title}`.toLowerCase();
    if (/detox|withdrawal/.test(text) && !offered.has("detox")) return false;
    if (/sober[- ]living/.test(text) && !offered.has("sober-living")) return false;
    if (/residential|inpatient/.test(text) && !offered.has("residential") && !/outpatient/.test(text)) return false;
    return true;
  };
  const pool = all.filter(fits);
  const picks: LinkableGuide[] = [];
  for (const type of types.slice(0, 2)) {
    picks.push(...(await guidesForPillar(careTypePillar[type.slug] || "", [type.short, type.singular], 2).catch(() => [])).filter(fits));
  }
  if (!types.length && /outpatient/.test(values)) picks.push(...rankRelated({ title: "who is outpatient rehab right for outpatient cost" }, pool, 2));
  if (/mental health/.test(values)) picks.push(...rankRelated({ title: "integrated mental health and addiction care" }, pool, 1));
  const insurance = provider.insurance.map((item) => item.toLowerCase());
  if (insurance.some((item) => item.includes("medicaid"))) picks.push(...rankRelated({ title: "medicaid managed care rehab coverage", extra: ["medicaid"] }, pool, 1));
  if (insurance.some((item) => item.includes("medicare"))) picks.push(...rankRelated({ title: "does medicare cover addiction treatment", extra: ["medicare"] }, pool, 1));
  picks.push(...rankRelated({ title: "questions to ask a treatment center", extra: CHOOSING_KEYWORDS }, pool, 2));
  return unique(picks, (guide) => guide.slug).slice(0, limit);
}

/** Indexable city and care-type pages in a provider's own city, for every care type with enough listings there. */
export async function cityCareLinksForProvider(provider: Pick<Provider, "city" | "state">): Promise<DirectoryLink[]> {
  const state = stateByCode(provider.state);
  if (!state) return [];
  const results = await Promise.all(cityCareTypes.map(async (type) => {
    const counts = await nationalCityCounts(type);
    const match = counts.find((item) => item.state === state.code && item.city === provider.city);
    const count = match?.count ?? 0;
    return isIndexedCityCarePage(state.code, provider.city, type.slug, count) && count >= 3
      ? [{ href: cityCarePath(state, provider.city, type.slug), title: `${type.label} in ${provider.city}`, detail: `${count.toLocaleString("en-US")} ${type.short} listings` }]
      : [];
  }));
  return results.flat();
}

