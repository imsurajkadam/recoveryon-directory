import type { Provider } from "@/lib/types";
import { providerCareItems } from "@/lib/provider-display";
import { formatPhone } from "@/lib/phone";

type ProviderMetadataCopy = {
  title: string;
  description: string;
};

export function getLifeStanceOrganizationMetadata(organizationSlug: string, locationCount: number): ProviderMetadataCopy | null {
  if (organizationSlug !== "lifestance-health") return null;

  return {
    title: `LifeStance Health: ${locationCount.toLocaleString("en-US")} Locations and Insurance`,
    description: `Compare ${locationCount.toLocaleString("en-US")} LifeStance Health locations, services, insurance information, source details, and contact options on TreatmentLane.`,
  };
}

// Click-led metadata for every provider location page. Titles lead with the name people search,
// then the city, then what they want to know before calling (insurance, phone). No street address
// in the title: it pushed the useful part past Google's ~60-character cut-off. Descriptions lead with
// concrete details from the provider record; nothing is invented.
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;

function shortStreet(address: string | null) {
  if (!address) return null;
  const street = address.split(",")[0].trim()
    .replace(/\b(Street)\b/i, "St").replace(/\b(Avenue)\b/i, "Ave").replace(/\b(Road)\b/i, "Rd")
    .replace(/\b(Boulevard)\b/i, "Blvd").replace(/\b(Drive)\b/i, "Dr").replace(/\b(Suite|Ste)\b.*$/i, "").trim();
  return street.length >= 4 && street.length <= 24 ? street : null;
}

function listOf(items: string[], max: number) {
  const values = items.map((item) => item.trim()).filter(Boolean).slice(0, max);
  if (values.length <= 1) return values[0] || "";
  return `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;
}

function fits(text: string, max: number) {
  return text.length <= max;
}

// Payers people search for by name. Titles name the plan ("Takes Medicaid & Medicare") instead of a generic
// "Insurance": a searcher checking coverage sees the answer before the click. Self-pay is never a hook.
const PAYER_ORDER = ["Medicaid", "Medicare", "TRICARE"];

function titlePayers(insurance: string[]) {
  const named = insurance.map((item) => item.trim()).filter((item) => item && item !== "Cash or self-pay" && item !== "Private insurance");
  const ranked = [
    ...PAYER_ORDER.filter((payer) => named.some((item) => item.toLowerCase() === payer.toLowerCase())),
    ...named.filter((item) => !PAYER_ORDER.some((payer) => payer.toLowerCase() === item.toLowerCase())),
  ];
  if (insurance.includes("Private insurance")) ranked.push("Private Insurance");
  return ranked.filter((item, index) => ranked.indexOf(item) === index);
}

// Plain words for the snippet: "detox, IOP and outpatient care", never the raw feed label
// ("withdrawal management / detox", "licensed primary mental health").
const CARE_SNIPPET: Record<string, string> = {
  detox: "detox", inpatient: "inpatient care", hospital: "hospital-based care", residential: "residential treatment",
  php: "partial hospitalization (PHP)", iop: "intensive outpatient (IOP)", outpatient: "outpatient care",
  telehealth: "telehealth", "sober-living": "sober living", "mental-health": "mental health care",
  "recovery-support": "recovery support", therapy: "counseling", intervention: "intervention services",
  "in-home": "in-home care", "support-groups": "support groups",
};

export function getProviderCtrMetadata(provider: Provider): ProviderMetadataCopy {
  const name = provider.name.trim();
  const state = provider.state.trim();
  const nameHasCity = name.toLowerCase().includes(provider.city.toLowerCase());
  const place = nameHasCity ? state : `${provider.city}, ${state}`;
  const join = nameHasCity ? ", " : " ";
  const street = provider.organizationLocationCount > 1 ? shortStreet(provider.address) : null;
  const verified = provider.verificationStatus !== "listed";
  const hasInsurance = provider.insurance.length > 0;
  const hasPhone = Boolean(provider.phone);
  const payers = titlePayers(provider.insurance);
  const hooks = [
    payers.length >= 2 ? `Takes ${payers[0]} & ${payers[1]}` : null,
    payers.length >= 1 ? `Takes ${payers[0]}` : null,
    payers.length >= 2 ? `${payers[0]} & ${payers[1]}` : null,
    payers.length >= 1 && hasPhone ? `${payers[0]} & Phone` : null,
    payers.length >= 1 ? payers[0] : null,
    hasInsurance && hasPhone ? (verified ? "Verified Insurance & Phone" : "Insurance, Services & Phone") : null,
    hasInsurance && hasPhone ? "Insurance & Phone" : null,
    hasInsurance ? "Insurance & Services" : null,
    hasPhone ? "Phone & Services" : null,
    hasInsurance ? "Insurance" : null,
    hasPhone ? "Phone" : null,
    "Services",
  ].filter((hook): hook is string => Boolean(hook));
  const places = street ? [`${street}, ${place}`, place] : [place];
  // The strongest hook wins; the street is added only when it fits alongside that same hook.
  let title = "";
  for (const hook of hooks) {
    for (const where of places) {
      const candidate = `${name}${where === place ? join : " "}${where}: ${hook}`;
      if (fits(candidate, TITLE_MAX)) { title = candidate; break; }
    }
    if (title) break;
  }
  if (!title) title = fits(`${name}${join}${place}`, TITLE_MAX) ? `${name}${join}${place}` : name;

  const care = listOf(providerCareItems(provider).map((item) => CARE_SNIPPET[item.key] || item.label.toLowerCase()), 3);
  const careShort = listOf(providerCareItems(provider).map((item) => CARE_SNIPPET[item.key] || item.label.toLowerCase()), 2);
  const plainInsurance = provider.insurance.map((item) => item === "Private insurance" ? "private insurance" : item === "Cash or self-pay" ? "self-pay" : item);
  const phone = provider.phone ? formatPhone(provider.phone) : null;
  const lead = (careText: string) => `${name} in ${provider.city}, ${state}${careText ? ` offers ${careText}` : ""}.`;
  const takes = (count: number) => plainInsurance.length ? `Takes ${listOf(plainInsurance, count)}.` : "";
  const close = phone ? `Call ${phone} or compare reviews and services first.` : "Compare insurance, services and reviews before you call.";
  const shortClose = phone ? `Call ${phone}.` : "";
  // Longest honest version that fits: every fact comes from the provider record.
  const candidates = [
    [lead(care), takes(3), close],
    [lead(careShort), takes(3), close],
    [lead(careShort), takes(2), close],
    [lead(careShort), takes(2), shortClose],
    [lead(careShort), shortClose],
    [lead(""), shortClose],
  ].map((parts) => parts.filter(Boolean).join(" "));
  const description = candidates.find((candidate) => fits(candidate, DESCRIPTION_MAX)) || candidates[candidates.length - 1];
  return { title, description };
}

// Click-led metadata for multi-location organization pages, generalizing
// the LifeStance organization test copy to every organization.
export function getOrganizationCtrMetadata(organizationSlug: string, name: string, locationCount: number): ProviderMetadataCopy {
  const lifestance = getLifeStanceOrganizationMetadata(organizationSlug, locationCount);
  if (lifestance) return lifestance;
  const count = locationCount.toLocaleString("en-US");
  // Longest hook that fits, so the title is never cut with "..." by fitSeoTitle.
  const titleCandidates = [
    `${name}: ${count} Locations, Insurance & Contact`,
    `${name}: ${count} Locations & Insurance`,
    `${name}: ${count} Locations`,
    `${name} Locations`,
  ];
  return {
    title: titleCandidates.find((candidate) => fits(candidate, TITLE_MAX)) || name,
    description: `Compare ${count} ${name} locations on TreatmentLane. View services, insurance information, verified contact details, and source evidence for each location before you call.`,
  };
}
