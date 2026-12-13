import Link from "next/link";
import { pageWindow } from "@/lib/pagination-seo";
import styles from "./pagination.module.css";

function pageHref(pathname: string, params: Record<string, string>, page: number) {
  const search = new URLSearchParams(params);
  if (page > 1) search.set("page", String(page)); else search.delete("page");
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}

// Numbered links, not just Previous and Next: crawlers reach deep pages in a few hops instead of walking one page at a time.
export function Pagination({ pathname, params = {}, page, totalPages }: {
  pathname: string; params?: Record<string, string>; page: number; totalPages: number;
}) {
  if (totalPages <= 1) return null;
  return <nav className={`pagination ${styles.nav}`} aria-label="Directory pages">
    {page > 1 ? <Link href={pageHref(pathname, params, page - 1)} prefetch={false} rel="prev">Previous</Link> : <span aria-disabled="true">Previous</span>}
    <span className={styles.pages}>
      {pageWindow(page, totalPages).map((n, index) => n === null
        ? <span key={`gap-${index}`} className={styles.gap} aria-hidden="true">&hellip;</span>
        : n === page
          ? <span key={n} className={styles.current} aria-current="page"><strong>{n.toLocaleString()}</strong></span>
          : <Link key={n} href={pageHref(pathname, params, n)} prefetch={false} aria-label={`Page ${n}`}>{n.toLocaleString()}</Link>)}
    </span>
    <span className={styles.status}>Page {page.toLocaleString()} of {totalPages.toLocaleString()}</span>
    {page < totalPages ? <Link href={pageHref(pathname, params, page + 1)} prefetch={false} rel="next">Next</Link> : <span aria-disabled="true">Next</span>}
  </nav>;
}
