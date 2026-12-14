/**
 * Pure matching logic for old provider URLs.
 *
 * Old listing URLs were /providers/{name}-{city}-{state}, built from the
 * listing name, city and state code, with an optional postal code or hash
 * suffix when two listings collided. Current canonical URLs are
 * /providers/{organizationSlug} or /providers/{organizationSlug}/{locationSlug},
 * and the stored providers.slug no longer always equals the old URL, so an
 * exact slug match misses listings that still exist under a regrouped or
 * renamed organization.
 *
 * The matcher below only accepts a candidate when the state and city in the
 * old slug agree with the candidate row and the name agrees exactly, or
 * differs only by corporate suffixes and generic descriptors. It returns a
 * candidate only when exactly one listing qualifies at the strongest tier
 * that produced any match. Ambiguous and unmatched slugs return null, so
 * the route keeps answering 404 instead of redirecting to a guessed
 * facility.
 */

export type LegacySlugCandidate = {
  id: string;
  slug: string;
  organizationSlug: string;
  locationSlug: string;
  name: string;
  city: string;
  state: string;
};

export type ParsedLegacySlug = {
  /** Slug with the trailing state code (and collision suffix) removed. */
  stem: string;
  stateCode: string;
};

const STATE_CODES = new Set([
  "al", "ak", "az", "ar", "ca", "co", "ct", "de", "dc", "fl", "ga", "hi",
  "id", "il", "in", "ia", "ks", "ky", "la", "me", "md", "ma", "mi", "mn",
  "ms", "mo", "mt", "ne", "nv", "nh", "nj", "nm", "ny", "nc", "nd", "oh",
  "ok", "or", "pa", "ri", "sc", "sd", "tn", "tx", "ut", "vt", "va", "wa",
  "wv", "wi", "wy", "as", "gu", "mp", "pr", "vi",
]);

/** Trailing tokens that say nothing about which facility a listing is. */
const CORPORATE_SUFFIXES = new Set([
  "inc", "llc", "llp", "lp", "corp", "corporation", "company", "co", "ltd",
  "pc", "pa", "pllc", "dba",
]);

/** Generic words that regrouped organization names often add or drop. */
const GENERIC_DESCRIPTORS = new Set([
  ...CORPORATE_SUFFIXES,
  "foundation", "trust", "health", "systems", "system", "center", "centers",
  "treatment", "recovery", "services", "service", "group", "associates",
  "partners", "clinic", "hospital", "behavioral", "mental", "care",
]);

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Same slug rules as the provider import: lowercase, accents folded, "&" becomes "and". */
export function slugifyLegacyName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function tokens(slug: string): string[] {
  return slug ? slug.split("-") : [];
}

function stripCorporateSuffixes(slug: string): string {
  const parts = tokens(slug);
  while (parts.length > 1 && CORPORATE_SUFFIXES.has(parts[parts.length - 1])) parts.pop();
  return parts.join("-");
}

/**
 * Parses an old pattern slug into its stem and state code. Returns null when
 * the slug does not end in a state code, optionally followed by the postal
 * code or hash suffix the import appended on collisions.
 */
export function parseLegacyProviderSlug(slug: string): ParsedLegacySlug | null {
  if (!SLUG_PATTERN.test(slug)) return null;
  const parts = tokens(slug);
  const last = parts[parts.length - 1];
  if (STATE_CODES.has(last) && parts.length >= 3) {
    return { stem: parts.slice(0, -1).join("-"), stateCode: last.toUpperCase() };
  }
  const secondLast = parts[parts.length - 2];
  const collisionSuffix = /^\d{5}$/.test(last) || /^[0-9a-f]{7}$/.test(last);
  if (collisionSuffix && secondLast && STATE_CODES.has(secondLast) && parts.length >= 4) {
    return { stem: parts.slice(0, -2).join("-"), stateCode: secondLast.toUpperCase() };
  }
  return null;
}

/**
 * Every prefix of the stem, longest first. The name part of an old slug is
 * one of these prefixes and the city part is the remainder, so the database
 * lookup uses them to narrow candidates without guessing the split point.
 */
export function legacySlugPrefixes(stem: string): string[] {
  const parts = tokens(stem);
  const prefixes: string[] = [];
  for (let end = parts.length - 1; end >= 1; end -= 1) {
    prefixes.push(parts.slice(0, end).join("-"));
  }
  return prefixes;
}

/** Every suffix of the stem, shortest first: the possible city parts. */
export function legacySlugSuffixes(stem: string): string[] {
  const parts = tokens(stem);
  const suffixes: string[] = [];
  for (let start = parts.length - 1; start >= 1; start -= 1) {
    suffixes.push(parts.slice(start).join("-"));
  }
  return suffixes;
}

function candidateBases(candidate: LegacySlugCandidate): string[] {
  const nameSlug = slugifyLegacyName(candidate.name);
  return [...new Set([
    nameSlug,
    stripCorporateSuffixes(nameSlug),
    candidate.organizationSlug,
    stripCorporateSuffixes(candidate.organizationSlug),
  ])].filter(Boolean);
}

function isPrefix(shorter: string[], longer: string[]): boolean {
  return shorter.length < longer.length && shorter.every((token, index) => longer[index] === token);
}

/**
 * Scores one candidate against a parsed old slug. Lower is stronger.
 * Returns null when the candidate cannot be the listing the old URL named.
 *
 * Tier 0: exact reconstruction, name or organization slug plus city or
 *   location slug equals the stem, corporate suffixes aside.
 * Tier 1: the name part of the stem and the candidate name differ only by
 *   generic descriptor tokens, with at least two shared leading tokens.
 * Tier 2: single brand token match in the same city, where every other
 *   token on both sides is a generic descriptor or part of the city name.
 *   Only safe because the caller requires a unique tier winner.
 */
function matchTier(parsed: ParsedLegacySlug, candidate: LegacySlugCandidate): number | null {
  if (candidate.state.toUpperCase() !== parsed.stateCode) return null;
  const citySlug = slugifyLegacyName(candidate.city);
  const stem = parsed.stem;
  // The old slug ends with the city, so the candidate city must be its tail.
  // Location slugs can carry state or postal suffixes, so they are checked
  // as an alternative tail.
  let namePart: string | null = null;
  if (citySlug && stem.endsWith(`-${citySlug}`)) {
    namePart = stem.slice(0, stem.length - citySlug.length - 1);
  } else if (candidate.locationSlug && stem.endsWith(`-${candidate.locationSlug}`)) {
    namePart = stem.slice(0, stem.length - candidate.locationSlug.length - 1);
  }
  if (!namePart) return null;

  const strippedNamePart = stripCorporateSuffixes(namePart);
  const bases = candidateBases(candidate);
  if (bases.includes(namePart) || bases.includes(strippedNamePart)) return 0;

  const nameTokens = tokens(strippedNamePart);
  const cityTokens = new Set(tokens(citySlug));
  for (const base of bases) {
    const baseTokens = tokens(stripCorporateSuffixes(base));
    // Candidate name carries extra tokens, for example an organization slug
    // that absorbed the city: "serenity-lane-eugene" for a Eugene listing
    // whose old slug name part is "serenity-lane".
    if (isPrefix(nameTokens, baseTokens)) {
      const extra = baseTokens.slice(nameTokens.length);
      if (nameTokens.length >= 2 && extra.every((token) => GENERIC_DESCRIPTORS.has(token) || cityTokens.has(token))) return 1;
      if (nameTokens.length === 1 && extra.every((token) => GENERIC_DESCRIPTORS.has(token) || cityTokens.has(token))) return 2;
    }
    // Old name carries extra tokens the regrouped organization dropped, for
    // example "hanley-center-foundation" against organization "hanley-center".
    if (isPrefix(baseTokens, nameTokens)) {
      const extra = nameTokens.slice(baseTokens.length);
      if (baseTokens.length >= 2 && extra.every((token) => GENERIC_DESCRIPTORS.has(token))) return 1;
      if (baseTokens.length === 1 && extra.every((token) => GENERIC_DESCRIPTORS.has(token))) return 2;
    }
  }
  return null;
}

function uniqueWinner<T>(matches: T[]): T | null {
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Picks the single listing an old slug should redirect to, or null.
 * Exact stored slug wins first. Otherwise candidates are tiered by
 * matchTier and only a unique winner at the strongest tier is accepted.
 * Slugs without a state code only match on an exact unique name, and never
 * when the slug is itself a live organization slug, because that URL is an
 * organization hub, not a legacy listing URL.
 */
export function matchLegacyProviderSlug<T extends LegacySlugCandidate>(slug: string, candidates: T[]): T | null {
  const exact = candidates.filter((candidate) => candidate.slug === slug);
  if (exact.length) return uniqueWinner(exact);

  // A live organization hub slug is a canonical URL, not a legacy one, even
  // when it happens to end in a state code. Fuzzy matching must not
  // redirect it away. Exact stored slug matches above keep prior behavior.
  if (candidates.some((candidate) => candidate.organizationSlug === slug)) return null;

  const parsed = parseLegacyProviderSlug(slug);
  if (!parsed) {
    if (!SLUG_PATTERN.test(slug)) return null;
    const stripped = stripCorporateSuffixes(slug);
    const byName = candidates.filter((candidate) => {
      const nameSlug = slugifyLegacyName(candidate.name);
      return nameSlug === slug || stripCorporateSuffixes(nameSlug) === stripped;
    });
    return uniqueWinner(byName);
  }

  const tiered = candidates
    .map((candidate) => ({ candidate, tier: matchTier(parsed, candidate) }))
    .filter((entry): entry is { candidate: T; tier: number } => entry.tier !== null);
  if (!tiered.length) return null;
  const strongest = Math.min(...tiered.map((entry) => entry.tier));
  return uniqueWinner(tiered.filter((entry) => entry.tier === strongest).map((entry) => entry.candidate));
}
