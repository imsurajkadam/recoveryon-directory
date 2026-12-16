import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // "/directory?" covers every filtered, sorted or paged directory URL. Those pages are already noindex with
    // a canonical of /directory, and crawlers following their filter links (thousands of combinations a day)
    // each ran an uncached database search. /directory itself stays crawlable.
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin/", "/directory?"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
