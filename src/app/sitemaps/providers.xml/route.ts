import { getSitemapProviders, providerPath } from "@/lib/providers";
import { withoutDuplicateLocations } from "@/lib/provider-seo";
import { getGatedOutListingKeys } from "@/lib/sitemap-index-gate";
import { absoluteUrl } from "@/lib/site";
import { sitemapResponse } from "@/lib/sitemap-xml";

export const revalidate = 86400;

// Verified listings (provider-confirmed or data-verified) have their own sitemap, providers-verified.xml,
// so Search Console reports their indexing separately and Google sees the strongest listings on their own.
export async function GET() {
  const gatedOut = await getGatedOutListingKeys();
  const providers = withoutDuplicateLocations(await getSitemapProviders()).filter((provider) => provider.verificationStatus === "listed" && !gatedOut.has(`${provider.organizationSlug}/${provider.locationSlug}`));
  const organizationDates = new Map<string, string>();
  for (const provider of providers) {
    if (provider.organizationLocationCount <= 1) continue;
    const existing = organizationDates.get(provider.organizationSlug);
    if (!existing || provider.updatedAt > existing) organizationDates.set(provider.organizationSlug, provider.updatedAt);
  }

  return sitemapResponse([
    ...providers.map((provider) => ({
      loc: absoluteUrl(providerPath(provider)), lastmod: provider.updatedAt, changefreq: "monthly" as const, priority: 0.8,
    })),
    ...Array.from(organizationDates, ([organizationSlug, lastmod]) => ({
      loc: absoluteUrl(`/providers/${organizationSlug}`), lastmod, changefreq: "monthly" as const, priority: 0.7,
    })),
  ]);
}
