import "server-only";
import { isSourceImage, rankImages } from "@/lib/images";

import { stableCache } from "@/lib/stable-cache";
import { cache } from "react";
import { getDatabase } from "@/lib/db";
import { brandImageUrl } from "@/lib/site";
import type { Provider } from "@/lib/types";

// Optional fields are left out of listingColumns (listing cards never show them) or nearbyColumns (nearby links
// show only the name, place and care type).
type ProviderRow = {
  id: string; name: string; slug: string; organization_slug: string; location_slug: string;
  description?: string | null; address?: string | null;
  city: string; state: string; postal_code?: string | null; phone?: string | null; website?: string | null;
  categories: string[] | null; levels_of_care: string[] | null; insurance?: string[] | null;
  insurance_details?: string | null; treatment_types: string[] | null; therapies?: string[] | null;
  amenities?: string[] | null; specialties?: string[] | null; featured_image_url?: string | null; image_urls?: string[] | null;
  price_range?: string | null; treatment_duration?: string | null; source_rating_value?: number | string | null; source_rating_count?: number | null;
  license_summary?: string | null; accreditation?: string[] | null; last_verified_at?: string | null;
  source_url?: string | null; updated_at?: string; evidence_score?: number;
  verification_status?: Provider["verificationStatus"]; is_sponsored?: boolean;
  organization_location_count: number | string;
  latitude?: number | string | null; longitude?: number | string | null;
  /** SAMHSA service codes for high-confidence matches (see reportedCodesColumn); absent from nearby-link rows. */
  reported_codes?: string | null;
};

/**
 * Facility-reported accreditation and licensing codes from the matched SAMHSA record, read in the same query
 * as the listing. Only the short code string leaves the database (source_data itself is large), and only for
 * high-confidence or SAMHSA-only matches. This used to be a second query after every listing lookup: over
 * 160,000 extra round trips, each with its own column description and protocol overhead.
 */
const reportedCodesColumn = `case when source_data->'masterRows'->0->>'Match Confidence' in ('high', 'unique_samhsa')
    then source_data->'masterRows'->0->>'Samhsa Service Codes Named' end as reported_codes`;

/**
 * How long provider data stays cached (seconds): 30 days. Listings change rarely, almost all page loads
 * come from search crawlers, and the Supabase free plan allows 5 GB of egress a month (the budget is under
 * 3 GB), so cached data is what keeps the site inside it. stableCache keys each cache by its name and version
 * only, so the caches survive every deployment: bump a function's version ("-v3" to "-v4") when its query or
 * returned shape changes. To show a listing change sooner, run `vercel cache invalidate --tag providers`.
 */
export const PROVIDER_DATA_CACHE_SECONDS = 2592000;

const providerColumns = `id, name, slug, organization_slug, location_slug, description, address, city, state, postal_code, phone, website,
  categories, levels_of_care, insurance, license_summary, accreditation, last_verified_at,
  verification_status, is_sponsored, source_url, updated_at, featured_image_url, image_urls, treatment_types,
  therapies, amenities, specialties, insurance_details, price_range, treatment_duration, source_rating_value, source_rating_count,
  evidence_score, latitude, longitude, ${reportedCodesColumn},
  (select count(*) from providers organization_locations
    where organization_locations.organization_slug = providers.organization_slug
      and organization_locations.publication_status = 'published')::int as organization_location_count`;

/**
 * Only what listing cards, nearby-provider links and the near-me widget show. Measured on 500 Los Angeles
 * listings, a full row is about 1.8 KB as text (description, therapies, amenities, specialties, insurance
 * details, image lists) and this is about 0.9 KB. Search, city and state lists read tens of thousands of rows a
 * day, so the full row was most of the Supabase egress. The description is cut to what the card's three clamped
 * lines can show.
 */
const listingColumns = `id, name, slug, organization_slug, location_slug,
  case when length(description) > 320 then left(description, 317) || '...' else description end as description,
  address, city, state, postal_code, phone,
  categories, levels_of_care, insurance, accreditation, last_verified_at,
  verification_status, is_sponsored, updated_at, featured_image_url, treatment_types,
  source_rating_value, source_rating_count, evidence_score, ${reportedCodesColumn},
  (select count(*) from providers organization_locations
    where organization_locations.organization_slug = providers.organization_slug
      and organization_locations.publication_status = 'published')::int as organization_location_count`;

/**
 * Only what the "Other providers near ..." links on a listing page show: the name, the link, the place and the
 * first care type. These lists (top 7 in a city, top 13 in a state) are read once per city and state, and a
 * full listing card row is about five times larger than these fields.
 */
const nearbyColumns = `id, name, slug, organization_slug, location_slug, city, state,
  categories, levels_of_care, treatment_types,
  (select count(*) from providers organization_locations
    where organization_locations.organization_slug = providers.organization_slug
      and organization_locations.publication_status = 'published')::int as organization_location_count`;

const listingPlaceholderPath = "/images/treatmentlane-listing-placeholder.webp";
const listingPlaceholderUrl = brandImageUrl("treatmentlane-listing-placeholder.webp");

function normalizeProviderImageUrl(value: string | null) {
  if (!value) return null;
  if (value.startsWith("/")) return value;
  try {
    const url = new URL(value);
    if ((url.hostname === "treatmentlane.com" || url.hostname === "www.treatmentlane.com") && url.pathname === listingPlaceholderPath) {
      return listingPlaceholderUrl;
    }
    if (url.hostname === "images.treatmentlane.com") return url.toString();
    if (isSourceImage(url.toString())) return url.toString();
  } catch {
    return null;
  }
  return null;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeStreetAddress(address: string | null, city: string, state: string, postalCode: string | null) {
  if (!address) return null;
  let value = address.trim().replace(/,?\s*(?:United States|USA)\s*$/i, "").trim();
  const locationParts = [city, state, postalCode].filter(Boolean).map((part) => escapeRegExp(String(part)));
  if (locationParts.length >= 2) {
    const suffix = new RegExp(`,?\\s*${locationParts.join("(?:,|\\s)+")}\\s*$`, "i");
    value = value.replace(suffix, "").replace(/,\s*$/, "").trim();
  }
  return value || null;
}

function cleanSourceDetail(value: string | null) {
  if (!value) return null;
  const copiedCallToAction = /\b(fill out|submit (?:the|our)|contact us|call us|reach out|our admissions|our secure form|we will|we'll|your information is private)\b/i;
  return copiedCallToAction.test(value) ? null : value;
}

const samhsaAccreditationCodes: Record<string, string> = {
  JC: "The Joint Commission", CARF: "CARF International", COA: "Council on Accreditation",
  NCQA: "National Committee for Quality Assurance", HFAP: "Healthcare Facilities Accreditation Program",
};
const samhsaLicensingCodes: Record<string, string> = {
  STDH: "State department of health", STMH: "State mental health department", HLA: "Hospital licensing authority",
};

function reportedCredentials(codesValue: string | null | undefined) {
  if (!codesValue) return { reportedAccreditation: [], reportedLicensing: [] };
  const codes = new Set(String(codesValue).split(/[;|]/).map((code) => code.trim()));
  return {
    reportedAccreditation: Object.entries(samhsaAccreditationCodes).filter(([code]) => codes.has(code)).map(([, label]) => label),
    reportedLicensing: Object.entries(samhsaLicensingCodes).filter(([code]) => codes.has(code)).map(([, label]) => label),
  };
}

// Rows can leave out columns (nearby links read only a few, and other organization locations skip the long
// fields), so every field falls back to an empty value.
function toProvider(row: ProviderRow): Provider {
  const { reportedAccreditation, reportedLicensing } = reportedCredentials(row.reported_codes);
  return {
    id: row.id, name: row.name, slug: row.slug, organizationSlug: row.organization_slug, locationSlug: row.location_slug,
    organizationLocationCount: Number(row.organization_location_count || 1),
    description: row.description ?? null, address: normalizeStreetAddress(row.address ?? null, row.city, row.state, row.postal_code ?? null),
    city: row.city, state: row.state, postalCode: row.postal_code ?? null, phone: row.phone ?? null, website: row.website ?? null,
    categories: row.categories || [], levelsOfCare: row.levels_of_care || [], insurance: row.insurance || [],
    insuranceDetails: cleanSourceDetail(row.insurance_details ?? null), treatmentTypes: row.treatment_types || [], therapies: row.therapies || [],
    amenities: row.amenities || [], specialties: row.specialties || [], featuredImageUrl: normalizeProviderImageUrl(row.featured_image_url ?? null),
    imageUrls: rankImages((row.image_urls || []).map((image) => normalizeProviderImageUrl(image)).filter((image): image is string => Boolean(image))), priceRange: row.price_range ?? null, treatmentDuration: row.treatment_duration ?? null,
    sourceRatingValue: row.source_rating_value === null || row.source_rating_value === undefined ? null : Number(row.source_rating_value), sourceRatingCount: row.source_rating_count ?? null,
    licenseSummary: row.license_summary ?? null, accreditation: row.accreditation || [], reportedAccreditation, reportedLicensing, sourceUrl: row.source_url ?? null, lastVerifiedAt: row.last_verified_at ?? null,
    updatedAt: row.updated_at ?? "", evidenceScore: row.evidence_score ?? 0, verificationStatus: row.verification_status ?? "listed",
    isSponsored: Boolean(row.is_sponsored),
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
  };
}

export type ProviderSort = "recommended" | "recently-verified" | "most-reviewed" | "highest-rated" | "alphabetical";

export type ProviderSearch = {
  keyword?: string; location?: string; category?: string; state?: string; insurance?: string; level?: string; specialty?: string;
  sort?: ProviderSort; page?: number; pageSize?: number;
  verified?: boolean;
  city?: string; levels?: string[];
  /** Only the total is needed: skip reading listing rows (providers comes back empty). */
  countOnly?: boolean;
};
export type ProviderSearchResult = { providers: Provider[]; total: number; page: number; totalPages: number };

const orderBy: Record<ProviderSort, string> = {
  recommended: `is_sponsored desc,
    (evidence_score + case verification_status
      when 'independently-reviewed' then 20
      when 'provider-confirmed' then 15
      when 'data-verified' then 10
      else 0 end) desc,
    case
      when source_rating_value between 0 and 5 and source_rating_count > 0 then
        (source_rating_count::numeric / (source_rating_count + 25)) * source_rating_value
        + (25::numeric / (source_rating_count + 25)) * 4.0
      else 0 end desc,
    source_rating_count desc nulls last, name, city, id`,
  "recently-verified": "is_sponsored desc, last_verified_at desc nulls last, evidence_score desc, name, city, id",
  "most-reviewed": "is_sponsored desc, source_rating_count desc nulls last, source_rating_value desc nulls last, evidence_score desc, name, city, id",
  "highest-rated": "is_sponsored desc, source_rating_value desc nulls last, source_rating_count desc nulls last, evidence_score desc, name, city, id",
  alphabetical: "is_sponsored desc, name, city, id",
};

export function providerPath(provider: Pick<Provider, "organizationSlug" | "locationSlug" | "organizationLocationCount">) {
  return provider.organizationLocationCount > 1
    ? `/providers/${provider.organizationSlug}/${provider.locationSlug}`
    : `/providers/${provider.organizationSlug}`;
}

// Directory, city, state, care and insurance pages read ?page= and so render on every request. Caching every
// search behind them, free-text ones included (crawlers follow the same search links again and again), stops
// each crawler visit from querying the database.
const searchProvidersCached = stableCache(
  async (input: ProviderSearch): Promise<ProviderSearchResult> => runProviderSearch(input),
  ["provider-search-v1"],
  { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] },
);

export async function searchProviders(input: ProviderSearch = {}): Promise<ProviderSearchResult> {
  // ilike ignores case, so the same words in any case share one cache entry.
  const normalize = (value: string | undefined) => value?.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 80) || undefined;
  return searchProvidersCached({ ...input, keyword: normalize(input.keyword), location: normalize(input.location) });
}

async function runProviderSearch(input: ProviderSearch = {}): Promise<ProviderSearchResult> {
  const sql = getDatabase();
  const pageSize = Math.min(Math.max(input.pageSize || 24, 1), 100);
  const requestedPage = Math.max(input.page || 1, 1);
  const sort = input.sort && input.sort in orderBy ? input.sort : "recommended";
  if (!sql) return { providers: [], total: 0, page: 1, totalPages: 0 };
  const clauses = ["publication_status = 'published'"];
  const params: (string | number)[] = [];
  const add = (value: string | number) => { params.push(value); return `$${params.length}`; };
  if (input.keyword?.trim()) {
    const term = add(`%${input.keyword.trim()}%`);
    clauses.push(`(name ilike ${term} or description ilike ${term} or array_to_string(categories, ' ') ilike ${term} or array_to_string(levels_of_care, ' ') ilike ${term} or array_to_string(treatment_types, ' ') ilike ${term} or array_to_string(therapies, ' ') ilike ${term} or array_to_string(specialties, ' ') ilike ${term})`);
  }
  if (input.location?.trim()) {
    const term = add(`%${input.location.trim()}%`);
    clauses.push(`concat_ws(' ', address, city, state, postal_code) ilike ${term}`);
  }
  if (input.category?.trim()) clauses.push(`${add(input.category.trim())} = any(categories)`);
  if (input.state?.trim()) clauses.push(`state = ${add(input.state.trim().toUpperCase())}`);
  if (input.insurance?.trim()) clauses.push(`${add(input.insurance.trim())} = any(insurance)`);
  if (input.level?.trim()) {
    const level = add(input.level.trim());
    clauses.push(`(${level} = any(levels_of_care) or ${level} = any(treatment_types))`);
  }
  if (input.specialty?.trim()) clauses.push(`${add(input.specialty.trim())} = any(specialties)`);
  if (input.verified) clauses.push(`verification_status = 'provider-confirmed'`);
  if (input.city?.trim()) clauses.push(`city = ${add(input.city.trim())}`);
  if (input.levels?.length) {
    const levelClauses = input.levels.map((level) => { const ref = add(level); return `(${ref} = any(levels_of_care) or ${ref} = any(treatment_types))`; });
    clauses.push(`(${levelClauses.join(" or ")})`);
  }
  const where = clauses.join(" and ");
  try {
    const countRows = await sql.unsafe(`select count(*)::int as count from providers where ${where}`, params);
    const total = Number(countRows[0]?.count || 0);
    const totalPages = total ? Math.ceil(total / pageSize) : 0;
    const page = totalPages ? Math.min(requestedPage, totalPages) : 1;
    if (input.countOnly || !total) return { providers: [], total, page, totalPages };
    const rows = await sql.unsafe(
      `select ${listingColumns} from providers where ${where}
       order by ${orderBy[sort]} limit $${params.length + 1} offset $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    return { providers: (rows as unknown as ProviderRow[]).map(toProvider), total, page, totalPages };
  } catch (error) {
    console.error("Provider search failed", error);
    throw error;
  }
}

export type NearbyFilter = { category?: string; levels?: string[] };

/**
 * Published listings nearest to a point (miles), using stored latitude/longitude. The near-me widget asks for
 * this on every page view (from the browser's or the visitor's IP location), so the point is rounded to 0.05
 * degrees (about 3 miles) and each rounded point is cached: nearby visitors share one database read.
 */
export async function searchNearestProviders(lat: number, lng: number, filter: NearbyFilter, limit = 6): Promise<Array<Provider & { distanceMiles: number }>> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const round = (value: number) => Math.round(value * 20) / 20;
  return searchNearestProvidersCached(round(lat), round(lng), { category: filter.category, levels: filter.levels }, limit);
}

const searchNearestProvidersCached = stableCache(
  async (lat: number, lng: number, filter: NearbyFilter, limit: number) => runNearestProviderSearch(lat, lng, filter, limit),
  ["nearest-providers-v1"],
  { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] },
);

async function runNearestProviderSearch(lat: number, lng: number, filter: NearbyFilter, limit: number): Promise<Array<Provider & { distanceMiles: number }>> {
  const sql = getDatabase();
  if (!sql || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const clauses = ["publication_status = 'published'", "latitude is not null", "longitude is not null"];
  const params: (string | number)[] = [lat, lng];
  const add = (value: string | number) => { params.push(value); return `$${params.length}`; };
  if (filter.category) clauses.push(`${add(filter.category)} = any(categories)`);
  if (filter.levels?.length) clauses.push(`(${filter.levels.map((level) => { const ref = add(level); return `${ref} = any(levels_of_care) or ${ref} = any(treatment_types)`; }).join(" or ")})`);
  const distance = `(3958.8 * 2 * asin(sqrt(power(sin(radians(latitude - $1) / 2), 2) + cos(radians($1)) * cos(radians(latitude)) * power(sin(radians(longitude - $2) / 2), 2))))`;
  const run = async (boxDegrees: number | null) => {
    const box = boxDegrees ? ` and latitude between $1 - ${boxDegrees} and $1 + ${boxDegrees} and longitude between $2 - ${boxDegrees * 1.5} and $2 + ${boxDegrees * 1.5}` : "";
    const rows = await sql.unsafe(
      `select ${listingColumns}, ${distance} as distance_miles from providers where ${clauses.join(" and ")}${box}
       order by distance_miles limit $${params.length + 1}`,
      [...params, limit],
    );
    return rows.map((row) => ({ ...toProvider(row as unknown as ProviderRow), distanceMiles: Number(row.distance_miles) }));
  };
  try {
    const near = await run(2);
    return near.length ? near : await run(null);
  } catch (error) { console.error("Nearest provider search failed", error); throw error; }
}

/** Center point for a US ZIP code, taken from listings in that ZIP. */
export async function getZipCenter(zip: string): Promise<{ lat: number; lng: number; city: string; state: string } | null> {
  if (!/^\d{5}$/.test(zip)) return null;
  try { return await getZipCenterCached(zip); } catch (error) { console.error("ZIP center lookup failed", error); return null; }
}

const getZipCenterCached = stableCache(async (zip: string): Promise<{ lat: number; lng: number; city: string; state: string } | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  // Errors are thrown, not returned as null, so a failed lookup is never cached.
  const rows = await sql`select avg(latitude) as lat, avg(longitude) as lng, min(city) as city, min(state) as state
    from providers where publication_status = 'published' and left(postal_code, 5) = ${zip} and latitude is not null`;
  const row = rows[0];
  return row?.lat ? { lat: Number(row.lat), lng: Number(row.lng), city: String(row.city), state: String(row.state) } : null;
}, ["zip-center-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

const getProviderByLegacySlugCached = stableCache(async (slug: string): Promise<Provider | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const rows = await sql.unsafe(`select ${providerColumns} from providers where slug = $1 and publication_status = 'published' limit 1`, [slug]);
    return rows[0] ? toProvider(rows[0] as unknown as ProviderRow) : null;
  } catch (error) { console.error("Legacy provider lookup failed", error); throw error; }
}, ["provider-by-legacy-slug-v3"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getProviderByLegacySlug = cache(getProviderByLegacySlugCached);

export type LegacySlugTarget = Pick<Provider, "organizationSlug" | "locationSlug" | "organizationLocationCount">;

// The organization page only needs to know where an old listing slug now lives, to redirect it. Reading the
// whole row for that, on every one of 33,000+ provider pages, repeated the row the page reads anyway.
const getLegacySlugTargetCached = stableCache(async (slug: string): Promise<LegacySlugTarget | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const rows = await sql`select organization_slug, location_slug,
        (select count(*) from providers organization_locations
          where organization_locations.organization_slug = providers.organization_slug
            and organization_locations.publication_status = 'published')::int as organization_location_count
      from providers where slug = ${slug} and publication_status = 'published' limit 1`;
    const row = rows[0];
    return row ? {
      organizationSlug: String(row.organization_slug),
      locationSlug: String(row.location_slug),
      organizationLocationCount: Number(row.organization_location_count || 1),
    } : null;
  } catch (error) { console.error("Legacy slug lookup failed", error); throw error; }
}, ["legacy-slug-target-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getLegacySlugTarget = cache(getLegacySlugTargetCached);

const getProviderByCanonicalPathCached = stableCache(async (organizationSlug: string, locationSlug: string): Promise<Provider | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const rows = await sql.unsafe(
      `select ${providerColumns} from providers
       where organization_slug = $1 and location_slug = $2 and publication_status = 'published' limit 1`,
      [organizationSlug, locationSlug],
    );
    return rows[0] ? toProvider(rows[0] as unknown as ProviderRow) : null;
  } catch (error) { console.error("Provider lookup failed", error); throw error; }
}, ["provider-by-canonical-path-v3"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getProviderByCanonicalPath = cache(getProviderByCanonicalPathCached);

/**
 * Every published location of an organization. A single-location organization page shows its one listing in
 * full, so that row has every column. When there are several locations, each location's own page reads its
 * full row by path, and this list only feeds the organization page (listing cards, combined care, insurance and
 * therapies, the website) and the "other locations" links, so the long fields (full description, photo list,
 * amenities, specialties, insurance notes, licensing text, source link, price, duration, map position) are left
 * out. Callers never read those fields from a multi-location list. The count is worked out once, not per row.
 * The cache key is unchanged on purpose: entries cached before this change hold the full rows, which callers
 * handle the same way, and a new key would read every organization from the database again.
 */
const getProvidersByOrganizationSlugCached = stableCache(async (organizationSlug: string): Promise<Provider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  const full = (column: string) => `case when org.n = 1 then ${column} end as ${column}`;
  try {
    const rows = await sql.unsafe(
      `with org as (
         select count(*)::int as n from providers where organization_slug = $1 and publication_status = 'published'
       )
       select id, name, slug, organization_slug, location_slug,
         case when org.n = 1 or length(description) <= 320 then description else left(description, 317) || '...' end as description,
         address, city, state, postal_code, phone, website, categories, levels_of_care, insurance, ${full("license_summary")},
         accreditation, last_verified_at, verification_status, is_sponsored, ${full("source_url")}, updated_at,
         featured_image_url, ${full("image_urls")}, treatment_types, therapies, ${full("amenities")}, ${full("specialties")},
         ${full("insurance_details")}, ${full("price_range")}, ${full("treatment_duration")}, source_rating_value,
         source_rating_count, evidence_score, ${full("latitude")}, ${full("longitude")}, ${reportedCodesColumn},
         org.n as organization_location_count
       from providers, org
       where organization_slug = $1 and publication_status = 'published'
       order by ${orderBy.recommended}`,
      [organizationSlug],
    );
    return (rows as unknown as ProviderRow[]).map(toProvider);
  } catch (error) { console.error("Organization provider lookup failed", error); throw error; }
}, ["providers-by-organization-slug-v3"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getProvidersByOrganizationSlug = cache(getProvidersByOrganizationSlugCached);

// Up to 6 other published providers in the same city. When fewer than 3
// share the city, fill the list from the same state. Never includes the
// provider itself. Returns an empty list when nothing else is published.
// The top listings in a city and in a state, cached once and shared by every provider page there. Fetching a
// separate "nearby" list for each of 33,000+ pages read the same rows from the database again and again.
// Both read only nearbyColumns. The cache keys are unchanged on purpose: older entries hold full listing rows,
// which the nearby links read the same way, and a new key would read every city and state again.
const getTopCityProvidersCached = stableCache(async (city: string, state: string): Promise<Provider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql.unsafe(
      `select ${nearbyColumns} from providers
       where publication_status = 'published' and state = $1 and city = $2
       order by ${orderBy.recommended} limit 7`,
      [state, city],
    );
    return (rows as unknown as ProviderRow[]).map(toProvider);
  } catch (error) { console.error("City top provider lookup failed", error); throw error; }
}, ["top-city-providers-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

const getTopStateProvidersCached = stableCache(async (state: string): Promise<Provider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql.unsafe(
      `select ${nearbyColumns} from providers
       where publication_status = 'published' and state = $1
       order by ${orderBy.recommended} limit 13`,
      [state],
    );
    return (rows as unknown as ProviderRow[]).map(toProvider);
  } catch (error) { console.error("State top provider lookup failed", error); throw error; }
}, ["top-state-providers-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

/** Up to six other listings in the same city, topped up from the same state when the city has fewer than three. */
async function getNearbyProvidersShared(providerId: string, city: string, state: string): Promise<Provider[]> {
  const nearby = (await getTopCityProvidersCached(city, state)).filter((provider) => provider.id !== providerId).slice(0, 6);
  if (nearby.length >= 3) return nearby;
  const seen = new Set(nearby.map((provider) => provider.id));
  for (const provider of await getTopStateProvidersCached(state)) {
    if (nearby.length >= 6) break;
    if (provider.id !== providerId && !seen.has(provider.id)) { seen.add(provider.id); nearby.push(provider); }
  }
  return nearby;
}
export const getNearbyProviders = cache(getNearbyProvidersShared);

export type StateCityCount = { city: string; count: number };

const getStateTopCitiesCached = stableCache(async (stateCode: string): Promise<StateCityCount[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql`select city, count(*)::int as count
      from providers
      where publication_status = 'published' and state = ${stateCode}
      group by city order by count desc, city limit 8`;
    return rows.map((row) => ({ city: String(row.city), count: Number(row.count) }));
  } catch (error) { console.error("State city lookup failed", error); throw error; }
}, ["state-top-cities"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getStateTopCities = cache(getStateTopCitiesCached);

export type StateCity = { city: string; count: number };

const getStateCitiesCached = stableCache(async (stateCode: string): Promise<StateCity[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql`select city, count(*)::int as count
      from providers
      where publication_status = 'published' and state = ${stateCode} and city is not null and city <> ''
      group by city order by count desc, city`;
    return rows.map((row) => ({ city: String(row.city), count: Number(row.count) }));
  } catch (error) { console.error("State cities lookup failed", error); throw error; }
}, ["state-cities"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getStateCities = cache(getStateCitiesCached);

export type FilteredCityCount = { state: string; city: string; count: number };
export type CityCountFilter = { state?: string; insurance?: string; category?: string; levels?: string[] };

/** Cities ranked by how many published listings match a filter (state, insurance, care category or levels). */
const getFilteredCityCountsCached = stableCache(async (filter: CityCountFilter, limit: number): Promise<FilteredCityCount[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  const clauses = ["publication_status = 'published'", "city is not null", "city <> ''"];
  const params: (string | number)[] = [];
  const add = (value: string | number) => { params.push(value); return `$${params.length}`; };
  if (filter.state) clauses.push(`state = ${add(filter.state)}`);
  if (filter.insurance) clauses.push(`${add(filter.insurance)} = any(insurance)`);
  if (filter.category) clauses.push(`${add(filter.category)} = any(categories)`);
  if (filter.levels?.length) clauses.push(`(${filter.levels.map((level) => { const ref = add(level); return `${ref} = any(levels_of_care) or ${ref} = any(treatment_types)`; }).join(" or ")})`);
  try {
    const rows = await sql.unsafe(
      `select state, city, count(*)::int as count from providers where ${clauses.join(" and ")}
       group by state, city order by count desc, city limit $${params.length + 1}`,
      [...params, limit],
    );
    return rows.map((row) => ({ state: String(row.state), city: String(row.city), count: Number(row.count) }));
  } catch (error) { console.error("Filtered city count lookup failed", error); throw error; }
}, ["filtered-city-counts"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getFilteredCityCounts = cache(getFilteredCityCountsCached);

export type CityCount = { state: string; city: string; count: number; updatedAt: string };

const getCitiesWithMinListingsCached = stableCache(async (minListings: number): Promise<CityCount[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql`select state, city, count(*)::int as count, max(updated_at) as updated_at
      from providers
      where publication_status = 'published' and city is not null and city <> ''
      group by state, city having count(*) >= ${minListings}
      order by count desc`;
    return rows.map((row) => ({ state: String(row.state), city: String(row.city), count: Number(row.count), updatedAt: new Date(row.updated_at).toISOString().slice(0, 10) }));
  } catch (error) { console.error("City list lookup failed", error); throw error; }
}, ["cities-with-min-listings"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getCitiesWithMinListings = cache(getCitiesWithMinListingsCached);

const getLatestProviderUpdateCached = stableCache(async (): Promise<string | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const rows = await sql`select max(updated_at) as updated_at from providers where publication_status = 'published'`;
    return rows[0]?.updated_at ? new Date(rows[0].updated_at).toISOString().slice(0, 10) : null;
  } catch (error) { console.error("Latest provider update lookup failed", error); return null; }
}, ["latest-provider-update"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getLatestProviderUpdate = cache(getLatestProviderUpdateCached);


export type StateCategoryCount = { category: string; count: number };

const getStateCategoryCountsCached = stableCache(async (stateCode: string): Promise<StateCategoryCount[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql`select value as category, count(*)::int as count
      from providers cross join lateral unnest(categories) value
      where publication_status = 'published' and state = ${stateCode}
      group by value order by count desc, value`;
    return rows.map((row) => ({ category: String(row.category), count: Number(row.count) }));
  } catch (error) { console.error("State category lookup failed", error); throw error; }
}, ["state-category-counts"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getStateCategoryCounts = cache(getStateCategoryCountsCached);

export async function hasPublishedProviders(filter: { state?: string; category?: string }) {
  return (await searchProviders({ ...filter, pageSize: 1, countOnly: true })).total > 0;
}

const getDirectoryFacetsCached = stableCache(async () => {
  const sql = getDatabase();
  const empty = { states: [] as string[], categories: [] as string[], insurance: [] as string[], levels: [] as string[], specialties: [] as string[] };
  if (!sql) return empty;
  try {
    const [stateRows, categoryRows, insuranceRows, levelRows, specialtyRows] = await Promise.all([
      sql`select distinct state from providers where publication_status = 'published' order by state`,
      sql`select distinct unnest(categories) as category from providers where publication_status = 'published' order by category`,
      sql`select value from providers cross join lateral unnest(insurance) value where publication_status = 'published' group by value order by count(*) desc, value limit 40`,
      sql`select value from providers cross join lateral unnest(coalesce(levels_of_care, '{}') || coalesce(treatment_types, '{}')) value where publication_status = 'published' group by value order by count(*) desc, value limit 40`,
      sql`select value from providers cross join lateral unnest(specialties) value where publication_status = 'published' group by value order by count(*) desc, value limit 40`,
    ]);
    return {
      states: stateRows.map((row) => String(row.state)),
      categories: categoryRows.map((row) => String(row.category)),
      insurance: insuranceRows.map((row) => String(row.value)),
      levels: levelRows.map((row) => String(row.value)),
      specialties: specialtyRows.map((row) => String(row.value)),
    };
  } catch (error) { console.error("Directory facet lookup failed", error); throw error; }
}, ["directory-facets"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getDirectoryFacets = cache(getDirectoryFacetsCached);

/** Only what the provider sitemaps need: the URL, its date, the verified split and the duplicate check. */
export type SitemapProvider = Pick<Provider,
  "name" | "organizationSlug" | "locationSlug" | "organizationLocationCount" | "city" | "state" |
  "address" | "phone" | "evidenceScore" | "verificationStatus" | "updatedAt"
>;

// The provider sitemaps list every published listing, so building them reads ~33,000 rows. The rows are
// cached in chunks for 30 days (each chunk stays well under the data cache's per-entry size limit), so daily
// sitemap rebuilds and every deployment reuse them instead of reading the whole table from the database again.
const SITEMAP_CHUNK_SIZE = 2500;

const getSitemapProviderCountCached = stableCache(async (): Promise<number> => {
  const sql = getDatabase();
  if (!sql) return 0;
  const rows = await sql`select count(*)::int as count from providers
    where publication_status = 'published' and organization_slug is not null and location_slug is not null`;
  return Number(rows[0]?.count || 0);
}, ["sitemap-provider-count-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

const getSitemapProviderChunkCached = stableCache(async (chunk: number): Promise<SitemapProvider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql`select p.name, p.organization_slug, p.location_slug, p.address, p.city, p.state, p.phone,
        p.updated_at, p.evidence_score, p.verification_status,
        coalesce(org_counts.cnt, 1)::int as organization_location_count
      from providers p
      left join (
        select organization_slug, count(*)::int as cnt
        from providers
        where publication_status = 'published' and organization_slug is not null
        group by organization_slug
      ) org_counts on org_counts.organization_slug = p.organization_slug
      where p.publication_status = 'published'
        and p.organization_slug is not null and p.location_slug is not null
      order by p.organization_slug, p.location_slug, p.id
      limit ${SITEMAP_CHUNK_SIZE} offset ${chunk * SITEMAP_CHUNK_SIZE}`;
    return rows.map((row) => ({
      name: String(row.name),
      organizationSlug: String(row.organization_slug),
      locationSlug: String(row.location_slug),
      organizationLocationCount: Number(row.organization_location_count || 1),
      city: String(row.city),
      state: String(row.state),
      address: row.address ? String(row.address) : null,
      phone: row.phone ? String(row.phone) : null,
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : new Date(String(row.updated_at)).toISOString(),
      evidenceScore: Number(row.evidence_score || 0),
      verificationStatus: String(row.verification_status) as Provider["verificationStatus"],
    } satisfies SitemapProvider));
  } catch (error) { console.error("Sitemap provider lookup failed", error); throw error; }
}, ["sitemap-provider-chunk-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

export async function getSitemapProviders(): Promise<SitemapProvider[]> {
  const total = await getSitemapProviderCountCached();
  const chunks = Math.ceil(total / SITEMAP_CHUNK_SIZE);
  const parts: SitemapProvider[][] = [];
  for (let chunk = 0; chunk < chunks; chunk += 1) parts.push(await getSitemapProviderChunkCached(chunk));
  return parts.flat();
}

export type DirectoryOverview = { total: number; verified: number; cities: number; byState: Record<string, number>; byCategory: Record<string, number> };

const getDirectoryOverviewCached = stableCache(async (): Promise<DirectoryOverview> => {
  const empty: DirectoryOverview = { total: 0, verified: 0, cities: 0, byState: {}, byCategory: {} };
  const sql = getDatabase();
  if (!sql) return empty;
  try {
    const [stateRows, categoryRows, totals] = await Promise.all([
      sql`select state, count(*)::int as count from providers where publication_status = 'published' group by state`,
      sql`select value as category, count(*)::int as count from providers cross join lateral unnest(categories) value
          where publication_status = 'published' group by value`,
      sql`select count(*)::int as total, count(*) filter (where verification_status = 'provider-confirmed')::int as verified,
          count(distinct (state, city))::int as cities from providers where publication_status = 'published'`,
    ]);
    return {
      total: Number(totals[0]?.total || 0), verified: Number(totals[0]?.verified || 0), cities: Number(totals[0]?.cities || 0),
      byState: Object.fromEntries(stateRows.map((row) => [String(row.state), Number(row.count)])),
      byCategory: Object.fromEntries(categoryRows.map((row) => [String(row.category), Number(row.count)])),
    };
  } catch (error) {
    console.error("Directory overview lookup failed", error);
    return empty;
  }
}, ["directory-overview"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
/** Site-wide listing counts by state and care category, for index pages and diagrams. */
export const getDirectoryOverview = cache(getDirectoryOverviewCached);
