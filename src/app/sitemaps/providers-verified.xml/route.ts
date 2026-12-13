import { getSitemapProviders, providerPath } from "@/lib/providers";
import { meetsIndexQuality, withoutDuplicateLocations } from "@/lib/provider-seo";
import { absoluteUrl } from "@/lib/site";
import { sitemapResponse } from "@/lib/sitemap-xml";

export const revalidate = 86400;

/** Listings checked by the provider or against the provider's own website. Kept apart so their indexing can be tracked. */
export async function GET() {
  const providers = withoutDuplicateLocations(await getSitemapProviders()).filter((provider) => provider.verificationStatus !== "listed" && meetsIndexQuality(provider));
  return sitemapResponse(providers.map((provider) => ({
    loc: absoluteUrl(providerPath(provider)), lastmod: provider.updatedAt, changefreq: "weekly" as const, priority: 0.9,
  })));
}
