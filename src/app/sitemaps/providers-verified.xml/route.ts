import { getSitemapProviders, providerPath } from "@/lib/providers";
import { withoutDuplicateLocations } from "@/lib/provider-seo";
import { getGatedOutListingKeys } from "@/lib/sitemap-index-gate";
import { absoluteUrl } from "@/lib/site";
import { sitemapResponse } from "@/lib/sitemap-xml";

export const revalidate = 86400;

/** Listings checked by the provider or against the provider's own website. Kept apart so their indexing can be tracked. */
export async function GET() {
  const gatedOut = await getGatedOutListingKeys();
  const providers = withoutDuplicateLocations(await getSitemapProviders()).filter((provider) => provider.verificationStatus !== "listed" && !gatedOut.has(`${provider.organizationSlug}/${provider.locationSlug}`));
  return sitemapResponse(providers.map((provider) => ({
    loc: absoluteUrl(providerPath(provider)), lastmod: provider.updatedAt, changefreq: "weekly" as const, priority: 0.9,
  })));
}
