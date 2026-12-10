import { CITY_CARE_INDEX_MIN_LISTINGS, CITY_INDEX_MIN_LISTINGS, cityCarePath, cityCareTypes, cityPath, indexedCityCarePages, stateByCode } from "@/lib/city-pages";
import { getCitiesWithMinListings } from "@/lib/providers";
import { nationalCityCounts } from "@/lib/directory-links";
import { absoluteUrl } from "@/lib/site";
import { sitemapResponse } from "@/lib/sitemap-xml";

// Built on request rather than during the static build (the build timed out on it); the queries behind it are cached.
export const dynamic = "force-dynamic";

export async function GET() {
  const cities = await getCitiesWithMinListings(CITY_INDEX_MIN_LISTINGS);
  const cityDates = new Map(cities.map((item) => [`${item.state}|${item.city}`, item.updatedAt]));
  const today = new Date().toISOString().slice(0, 10);
  const cityEntries = cities.flatMap((item) => {
    const state = stateByCode(item.state);
    return state ? [{ loc: absoluteUrl(cityPath(state, item.city)), lastmod: item.updatedAt, changefreq: "weekly" as const, priority: 0.7 }] : [];
  });
  // City x care pages: the hand-picked wave plus every combination with enough listings to be indexed.
  const careCounts: { type: (typeof cityCareTypes)[number]; counts: Awaited<ReturnType<typeof nationalCityCounts>> }[] = [];
  for (const type of cityCareTypes) {
    careCounts.push({ type, counts: (await nationalCityCounts(type)).filter((item) => item.count >= CITY_CARE_INDEX_MIN_LISTINGS) });
  }
  const carePages = [
    ...indexedCityCarePages,
    ...careCounts.flatMap(({ type, counts }) => counts.map((item) => ({ state: item.state, city: item.city, care: type.slug }))),
  ];
  const seen = new Set<string>();
  const careEntries = carePages.flatMap((page) => {
    const key = `${page.state}|${page.city}|${page.care}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const state = stateByCode(page.state);
    return state ? [{ loc: absoluteUrl(cityCarePath(state, page.city, page.care)), lastmod: cityDates.get(`${page.state}|${page.city}`) || today, changefreq: "weekly" as const, priority: 0.8 }] : [];
  });
  return sitemapResponse([...careEntries, ...cityEntries]);
}
