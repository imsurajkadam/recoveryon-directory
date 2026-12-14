import { states } from "@/lib/content";
import { getDirectoryFacets, getStateProviderUpdates } from "@/lib/providers";
import { absoluteUrl } from "@/lib/site";
import { sitemapResponse } from "@/lib/sitemap-xml";

export const revalidate = 86400;

// Fallback for states with no dated listing rows: the date the location
// sitemap architecture shipped, rather than a fresh date on every rebuild.
const FALLBACK_LASTMOD = "2026-10-24";

export async function GET() {
  const [facets, stateUpdates] = await Promise.all([getDirectoryFacets(), getStateProviderUpdates()]);
  const populatedStates = states.filter((state) => facets.states.includes(state.code));
  return sitemapResponse(populatedStates.map((state) => ({
    loc: absoluteUrl(`/locations/${state.slug}`),
    // Latest listing change in the state. State pages are listing indexes,
    // so this is the honest freshness signal available for them.
    lastmod: stateUpdates[state.code] || FALLBACK_LASTMOD,
    changefreq: "monthly" as const,
    priority: 0.7,
  })));
}
