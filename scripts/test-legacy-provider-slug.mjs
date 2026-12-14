// Run with: node scripts/test-legacy-provider-slug.mjs
// Node 22.6+ strips types from the imported TypeScript module, so this
// needs no test framework or build step.
import assert from "node:assert/strict";
import {
  matchLegacyProviderSlug,
  parseLegacyProviderSlug,
} from "../src/lib/legacy-provider-slug.ts";

let passed = 0;
function check(label, actual, expected) {
  assert.deepEqual(actual, expected, label);
  passed += 1;
  console.log(`ok: ${label}`);
}

const candidate = (overrides) => ({
  id: overrides.slug,
  slug: "placeholder",
  organizationSlug: "placeholder",
  locationSlug: "placeholder",
  name: "Placeholder",
  city: "Placeholder",
  state: "TX",
  ...overrides,
});

// Parsing: state code tail, collision suffixes, and non-legacy slugs.
check("parses name-city-state", parseLegacyProviderSlug("a-new-way-to-recover-inc-chicago-il"), {
  stem: "a-new-way-to-recover-inc-chicago",
  stateCode: "IL",
});
check("parses postal collision suffix", parseLegacyProviderSlug("hanley-center-west-palm-beach-fl-33407"), {
  stem: "hanley-center-west-palm-beach",
  stateCode: "FL",
});
check("rejects slug without state tail", parseLegacyProviderSlug("banyan-treatment-centers"), null);
check("rejects uppercase and junk", parseLegacyProviderSlug("Banyan--FL"), null);

// Exact stored slug still wins, even over a name match elsewhere.
const exact = candidate({ slug: "serenity-lane-inc-eugene-or", organizationSlug: "serenity-lane", locationSlug: "eugene", name: "Serenity Lane", city: "Eugene", state: "OR" });
check("exact slug match", matchLegacyProviderSlug("serenity-lane-inc-eugene-or", [exact])?.organizationSlug, "serenity-lane");

// Corporate suffix dropped in the regrouped organization slug.
const advanced = candidate({ slug: "advanced-recovery-systems-orlando", organizationSlug: "advanced-recovery-systems", locationSlug: "orlando", name: "Advanced Recovery Systems", city: "Orlando", state: "FL" });
check("llc suffix dropped", matchLegacyProviderSlug("advanced-recovery-systems-llc-orlando-fl", [advanced])?.slug, "advanced-recovery-systems-orlando");

// Organization slug absorbed the city name.
const serenityEugene = candidate({ slug: "serenity-lane-eugene", organizationSlug: "serenity-lane-eugene", locationSlug: "eugene", name: "Serenity Lane Eugene", city: "Eugene", state: "OR" });
const serenityAlbany = candidate({ slug: "serenity-lane-albany", organizationSlug: "serenity-lane-albany", locationSlug: "albany", name: "Serenity Lane Albany", city: "Albany", state: "OR" });
check("city absorbed into organization slug, wrong city ignored",
  matchLegacyProviderSlug("serenity-lane-inc-eugene-or", [serenityAlbany, serenityEugene])?.slug,
  "serenity-lane-eugene");
check("no listing in the named city stays 404",
  matchLegacyProviderSlug("serenity-lane-inc-eugene-or", [serenityAlbany]),
  null);

// Generic descriptor dropped: foundation.
const hanley = candidate({ slug: "hanley-center-west-palm-beach", organizationSlug: "hanley-center", locationSlug: "west-palm-beach", name: "Hanley Center", city: "West Palm Beach", state: "FL" });
check("foundation descriptor dropped",
  matchLegacyProviderSlug("hanley-center-foundation-inc-west-palm-beach-fl", [hanley])?.slug,
  "hanley-center-west-palm-beach");

// Banyan in Pompano Beach: two brand candidates in the same city and
// neither name matches exactly, so the matcher must refuse to guess.
const banyanPompano = candidate({ slug: "banyan-pompano", organizationSlug: "banyan-pompano", locationSlug: "pompano-beach", name: "Banyan Pompano", city: "Pompano Beach", state: "FL" });
const banyanHealth = candidate({ slug: "banyan-health-systems-pompano-beach", organizationSlug: "banyan-health-systems", locationSlug: "pompano-beach", name: "Banyan Health Systems", city: "Pompano Beach", state: "FL" });
check("ambiguous brand match stays 404",
  matchLegacyProviderSlug("banyan-treatment-centers-inc-pompano-beach-fl", [banyanPompano, banyanHealth]),
  null);
// But an exact name match in the database resolves it.
const banyanExactName = candidate({ slug: "banyan-pompano", organizationSlug: "banyan-pompano", locationSlug: "pompano-beach", name: "Banyan Treatment Centers", city: "Pompano Beach", state: "FL" });
check("exact name beats brand ambiguity",
  matchLegacyProviderSlug("banyan-treatment-centers-inc-pompano-beach-fl", [banyanExactName, banyanHealth])?.slug,
  "banyan-pompano");

// Same name, same city, two listings: ambiguous even at tier 0.
const dupA = candidate({ slug: "a-new-way-to-recover-chicago", organizationSlug: "a-new-way-to-recover", locationSlug: "chicago", name: "A New Way to Recover", city: "Chicago", state: "IL" });
const dupB = candidate({ slug: "a-new-way-to-recover-chicago-60601", organizationSlug: "a-new-way-to-recover-inc", locationSlug: "chicago-il-60601", name: "A New Way to Recover Inc", city: "Chicago", state: "IL" });
check("duplicate tier 0 matches stay 404",
  matchLegacyProviderSlug("a-new-way-to-recover-inc-chicago-il", [dupA, dupB]),
  null);
check("single tier 0 match redirects",
  matchLegacyProviderSlug("a-new-way-to-recover-inc-chicago-il", [dupA])?.slug,
  "a-new-way-to-recover-chicago");

// Wrong state never matches, even with an exact name and city.
const amarilloOk = candidate({ slug: "12-step-recovery-centers-amarillo", organizationSlug: "12-step-recovery-centers", locationSlug: "amarillo", name: "12 Step Recovery Centers", city: "Amarillo", state: "TX" });
const amarilloWrongState = candidate({ slug: "12-step-recovery-centers-amarillo-ok", organizationSlug: "12-step-recovery-centers", locationSlug: "amarillo", name: "12 Step Recovery Centers", city: "Amarillo", state: "OK" });
check("state must agree",
  matchLegacyProviderSlug("12-step-recovery-centers-inc-amarillo-tx", [amarilloWrongState]),
  null);
check("12 step centers match",
  matchLegacyProviderSlug("12-step-recovery-centers-inc-amarillo-tx", [amarilloWrongState, amarilloOk])?.slug,
  "12-step-recovery-centers-amarillo");

// A different facility sharing a brand token and generic words in the same
// city is only a tier 2 match, and loses to any exact name match.
const sunriseDetox = candidate({ slug: "sunrise-detox-orlando", organizationSlug: "sunrise-detox", locationSlug: "orlando", name: "Sunrise Detox", city: "Orlando", state: "FL" });
check("non-generic extra token does not match",
  matchLegacyProviderSlug("sunrise-treatment-center-orlando-fl", [sunriseDetox]),
  null);

// Slugs without a state code: unique exact name only, never an org hub.
check("name-only slug, unique name",
  matchLegacyProviderSlug("banyan-treatment-centers", [banyanExactName])?.slug,
  "banyan-pompano");
check("name-only slug, several locations stay 404",
  matchLegacyProviderSlug("serenity-lane", [
    candidate({ slug: "serenity-lane-albany", organizationSlug: "serenity-lane-albany", locationSlug: "albany", name: "Serenity Lane", city: "Albany", state: "OR" }),
    candidate({ slug: "serenity-lane-bend", organizationSlug: "serenity-lane-bend", locationSlug: "bend", name: "Serenity Lane", city: "Bend", state: "OR" }),
  ]),
  null);
check("organization hub slug is not legacy",
  matchLegacyProviderSlug("hanley-center", [hanley]),
  null);

check("organization hub ending in state code is not legacy",
  matchLegacyProviderSlug("hope-recovery-austin-tx", [
    candidate({ slug: "hope-recovery-austin", organizationSlug: "hope-recovery-austin-tx", locationSlug: "austin", name: "Hope Recovery", city: "Austin", state: "TX" }),
  ]),
  null);

console.log(`\n${passed} checks passed.`);
