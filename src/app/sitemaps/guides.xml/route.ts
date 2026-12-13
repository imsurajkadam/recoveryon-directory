import { getPublishedArticleSummaries } from "@/lib/articles";
import { guides } from "@/lib/content";
import { absoluteUrl } from "@/lib/site";
import { sitemapResponse, type SitemapUrl } from "@/lib/sitemap-xml";

// Publishing revalidates this route; the hourly fallback keeps it fresh if that ever misses.
export const revalidate = 3600;

export async function GET() {
  const articles = await getPublishedArticleSummaries();
  const entries: SitemapUrl[] = [
    ...guides.map((guide) => ({
      loc: absoluteUrl(`/guides/${guide.slug}`), lastmod: guide.reviewedOn, changefreq: "monthly" as const, priority: 0.8,
    })),
    ...articles.map((article) => ({
      loc: absoluteUrl(`/guides/${article.slug}`), lastmod: article.updatedAt, changefreq: "monthly" as const, priority: 0.8,
    })),
  ];
  // A slug can appear twice (how-much-does-rehab-cost is in content.ts and guide-content-batch-5.ts, and a
  // database article can reuse a static slug). The page renders the first match, so keep the first entry per URL.
  const seen = new Set<string>();
  return sitemapResponse(entries.filter((entry) => {
    if (seen.has(entry.loc)) return false;
    seen.add(entry.loc);
    return true;
  }));
}
