import type { Provider } from "@/lib/types";

// Display helpers for the provider listing page. Source records mix three feeds (SAMHSA, directory
// scrapes and provider forms), so the same idea often arrives under several names ("Outpatient",
// "Outpatient treatment", "Outpatient Programs"). These helpers merge those into one plain label
// each, drop values that are not care types at all, and keep the source order otherwise.

type Label = { key: string; label: string };

const CARE_RULES: Array<[RegExp, Label | null]> = [
  [/^(treatment centers|pennsylvania|pittsburgh|united states|non medical\))$/i, null],
  [/^(the following levels of care: )?(withdrawal management|medical detox|detox)/i, { key: "detox", label: "Detox" }],
  [/^(intensive inpatient|hospital inpatient)$/i, { key: "inpatient", label: "Inpatient" }],
  [/^(hospital-based care|hospital)$/i, { key: "hospital", label: "Hospital-based care" }],
  [/residential/i, { key: "residential", label: "Residential" }],
  [/^(partial hospitalization|day treatment)/i, { key: "php", label: "Partial hospitalization (PHP)" }],
  [/intensive outpatient|virtual iop/i, { key: "iop", label: "Intensive outpatient (IOP)" }],
  [/^outpatient/i, { key: "outpatient", label: "Outpatient" }],
  [/^(virtual|telehealth)/i, { key: "telehealth", label: "Telehealth" }],
  [/^(sober living|transitional living|transitional housing)$/i, { key: "sober-living", label: "Sober living" }],
  [/^(licensed primary mental health|mental health services|mental health)$/i, { key: "mental-health", label: "Mental health care" }],
  [/^(recovery coach(ing)?|recovery support)$/i, { key: "recovery-support", label: "Recovery coaching and support" }],
  [/^(counseling & therapy|private therapy)$/i, { key: "therapy", label: "Counseling and therapy" }],
  [/^interventionists?$/i, { key: "intervention", label: "Intervention services" }],
  [/^in home( services)?$/i, { key: "in-home", label: "In-home care" }],
  [/^support groups$/i, { key: "support-groups", label: "Support groups" }],
];

function sentenceCase(value: string) {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return trimmed;
  // Leave values that already carry their own capitals mid-word (CBT, EMDR, TRICARE) alone.
  if (/[A-Z]{2,}/.test(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function careLabel(value: string): Label | null {
  for (const [pattern, label] of CARE_RULES) if (pattern.test(value.trim())) return label;
  const label = sentenceCase(value);
  return label ? { key: label.toLowerCase(), label } : null;
}

function dedupe(labels: Array<Label | null>) {
  const seen = new Set<string>();
  const result: Label[] = [];
  for (const item of labels) {
    if (!item || seen.has(item.key)) continue;
    seen.add(item.key);
    result.push(item);
  }
  return result;
}

/** Care types with their stable keys (detox, residential, iop and so on), merged and in source order. */
export function providerCareItems(provider: Pick<Provider, "treatmentTypes" | "levelsOfCare" | "categories">) {
  return dedupe([...provider.treatmentTypes, ...provider.levelsOfCare, ...provider.categories].map(careLabel));
}

/** Care types and levels of care, merged across all three source fields, one plain label each. */
export function providerCareLabels(provider: Pick<Provider, "treatmentTypes" | "levelsOfCare" | "categories">) {
  return dedupe([...provider.treatmentTypes, ...provider.levelsOfCare, ...provider.categories].map(careLabel)).map((item) => item.label);
}

/** Therapies with case-only duplicates removed ("Group Therapy" and "Group therapy"). */
export function providerTherapies(provider: Pick<Provider, "therapies">) {
  return dedupe(provider.therapies.map((value) => {
    const label = sentenceCase(value);
    return label ? { key: label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), label } : null;
  })).map((item) => item.label);
}

const POPULATIONS: Array<[RegExp, string]> = [
  [/^(adolescents|teens)$/i, "Teens"],
  [/^children$/i, "Children"],
  [/^young adults?$/i, "Young adults"],
  [/^veterans$/i, "Veterans"],
  [/^lgbtq\+?$/i, "LGBTQ+ people"],
  [/^men only$/i, "Men only"],
  [/^women only$/i, "Women only"],
  [/^spanish speaking$/i, "Spanish speakers"],
];

const SPECIALTY_NAMES: Array<[RegExp, string]> = [
  [/^mat focused$|^medication-assisted treatment$/i, "Medication-assisted treatment (MAT)"],
  [/^trauma specialized$/i, "Trauma-specialized care"],
  [/^methadone program$/i, "Methadone"],
  [/^faith based$/i, "Faith-based"],
  [/^executive$/i, "Executive program"],
  [/^therapeutic boarding$/i, "Therapeutic boarding school"],
  [/^community mental health center$/i, "Community mental health center"],
];

// Specialties that only repeat a care type already shown in the care section.
const SPECIALTY_CARE_REPEATS = /^(outpatient|residential|intensive outpatient|day treatment|partial hospitalization|virtual|telehealth available|sober living|hospital inpatient|private therapy|recovery coaching|interventionist|in home services|transitional housing|detox-focused)$/i;

/** Splits specialties into who the program serves and what it focuses on, without repeating care types. */
export function providerSpecialties(provider: Pick<Provider, "specialties">) {
  const populations: string[] = [];
  const focus: string[] = [];
  for (const raw of provider.specialties) {
    const value = raw.trim();
    if (!value || SPECIALTY_CARE_REPEATS.test(value)) continue;
    const population = POPULATIONS.find(([pattern]) => pattern.test(value));
    if (population) { if (!populations.includes(population[1])) populations.push(population[1]); continue; }
    const named = SPECIALTY_NAMES.find(([pattern]) => pattern.test(value));
    const label = named ? named[1] : sentenceCase(value);
    if (!focus.some((item) => item.toLowerCase() === label.toLowerCase())) focus.push(label);
  }
  return { populations, focus };
}

/** Plain insurance names: named plans and public programs first, general private insurance and self-pay last. */
export function providerInsuranceLabels(provider: Pick<Provider, "insurance">) {
  const labels = provider.insurance.map((item) => item === "Cash or self-pay" ? "Self-pay" : item.trim()).filter(Boolean);
  const unique = labels.filter((item, index) => labels.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === index);
  // Named plans and programs first; the general "Private insurance" and "Self-pay" go last.
  const rank = (item: string) => item === "Self-pay" ? 2 : item === "Private insurance" ? 1 : 0;
  return unique.map((item, index) => ({ item, index })).sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index).map(({ item }) => item);
}

/**
 * The street part of the address. Some source addresses already end with the city, state and ZIP
 * ("3330 N 2nd St Suite 601, Phoenix, Arizona, 85012"), which doubled the city line on the page.
 */
export function providerStreet(provider: Pick<Provider, "address" | "city">) {
  const address = provider.address?.trim();
  if (!address) return null;
  const index = address.toLowerCase().indexOf(`, ${provider.city.toLowerCase()}`);
  const street = index > 0 ? address.slice(0, index) : address;
  return street.replace(/[,\s]+$/, "") || null;
}

export function providerCityLine(provider: Pick<Provider, "city" | "state" | "postalCode">) {
  return `${provider.city}, ${provider.state}${provider.postalCode ? ` ${provider.postalCode}` : ""}`;
}

export function listWithMore(items: string[], max: number) {
  const shown = items.slice(0, max);
  const more = items.length - shown.length;
  return { shown, more };
}

/** A small OpenStreetMap view around the listing, for the map shown when there are no photos and in "Getting there". */
export function osmEmbedUrl(latitude: number, longitude: number) {
  const dLat = 0.004;
  const dLon = 0.007;
  const bbox = [longitude - dLon, latitude - dLat, longitude + dLon, latitude + dLat].map((value) => value.toFixed(5)).join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${latitude.toFixed(5)},${longitude.toFixed(5)}`;
}
