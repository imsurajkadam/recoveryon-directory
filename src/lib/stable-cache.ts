import "server-only";
import { unstable_cache } from "next/cache";

/**
 * unstable_cache, with a cache key that survives deployments.
 *
 * Next.js builds each unstable_cache key from the cached function's source text (`cb.toString()`), and in a
 * production build that is the minified code. The minifier renames imports and helpers whenever anything in
 * the same chunk changes, so most deployments gave every cached function a new key and the whole directory was
 * read from Supabase again (about 33,000 listing pages, at 300 to 500 MB of egress a day). Here the key is only
 * the `keyParts` given.
 *
 * Because the source no longer invalidates the cache, bump the version in `keyParts` (for example "-v2" to
 * "-v3") whenever a cached function's query, arguments or returned shape changes.
 */
export function stableCache<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result>,
  keyParts: string[],
  options: { revalidate: number | false; tags?: string[] },
): (...args: Args) => Promise<Result> {
  const keyed = (...args: Args) => fn(...args);
  const key = `stable-cache:${keyParts.join(",")}`;
  Object.defineProperty(keyed, "toString", { value: () => key });
  return unstable_cache(keyed, keyParts, options);
}
