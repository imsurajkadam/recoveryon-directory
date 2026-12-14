import "server-only";
import { isSourceImage, rankImages } from "@/lib/images";

import { unstable_cache } from "next/cache";
import { cache } from "react";
import { getDatabase } from "@/lib/db";
import {
  legacySlugPrefixes,
  legacySlugSuffixes,
  matchLegacyProviderSlug,
  parseLegacyProviderSlug,
  type LegacySlugCandidate,
} from "@/lib/legacy-provider-slug";
import { brandImageUrl } from "@/lib/site";
import type { Provider } from "@/lib/types";

type ProviderRow = {
  id: string; name: string; slug: string; organization_slug: string; location_slug: string;
  description: string | null; address: string | null;
  city: string; state: string; postal_code: string | null; phone: string | null; website: string | null;
  categories: string[] | null; levels_of_care: string[] | null; insurance: string[] | null;
  insurance_details: string | null; treatment_types: string[] | null; therapies: string[] | null;
  amenities: string[] | null; specialties: string[] | null; featured_image_url: string | null; image_urls: string[] | null;
  price_range: string | null; treatment_duration: string | null; source_rating_value: number | string | null; source_rating_count: number | null;
  license_summary: string | null; accreditation: string[] | null; last_verified_at: string | null;
  source_url: string | null; updated_at: string; evidence_score: number;
  verification_status: Provider["verificationStatus"]; is_sponsored: boolean;
  organization_location_count: number | string;
  latitude?: number | string | null; longitude?: number | string | null;
};

/**
 * How long provider data stays cached (seconds): 30 days. Listings change rarely, almost all page loads
 * come from search crawlers, and the Supabase free plan allows 5 GB of egress a month (the budget is under
 * 3 GB), so cached data is what keeps the site inside it. These caches survive deployments as long as a
 * cached function's code is unchanged (its source is part of the cache key). To show a listing change
 * sooner, run `vercel cache invalidate --tag providers`.
 */
export const PROVIDER_DATA_CACHE_SECONDS = 2592000;

const providerColumns = `id, name, slug, organization_slug, location_slug, description, address, city, state, postal_code, phone, website,
  categories, levels_of_care, insurance, license_summary, accreditation, last_verified_at,
  verification_status, is_sponsored, source_url, updated_at, featured_image_url, image_urls, treatment_types,
  therapies, amenities, specialties, insurance_details, price_range, treatment_duration, source_rating_value, source_rating_count,
  evidence_score, latitude, longitude,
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

function toProvider(row: ProviderRow): Provider {
  return {
    id: row.id, name: row.name, slug: row.slug, organizationSlug: row.organization_slug, locationSlug: row.location_slug,
    organizationLocationCount: Number(row.organization_location_count || 1),
    description: row.description, address: normalizeStreetAddress(row.address, row.city, row.state, row.postal_code),
    city: row.city, state: row.state, postalCode: row.postal_code, phone: row.phone, website: row.website,
    categories: row.categories || [], levelsOfCare: row.levels_of_care || [], insurance: row.insurance || [],
    insuranceDetails: cleanSourceDetail(row.insurance_details), treatmentTypes: row.treatment_types || [], therapies: row.therapies || [],
    amenities: row.amenities || [], specialties: row.specialties || [], featuredImageUrl: normalizeProviderImageUrl(row.featured_image_url),
    imageUrls: rankImages((row.image_urls || []).map((image) => normalizeProviderImageUrl(image)).filter((image): image is string => Boolean(image))), priceRange: row.price_range, treatmentDuration: row.treatment_duration,
    sourceRatingValue: row.source_rating_value === null ? null : Number(row.source_rating_value), sourceRatingCount: row.source_rating_count,
    licenseSummary: row.license_summary, accreditation: row.accreditation || [], reportedAccreditation: [], reportedLicensing: [], sourceUrl: row.source_url, lastVerifiedAt: row.last_verified_at,
    updatedAt: row.updated_at, evidenceScore: row.evidence_score, verificationStatus: row.verification_status,
    isSponsored: row.is_sponsored,
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
  };
}

const samhsaAccreditationCodes: Record<string, string> = {
  JC: "The Joint Commission", CARF: "CARF International", COA: "Council on Accreditation",
  NCQA: "National Committee for Quality Assurance", HFAP: "Healthcare Facilities Accreditation Program",
};
const samhsaLicensingCodes: Record<string, string> = {
  STDH: "State department of health", STMH: "State mental health department", HLA: "Hospital licensing authority",
};

/**
 * Adds facility-reported accreditation and licensing from the matched SAMHSA record.
 * Runs as a second query by primary key so the large source_data column is only read
 * for the rows on the page, and only for high-confidence or SAMHSA-only matches.
 */
async function attachReportedCredentials<T extends Provider>(providers: T[]): Promise<T[]> {
  const sql = getDatabase();
  if (!sql || !providers.length) return providers;
  try {
    const rows = await sql.unsafe(
      `select id, source_data->'masterRows'->0->>'Samhsa Service Codes Named' as codes from providers
       where id = any($1::uuid[]) and source_data->'masterRows'->0->>'Match Confidence' in ('high', 'unique_samhsa')`,
      [providers.map((provider) => provider.id)],
    );
    const codesById = new Map(rows.map((row) => [String(row.id), new Set(String(row.codes || "").split(/[;|]/).map((code) => code.trim()))]));
    return providers.map((provider) => {
      const codes = codesById.get(provider.id);
      if (!codes) return provider;
      return {
        ...provider,
        reportedAccreditation: Object.entries(samhsaAccreditationCodes).filter(([code]) => codes.has(code)).map(([, label]) => label),
        reportedLicensing: Object.entries(samhsaLicensingCodes).filter(([code]) => codes.has(code)).map(([, label]) => label),
      };
    });
  } catch (error) {
    console.error("Reported credential lookup failed", error);
    return providers;
  }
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
const searchProvidersCached = unstable_cache(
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
      `select ${providerColumns} from providers where ${where}
       order by ${orderBy[sort]} limit $${params.length + 1} offset $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    return { providers: await attachReportedCredentials((rows as unknown as ProviderRow[]).map(toProvider)), total, page, totalPages };
  } catch (error) {
    console.error("Provider search failed", error);
    throw error;
  }
}

export type NearbyFilter = { category?: string; levels?: string[] };

/** Published listings nearest to a point (miles), using stored latitude/longitude. */
export async function searchNearestProviders(lat: number, lng: number, filter: NearbyFilter, limit = 6): Promise<Array<Provider & { distanceMiles: number }>> {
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
      `select ${providerColumns}, ${distance} as distance_miles from providers where ${clauses.join(" and ")}${box}
       order by distance_miles limit $${params.length + 1}`,
      [...params, limit],
    );
    return attachReportedCredentials(rows.map((row) => ({ ...toProvider(row as unknown as ProviderRow), distanceMiles: Number(row.distance_miles) })));
  };
  try {
    const near = await run(2);
    return near.length ? near : await run(null);
  } catch (error) { console.error("Nearest provider search failed", error); throw error; }
}

/** Center point for a US ZIP code, taken from listings in that ZIP. */
export async function getZipCenter(zip: string): Promise<{ lat: number; lng: number; city: string; state: string } | null> {
  const sql = getDatabase();
  if (!sql || !/^\d{5}$/.test(zip)) return null;
  try {
    const rows = await sql`select avg(latitude) as lat, avg(longitude) as lng, min(city) as city, min(state) as state
      from providers where publication_status = 'published' and left(postal_code, 5) = ${zip} and latitude is not null`;
    const row = rows[0];
    return row?.lat ? { lat: Number(row.lat), lng: Number(row.lng), city: String(row.city), state: String(row.state) } : null;
  } catch (error) { console.error("ZIP center lookup failed", error); return null; }
}

/**
 * Resolves an old /providers/{name}-{city}-{state} URL to the listing it
 * named, so the route can permanent-redirect to the canonical page instead
 * of answering 404. Exact stored slug first. When that misses, a narrow
 * candidate query (same state, organization slug or slugified name sharing
 * a stem prefix, or same location slug and brand token) feeds the pure
 * matcher in legacy-provider-slug.ts, which only accepts a single
 * unambiguous match. Candidates are read as lightweight key columns and
 * only the winning listing is fetched in full, and the whole lookup is
 * cached for 30 days per slug like the rest of the provider data, so
 * crawler hits on old URLs do not become per-request database reads.
 * The quality gate is untouched: a redirect target that fails the gate
 * stays noindex, exactly as exact legacy redirects behave today.
 */
const getProviderByLegacySlugCached = unstable_cache(async (slug: string): Promise<Provider | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const exactRows = await sql.unsafe(`select ${providerColumns} from providers where slug = $1 and publication_status = 'published' limit 1`, [slug]);
    if (exactRows[0]) return (await attachReportedCredentials([toProvider(exactRows[0] as unknown as ProviderRow)]))[0];

    const parsed = parseLegacyProviderSlug(slug);
    // Slugified listing name, mirroring slugifyLegacyName closely enough for
    // candidate narrowing. The matcher re-checks names in code, so a miss
    // here only costs a redirect, never a wrong one.
    const nameSlug = `trim(both '-' from regexp_replace(replace(lower(name), '&', ' and '), '[^a-z0-9]+', '-', 'g'))`;
    const candidateColumns = "id, slug, organization_slug, location_slug, name, city, state";
    let candidateRows: Record<string, unknown>[];
    if (parsed) {
      const prefixes = legacySlugPrefixes(parsed.stem);
      const suffixes = legacySlugSuffixes(parsed.stem);
      const brandToken = parsed.stem.split("-")[0];
      candidateRows = (await sql.unsafe(
        `select ${candidateColumns} from providers
         where publication_status = 'published' and state = $1
           and organization_slug is not null and location_slug is not null
           and (
             organization_slug = any($2::text[])
             or ${nameSlug} = any($2::text[])
             or exists (select 1 from unnest($2::text[]) as prefix where ${nameSlug} like prefix || '-%')
             or (location_slug = any($3::text[]) and split_part(organization_slug, '-', 1) = $4)
             or organization_slug = $5
           )
         order by (organization_slug = any($2::text[])) desc, length(organization_slug), slug
         limit 50`,
        [parsed.stateCode, prefixes, suffixes, brandToken, slug],
      )) as unknown as Record<string, unknown>[];
    } else {
      // No state tail: only an exact name or organization slug can resolve
      // safely, and the matcher refuses organization hub slugs.
      candidateRows = (await sql.unsafe(
        `select ${candidateColumns} from providers
         where publication_status = 'published' and organization_slug is not null and location_slug is not null
           and (organization_slug = $1 or ${nameSlug} = $1)
         order by slug
         limit 50`,
        [slug],
      )) as unknown as Record<string, unknown>[];
    }
    const candidates: LegacySlugCandidate[] = candidateRows.map((row) => ({
      id: String(row.id),
      slug: String(row.slug),
      organizationSlug: String(row.organization_slug),
      locationSlug: String(row.location_slug),
      name: String(row.name),
      city: String(row.city),
      state: String(row.state),
    }));
    const match = matchLegacyProviderSlug(slug, candidates);
    if (!match) return null;
    const rows = await sql.unsafe(
      `select ${providerColumns} from providers where id = $1 and publication_status = 'published' limit 1`,
      [match.id],
    );
    return rows[0] ? (await attachReportedCredentials([toProvider(rows[0] as unknown as ProviderRow)]))[0] : null;
  } catch (error) { console.error("Legacy provider lookup failed", error); throw error; }
}, ["provider-by-legacy-slug-v4"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getProviderByLegacySlug = cache(getProviderByLegacySlugCached);

const getProviderByCanonicalPathCached = unstable_cache(async (organizationSlug: string, locationSlug: string): Promise<Provider | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const rows = await sql.unsafe(
      `select ${providerColumns} from providers
       where organization_slug = $1 and location_slug = $2 and publication_status = 'published' limit 1`,
      [organizationSlug, locationSlug],
    );
    return rows[0] ? (await attachReportedCredentials([toProvider(rows[0] as unknown as ProviderRow)]))[0] : null;
  } catch (error) { console.error("Provider lookup failed", error); throw error; }
}, ["provider-by-canonical-path-v3"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getProviderByCanonicalPath = cache(getProviderByCanonicalPathCached);

const getProvidersByOrganizationSlugCached = unstable_cache(async (organizationSlug: string): Promise<Provider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql.unsafe(
      `select ${providerColumns} from providers
       where organization_slug = $1 and publication_status = 'published'
       order by ${orderBy.recommended}`,
      [organizationSlug],
    );
    return attachReportedCredentials((rows as unknown as ProviderRow[]).map(toProvider));
  } catch (error) { console.error("Organization provider lookup failed", error); throw error; }
}, ["providers-by-organization-slug-v3"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getProvidersByOrganizationSlug = cache(getProvidersByOrganizationSlugCached);

// Up to 6 other published providers in the same city. When fewer than 3
// share the city, fill the list from the same state. Never includes the
// provider itself. Returns an empty list when nothing else is published.
// The top listings in a city and in a state, cached once and shared by every provider page there. Fetching a
// separate "nearby" list for each of 33,000+ pages read the same rows from the database again and again.
const getTopCityProvidersCached = unstable_cache(async (city: string, state: string): Promise<Provider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql.unsafe(
      `select ${providerColumns} from providers
       where publication_status = 'published' and state = $1 and city = $2
       order by ${orderBy.recommended} limit 7`,
      [state, city],
    );
    return (rows as unknown as ProviderRow[]).map(toProvider);
  } catch (error) { console.error("City top provider lookup failed", error); throw error; }
}, ["top-city-providers-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

const getTopStateProvidersCached = unstable_cache(async (state: string): Promise<Provider[]> => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql.unsafe(
      `select ${providerColumns} from providers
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

const getStateTopCitiesCached = unstable_cache(async (stateCode: string): Promise<StateCityCount[]> => {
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

const getStateCitiesCached = unstable_cache(async (stateCode: string): Promise<StateCity[]> => {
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
const getFilteredCityCountsCached = unstable_cache(async (filter: CityCountFilter, limit: number): Promise<FilteredCityCount[]> => {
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

const getCitiesWithMinListingsCached = unstable_cache(async (minListings: number): Promise<CityCount[]> => {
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

const getLatestProviderUpdateCached = unstable_cache(async (): Promise<string | null> => {
  const sql = getDatabase();
  if (!sql) return null;
  try {
    const rows = await sql`select max(updated_at) as updated_at from providers where publication_status = 'published'`;
    return rows[0]?.updated_at ? new Date(rows[0].updated_at).toISOString().slice(0, 10) : null;
  } catch (error) { console.error("Latest provider update lookup failed", error); return null; }
}, ["latest-provider-update"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getLatestProviderUpdate = cache(getLatestProviderUpdateCached);

/**
 * Latest listing update per state, for honest lastmod values in the
 * locations sitemap. One small grouped query, cached for 30 days like the
 * rest of the provider data. Returns a map of state code to YYYY-MM-DD.
 */
const getStateProviderUpdatesCached = unstable_cache(async (): Promise<Record<string, string>> => {
  const sql = getDatabase();
  if (!sql) return {};
  try {
    const rows = await sql`select state, max(updated_at) as updated_at from providers
      where publication_status = 'published' group by state`;
    return Object.fromEntries(rows
      .filter((row) => row.updated_at)
      .map((row) => [String(row.state), new Date(row.updated_at).toISOString().slice(0, 10)]));
  } catch (error) { console.error("State provider update lookup failed", error); return {}; }
}, ["state-provider-updates-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });
export const getStateProviderUpdates = cache(getStateProviderUpdatesCached);


export type StateCategoryCount = { category: string; count: number };

const getStateCategoryCountsCached = unstable_cache(async (stateCode: string): Promise<StateCategoryCount[]> => {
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

const getDirectoryFacetsCached = unstable_cache(async () => {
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

const getSitemapProviderCountCached = unstable_cache(async (): Promise<number> => {
  const sql = getDatabase();
  if (!sql) return 0;
  const rows = await sql`select count(*)::int as count from providers
    where publication_status = 'published' and organization_slug is not null and location_slug is not null`;
  return Number(rows[0]?.count || 0);
}, ["sitemap-provider-count-v1"], { revalidate: PROVIDER_DATA_CACHE_SECONDS, tags: ["providers"] });

const getSitemapProviderChunkCached = unstable_cache(async (chunk: number): Promise<SitemapProvider[]> => {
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

const getDirectoryOverviewCached = unstable_cache(async (): Promise<DirectoryOverview> => {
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
