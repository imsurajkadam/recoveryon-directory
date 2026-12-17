import "server-only";
import { stableCache } from "@/lib/stable-cache";
import { getDatabase } from "@/lib/db";

/**
 * Listings that fail the index quality gate (see meetsIndexQuality in provider-seo.ts), as
 * "organizationSlug/locationSlug" keys, so the provider sitemaps can leave them out. The SQL below
 * mirrors meetsIndexQuality: a phone with 10+ digits, at least one care type, and named insurance
 * or a verification status above "listed". Change both together. Only the failing slugs are read
 * (about 40% of listings), cached for 30 days like the rest of the provider data.
 */
const getGatedOutKeysCached = stableCache(async (): Promise<string[]> => {
  if (process.env.PROVIDER_INDEX_GATE === "off") return [];
  const sql = getDatabase();
  if (!sql) return [];
  try {
    const rows = await sql`select organization_slug, location_slug from providers
      where publication_status = 'published' and organization_slug is not null and location_slug is not null
        and not (
          length(regexp_replace(coalesce(phone, ''), '\\D', '', 'g')) >= 10
          and coalesce(cardinality(categories), 0) + coalesce(cardinality(levels_of_care), 0) + coalesce(cardinality(treatment_types), 0) > 0
          and (coalesce(cardinality(insurance), 0) > 0 or verification_status <> 'listed')
        )`;
    return rows.map((row) => `${row.organization_slug}/${row.location_slug}`);
  } catch (error) { console.error("Index gate lookup failed", error); throw error; }
}, ["sitemap-index-gate-v1"], { revalidate: 2592000, tags: ["providers"] });

/** Set of "organizationSlug/locationSlug" keys kept out of the sitemaps by the index quality gate. */
export async function getGatedOutListingKeys() {
  return new Set(await getGatedOutKeysCached());
}
