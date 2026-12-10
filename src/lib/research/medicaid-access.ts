import "server-only";

import { getDatabase } from "@/lib/db";

// Live numbers for the Medicaid access study (/research/medicaid-treatment-access).
// Counts come from the published provider listings at request time (the page revalidates hourly),
// so the study always matches the directory. Populations are fixed Census figures.

// U.S. Census Bureau, Annual Estimates of the Resident Population, July 1, 2025 (NST-EST2025-POP, Jan 2026).
export const POPULATION_2025: Record<string, { name: string; population: number; south?: boolean }> = {
  AL: { name: "Alabama", population: 5193088, south: true },
  AK: { name: "Alaska", population: 737270 },
  AZ: { name: "Arizona", population: 7623818 },
  AR: { name: "Arkansas", population: 3114791, south: true },
  CA: { name: "California", population: 39355309 },
  CO: { name: "Colorado", population: 6012561 },
  CT: { name: "Connecticut", population: 3688496 },
  DE: { name: "Delaware", population: 1059952, south: true },
  DC: { name: "District of Columbia", population: 693645 },
  FL: { name: "Florida", population: 23462518, south: true },
  GA: { name: "Georgia", population: 11302748, south: true },
  HI: { name: "Hawaii", population: 1432820 },
  ID: { name: "Idaho", population: 2029733 },
  IL: { name: "Illinois", population: 12719141 },
  IN: { name: "Indiana", population: 6973333 },
  IA: { name: "Iowa", population: 3238387 },
  KS: { name: "Kansas", population: 2977220 },
  KY: { name: "Kentucky", population: 4606864, south: true },
  LA: { name: "Louisiana", population: 4618189, south: true },
  ME: { name: "Maine", population: 1414874 },
  MD: { name: "Maryland", population: 6265347, south: true },
  MA: { name: "Massachusetts", population: 7154084 },
  MI: { name: "Michigan", population: 10127884 },
  MN: { name: "Minnesota", population: 5830405 },
  MS: { name: "Mississippi", population: 2954160, south: true },
  MO: { name: "Missouri", population: 6270541 },
  MT: { name: "Montana", population: 1144694 },
  NE: { name: "Nebraska", population: 2018006 },
  NV: { name: "Nevada", population: 3282188 },
  NH: { name: "New Hampshire", population: 1415342 },
  NJ: { name: "New Jersey", population: 9548215 },
  NM: { name: "New Mexico", population: 2125498 },
  NY: { name: "New York", population: 20002427 },
  NC: { name: "North Carolina", population: 11197968, south: true },
  ND: { name: "North Dakota", population: 799358 },
  OH: { name: "Ohio", population: 11900510 },
  OK: { name: "Oklahoma", population: 4123288, south: true },
  OR: { name: "Oregon", population: 4273586 },
  PA: { name: "Pennsylvania", population: 13059432 },
  RI: { name: "Rhode Island", population: 1114521 },
  SC: { name: "South Carolina", population: 5570274, south: true },
  SD: { name: "South Dakota", population: 935094 },
  TN: { name: "Tennessee", population: 7315076, south: true },
  TX: { name: "Texas", population: 31709821, south: true },
  UT: { name: "Utah", population: 3538904 },
  VT: { name: "Vermont", population: 644663 },
  VA: { name: "Virginia", population: 8880107, south: true },
  WA: { name: "Washington", population: 8001020 },
  WV: { name: "West Virginia", population: 1766147, south: true },
  WI: { name: "Wisconsin", population: 5972787 },
  WY: { name: "Wyoming", population: 588753 },
  PR: { name: "Puerto Rico", population: 3184835 },
};

export const TERRITORY_NAMES: Record<string, string> = { GU: "Guam", VI: "U.S. Virgin Islands", MP: "Northern Mariana Islands", AS: "American Samoa" };

export type StateRow = {
  code: string;
  name: string;
  population: number;
  total: number;
  withInsurance: number;
  medicaid: number;
  perHundredK: number;
  /** Share of centers with insurance data that accept Medicaid, 0 to 1. */
  acceptShare: number;
  /** Share of centers that have any insurance data, 0 to 1. */
  coverage: number;
  isState: boolean;
  south: boolean;
};

export type MedicaidAccessStats = {
  asOf: string;
  allProviders: number;
  ranked: StateRow[];
  rankedTotals: { providers: number; withInsurance: number; medicaid: number; population: number };
  nationalAverage: number;
  mediCalOnly: number;
  excluded: { name: string; total: number }[];
};

export async function getMedicaidAccessStats(): Promise<MedicaidAccessStats> {
  const sql = getDatabase();
  if (!sql) throw new Error("Database unavailable");
  const rows = await sql`select state,
      count(*)::int as total,
      count(*) filter (where cardinality(insurance) > 0)::int as with_insurance,
      count(*) filter (where 'Medicaid' = any(insurance) or 'Medi-Cal' = any(insurance))::int as medicaid,
      count(*) filter (where 'Medi-Cal' = any(insurance) and not ('Medicaid' = any(insurance)))::int as medi_cal_only
    from providers where publication_status = 'published'
    group by state`;
  let allProviders = 0;
  let mediCalOnly = 0;
  const ranked: StateRow[] = [];
  const excluded: { name: string; total: number }[] = [];
  for (const row of rows) {
    const code = String(row.state).toUpperCase();
    const total = Number(row.total);
    allProviders += total;
    mediCalOnly += Number(row.medi_cal_only);
    const meta = POPULATION_2025[code];
    if (!meta) {
      if (TERRITORY_NAMES[code]) excluded.push({ name: TERRITORY_NAMES[code], total });
      continue;
    }
    const medicaid = Number(row.medicaid);
    const withInsurance = Number(row.with_insurance);
    ranked.push({
      code,
      name: meta.name,
      population: meta.population,
      total,
      withInsurance,
      medicaid,
      perHundredK: (medicaid / meta.population) * 100_000,
      acceptShare: withInsurance ? medicaid / withInsurance : 0,
      coverage: total ? withInsurance / total : 0,
      isState: code !== "DC" && code !== "PR",
      south: Boolean(meta.south),
    });
  }
  ranked.sort((a, b) => b.perHundredK - a.perHundredK);
  excluded.sort((a, b) => b.total - a.total);
  const rankedTotals = ranked.reduce(
    (sum, row) => ({
      providers: sum.providers + row.total,
      withInsurance: sum.withInsurance + row.withInsurance,
      medicaid: sum.medicaid + row.medicaid,
      population: sum.population + row.population,
    }),
    { providers: 0, withInsurance: 0, medicaid: 0, population: 0 },
  );
  return {
    asOf: new Date().toISOString().slice(0, 10),
    allProviders,
    ranked,
    rankedTotals,
    nationalAverage: (rankedTotals.medicaid / rankedTotals.population) * 100_000,
    mediCalOnly,
    excluded,
  };
}
