// Hub titles in the shape that wins these searches: a concrete facility count plus the current year
// ("Medicaid Rehab in Pennsylvania: 625 Facilities (2026)"). The count is the published listing total,
// never "verified", because most listings are not provider-confirmed. Each list falls back to a shorter form.

const TITLE_MAX = 60;

function firstThatFits(candidates: string[]) {
  return candidates.find((candidate) => candidate.length <= TITLE_MAX) || candidates[candidates.length - 1];
}

export function listingYear() {
  return new Date().getUTCFullYear();
}

export function stateHubTitle(total: number, stateName: string) {
  const year = listingYear();
  if (total <= 0) return firstThatFits([`Addiction Treatment Centers in ${stateName} (${year})`, `Rehab Centers in ${stateName}`]);
  const count = total.toLocaleString("en-US");
  return firstThatFits([
    `Rehab Centers in ${stateName}: ${count} Facilities (${year})`,
    `${stateName} Rehab Centers: ${count} Facilities (${year})`,
    `${count} Rehab Centers in ${stateName} (${year})`,
    `${count} Rehab Centers in ${stateName}`,
  ]);
}

export function medicaidStateTitle(total: number, stateName: string) {
  const year = listingYear();
  const count = total.toLocaleString("en-US");
  return firstThatFits([
    `Medicaid Rehab in ${stateName}: ${count} Facilities (${year})`,
    `${count} Rehabs That Take Medicaid in ${stateName} (${year})`,
    `Medicaid Rehab in ${stateName}: ${count} Facilities`,
    `${count} Medicaid Rehabs in ${stateName}`,
  ]);
}
