// Paginated listing hubs (city, city x care, state, care, Medicaid x state). Page 2 onward is the only
// crawlable path to most listings, so each page is its own indexable URL with a self-canonical and a
// distinct title, instead of pointing every page's canonical at page 1 (which told Google to drop them).

export const LISTING_PAGE_SIZE = 24;

export function parsePage(value?: string) {
  return Math.max(Number.parseInt(value || "1", 10) || 1, 1);
}

export function pagedPath(path: string, page: number) {
  return page > 1 ? `${path}?page=${page}` : path;
}

export function totalPagesFor(total: number) {
  return total > 0 ? Math.ceil(total / LISTING_PAGE_SIZE) : 0;
}

/**
 * Adds " (Page N)" after the base title within 60 characters. When it does not fit, filler words go first
 * ("Addiction Treatment & ", then the leading count), so the place name is never cut mid-word.
 */
export function withPageSuffix(title: string, page: number, max = 60) {
  if (page <= 1) return title;
  const suffix = ` (Page ${page})`;
  const room = max - suffix.length;
  const shortenings = [
    (text: string) => text,
    (text: string) => text.replace(/Addiction Treatment (&|and) /i, ""),
    (text: string) => text.replace(/Addiction Treatment (&|and) /i, "").replace(/^[\d,]+ /, ""),
    (text: string) => text.replace(/^Compare /i, "").replace(/^[\d,]+ /, "").replace(/: [^:]+$/, ""),
  ];
  for (const shorten of shortenings) {
    const candidate = shorten(title.trim());
    if (candidate.length <= room) return `${candidate}${suffix}`;
  }
  let base = title.trim().slice(0, room);
  const cut = base.lastIndexOf(" ");
  base = (cut > 20 ? base.slice(0, cut) : base).replace(/[\s,:&-]+$/, "");
  return `${base}${suffix}`;
}

/** Robots and canonical for one page of a hub: pages past the end are noindex so empty pages never get indexed. */
export function pagedSeo(path: string, page: number, total: number, indexable: boolean) {
  const inRange = page <= Math.max(totalPagesFor(total), 1);
  return {
    alternates: { canonical: pagedPath(path, inRange ? page : 1) },
    robots: { index: indexable && inRange, follow: true },
  };
}

/** Page numbers to link: first, last, and two either side of the current page. Null marks a gap. */
export function pageWindow(page: number, totalPages: number): Array<number | null> {
  const pages = new Set<number>([1, totalPages]);
  for (let n = page - 2; n <= page + 2; n += 1) if (n >= 1 && n <= totalPages) pages.add(n);
  const sorted = [...pages].sort((a, b) => a - b);
  const result: Array<number | null> = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) result.push(null);
    result.push(n);
  });
  return result;
}
