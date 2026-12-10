import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { IllustratedHero } from "@/components/illustrations";
import { ArrowRight } from "lucide-react";
import { getMedicaidAccessStats, type MedicaidAccessStats, type StateRow } from "@/lib/research/medicaid-access";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import { connection } from "next/server";

function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

// Every number on this page is computed from the live provider listings (refreshed hourly),
// so the study always matches the directory. Populations: U.S. Census Bureau, July 1, 2025.
export const revalidate = 3600;

const PAGE_PATH = "/research/medicaid-treatment-access";
const PAGE_TITLE = "Where Medicaid covers rehab, state by state";
const H1 = "Where Medicaid pays for addiction treatment, and where it barely does";
const PUBLISHED = "2026-12-10";

const n0 = (value: number) => value.toLocaleString("en-US");
const n2 = (value: number) => value.toFixed(2);
const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const times = (a: number, b: number) => (b > 0 ? Math.floor(a / b) : 0);

function describe(stats: MedicaidAccessStats) {
  const ranked = stats.ranked;
  const states = ranked.filter((row) => row.isState);
  const top = ranked[0];
  const lowest = ranked[ranked.length - 1];
  const lowestState = states[states.length - 1];
  const byCode = (code: string) => ranked.find((row) => row.code === code);
  const description = `${top.name} has ${n2(top.perHundredK)} Medicaid-accepting treatment centers per 100,000 people. ${lowestState.name} has ${n2(lowestState.perHundredK)}. See every state, ranked, from TreatmentLane data on ${n0(stats.allProviders)} US providers.`;
  return { ranked, states, top, lowest, lowestState, byCode, description };
}

// Builds without a database (the GitHub "Verify TreatmentLane build" check has no DATABASE_URL) render this page
// on request instead of failing the build. With a database, the page is prerendered and refreshed hourly as before.
async function loadStats() {
  if (!process.env.DATABASE_URL) await connection();
  return getMedicaidAccessStats();
}

export async function generateMetadata(): Promise<Metadata> {
  const stats = await loadStats();
  const { description } = describe(stats);
  return {
    title: { absolute: PAGE_TITLE },
    description,
    alternates: { canonical: PAGE_PATH },
    openGraph: { type: "article", url: absoluteUrl(PAGE_PATH), siteName: SITE_NAME, title: PAGE_TITLE, description },
    twitter: { card: "summary_large_image", title: PAGE_TITLE, description },
  };
}

const publisher = {
  "@type": "Organization",
  name: SITE_NAME,
  url: absoluteUrl("/"),
  logo: { "@type": "ImageObject", url: absoluteUrl("/icon.png") },
};

type BarRow = { label: string; value: number; note?: string };

function BarChart({ rows, max, caption }: { rows: BarRow[]; max: number; caption: string }) {
  return (
    <figure className="article-table">
      <div style={{ display: "grid", gap: 10 }}>
        {rows.map((row) => (
          <div key={row.label}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span>{row.label}</span>
              <strong>{row.value.toFixed(2)}{row.note ? ` ${row.note}` : ""}</strong>
            </div>
            <div style={{ background: "#eef2f5", borderRadius: 4, overflow: "hidden" }}>
              <div
                style={{
                  width: `${((row.value / max) * 100).toFixed(1)}%`,
                  background: row.note === "national average" ? "#1f5fbf" : "#2b7a78",
                  height: 14,
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

type TableRow = [string, string, string, string, string?];

const toRow = (row: StateRow, withShare = false): TableRow =>
  withShare
    ? [row.name, n2(row.perHundredK), n0(row.medicaid), n0(row.total), pct(row.acceptShare)]
    : [row.name, n2(row.perHundredK), n0(row.medicaid), n0(row.total)];

function StateTable({ rows, caption }: { rows: TableRow[]; caption?: string }) {
  return (
    <figure className="article-table">
      <div className="article-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">State</th>
              <th scope="col">Per 100,000</th>
              <th scope="col">Medicaid-accepting centers</th>
              <th scope="col">Total centers</th>
              {rows[0].length > 4 ? <th scope="col">Share of centers with insurance data that accept Medicaid</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>
                <th scope="row">{row[0]}</th>
                <td>{row[1]}</td>
                <td>{row[2]}</td>
                <td>{row[3]}</td>
                {row.length > 4 ? <td>{row[4]}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

export default async function MedicaidAccessStudyPage() {
  const stats = await loadStats();
  const { ranked, states, top, lowest, lowestState, byCode, description } = describe(stats);
  const asOf = longDate(stats.asOf);
  const topFive = ranked.slice(0, 5);
  const bottomFive = ranked.slice(-5);
  const national = stats.nationalAverage;

  // The four most populous states, and where each sits.
  const biggest = [...states].sort((a, b) => b.population - a.population).slice(0, 4);
  const biggestBelow = biggest.filter((row) => row.perHundredK < national);
  const bottomEight = ranked.slice(-8).map((row) => row.code);
  const biggestInBottomEight = biggest.filter((row) => bottomEight.includes(row.code));

  const mostCenters = [...states].sort((a, b) => b.total - a.total)[0];
  const lowestShareState = [...states].filter((row) => row.withInsurance >= 50).sort((a, b) => a.acceptShare - b.acceptShare)[0];
  const southLeader = ranked.filter((row) => row.south)[0];
  const mn = byCode("MN");
  const mo = byCode("MO");
  const thinnest = [...states].sort((a, b) => a.coverage - b.coverage)[0];
  const coverage = stats.rankedTotals.providers ? stats.rankedTotals.withInsurance / stats.rankedTotals.providers : 0;
  const acceptAll = stats.rankedTotals.withInsurance ? stats.rankedTotals.medicaid / stats.rankedTotals.withInsurance : 0;
  const chartMax = Math.max(...biggest.map((row) => row.perHundredK), national);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: H1,
    description,
    datePublished: PUBLISHED,
    dateModified: stats.asOf,
    author: { "@type": "Organization", name: "TreatmentLane Editorial Team", url: absoluteUrl("/about/editorial-standards") },
    publisher,
    inLanguage: "en-US",
    mainEntityOfPage: absoluteUrl(PAGE_PATH),
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: H1, item: absoluteUrl(PAGE_PATH) },
    ],
  };
  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumb} />
      <IllustratedHero kind="guides" kicker="Research" title={H1}>
        <p>{description}</p>
        <ul className="article-meta">
          <li>TreatmentLane data</li>
          <li>{n0(stats.allProviders)} providers</li>
          <li>Data as of {asOf}</li>
        </ul>
      </IllustratedHero>
      <div className="article-layout">
        <article className="prose">
          <div className="breadcrumb">
            <Link href="/" prefetch={false}>Home</Link>
            <span>/</span>
            <span>Research</span>
          </div>
          <div className="notice">
            Educational information only. Individual circumstances differ, and this study does not provide medical, legal, or insurance advice.
          </div>

          <p>
            Where you live changes your odds of finding a treatment center that takes Medicaid by a factor of {times(top.perHundredK, lowest.perHundredK)}.
            We analyzed {n0(stats.allProviders)} addiction and mental health treatment providers listed on TreatmentLane, and counted how many in
            each state accept Medicaid. {top.name} has {n2(top.perHundredK)} Medicaid-accepting centers per 100,000 people. {lowestState.name}, last
            among the 50 states, has {n2(lowestState.perHundredK)}.
          </p>
          <p>
            {biggestBelow.length >= 3
              ? <>The biggest states are among the worst served per person. Of the four most populous states, {listJoin(biggestBelow.map((row) => `${row.name} (${n2(row.perHundredK)})`))} fall below the national average{biggestInBottomEight.length >= 2 ? <>, and {biggestInBottomEight.length === biggestBelow.length ? (["", "", "both", "all three", "all four"][biggestInBottomEight.length] ?? "all") + " sit in the bottom eight" : listJoin(biggestInBottomEight.map((row) => row.name)) + " sit in the bottom eight"}</> : null}.</>
              : <>Of the four most populous states, {listJoin(biggest.map((row) => `${row.name} (${n2(row.perHundredK)})`))}, {biggestBelow.length} fall below the national average.</>}
            {" "}The national average is {n2(national)} Medicaid-accepting centers per 100,000 people.
          </p>

          <section id="key-findings">
            <h2>Key findings</h2>
            <ul>
              <li>
                {top.name} leads at {n2(top.perHundredK)} per 100,000, more than {times(top.perHundredK, lowest.perHundredK)} times {lowest.name} ({n2(lowest.perHundredK)})
                {lowest.code !== lowestState.code ? <> and more than {times(top.perHundredK, lowestState.perHundredK)} times {lowestState.name} ({n2(lowestState.perHundredK)})</> : null}.
              </li>
              <li>
                {lowestState.name} has the fewest Medicaid-accepting centers per person of any state, even though it has {n0(lowestState.medicaid)} of them in absolute terms.
              </li>
              <li>
                {mostCenters.name} has the most treatment centers in the country ({n0(mostCenters.total)}) but {n2(mostCenters.perHundredK)} Medicaid-accepting centers per 100,000
                {lowestShareState && lowestShareState.code === mostCenters.code
                  ? <>, and the lowest Medicaid acceptance rate of any state: {pct(mostCenters.acceptShare)} of its centers with insurance data.</>
                  : <>. {pct(mostCenters.acceptShare)} of its centers with insurance data accept Medicaid.</>}
              </li>
              <li>
                {southLeader.name}, at {n2(southLeader.perHundredK)} per 100,000, has the highest Medicaid-accepting rate in the South
                {southLeader.code !== lowestState.code ? <>, {times(southLeader.perHundredK, lowestState.perHundredK)} times {lowestState.name}</> : null}.
              </li>
              {mn && mo ? (
                <li>
                  Minnesota has {n2(mn.perHundredK / mo.perHundredK)} times as many Medicaid-accepting centers per person as neighboring Missouri: {n2(mn.perHundredK)} vs {n2(mo.perHundredK)}.
                </li>
              ) : null}
            </ul>
          </section>

          <section id="top-states">
            <h2>Top 5 states</h2>
            <StateTable rows={topFive.map((row) => toRow(row))} caption="Medicaid-accepting centers per 100,000 people, highest first." />
          </section>

          <section id="bottom-states">
            <h2>Bottom 5 states</h2>
            <StateTable rows={bottomFive.map((row) => toRow(row))} caption="Medicaid-accepting centers per 100,000 people, lowest last." />
            {lowest.code !== lowestState.code ? <p>{lowest.name} is not a state. Among the 50 states alone, {lowestState.name} is last.</p> : null}
          </section>

          <section id="charts">
            <h2>Top 5 vs bottom 5</h2>
            <BarChart
              max={top.perHundredK}
              caption={`Medicaid-accepting centers per 100,000 people. Bars are scaled to ${top.name}, the highest value.`}
              rows={[...topFive, ...bottomFive].map((row) => ({ label: row.name, value: row.perHundredK }))}
            />
            <h2>The four biggest states vs the national average</h2>
            <BarChart
              max={chartMax}
              caption={`Medicaid-accepting centers per 100,000 people. The national average is ${n2(national)}. Bars are scaled to the highest value in this chart.`}
              rows={[
                ...biggest.filter((row) => row.perHundredK >= national).map((row) => ({ label: row.name, value: row.perHundredK })),
                { label: "National average", value: national, note: "national average" },
                ...biggest.filter((row) => row.perHundredK < national).map((row) => ({ label: row.name, value: row.perHundredK })),
              ]}
            />
          </section>

          <section id="full-table">
            <h2>Every state, ranked</h2>
            <p>
              All 50 states, the District of Columbia, and Puerto Rico, sorted by Medicaid-accepting centers per 100,000 people,
              highest first. In total, {n0(stats.rankedTotals.medicaid)} Medicaid-accepting centers were counted across the ranked states, out of {n0(stats.rankedTotals.providers)} listed
              providers. Of the {n0(stats.rankedTotals.withInsurance)} providers with any insurance information recorded, {pct(acceptAll)} accept Medicaid.
            </p>
            <StateTable rows={ranked.map((row) => toRow(row, true))} caption="Share is the share of centers with insurance data that accept Medicaid." />
          </section>

          <section id="method">
            <h2>Method</h2>
            <ul>
              <li>
                Source: TreatmentLane&apos;s own provider database, {n0(stats.allProviders)} published providers, read {asOf}. The numbers on this page update
                hourly from the live directory. A center counts as Medicaid-accepting if its insurance field lists &ldquo;Medicaid&rdquo; or
                &ldquo;Medi-Cal&rdquo; (California&apos;s Medicaid program). {n0(stats.mediCalOnly)} centers list Medi-Cal without Medicaid and would otherwise be missed.
              </li>
              <li>Populations: U.S. Census Bureau, July 1, 2025 estimates (NST-EST2025-POP).</li>
              <li>
                Insurance information is recorded for {n0(stats.rankedTotals.withInsurance)} of {n0(stats.rankedTotals.providers)} providers in the ranked states ({pct(coverage)}). The
                remaining {pct(1 - coverage)} have no insurance data at all, so the per-100,000 figures are a floor: the true count is higher wherever
                insurance data is missing. {thinnest.name} is thinnest ({pct(thinnest.coverage)} coverage).
              </li>
              <li>
                The database records whether a center lists Medicaid as accepted, not whether it currently has open beds, what it charges,
                or whether it is in network for a specific Medicaid plan. Counts are listings, not capacity.
              </li>
              {stats.excluded.length ? (
                <li>
                  {listJoin(stats.excluded.map((row) => `${row.name} (${n0(row.total)} ${row.total === 1 ? "center" : "centers"})`))} {stats.excluded.length === 1 ? "is" : "are"} excluded
                  from the per-capita ranking because no July 2025 population estimate is published for {stats.excluded.length === 1 ? "it" : "them"} in the same series.
                </li>
              ) : null}
            </ul>
          </section>

          <section id="related-pages">
            <h2>Related pages</h2>
            <ul>
              <li><Link href="/guides/how-much-does-rehab-cost" prefetch={false}>How much does rehab cost?</Link></li>
              <li><Link href="/guides/does-insurance-cover-addiction-treatment" prefetch={false}>Does insurance cover addiction treatment?</Link></li>
              <li><Link href="/guides/paying-for-rehab-without-insurance" prefetch={false}>Paying for rehab without insurance</Link></li>
              <li><Link href="/insurance/aetna" prefetch={false}>Does Aetna cover addiction treatment?</Link></li>
              <li><Link href="/insurance/medicaid/texas" prefetch={false}>Texas Medicaid and addiction treatment</Link></li>
              <li><Link href="/insurance/medicaid/california" prefetch={false}>Medi-Cal and addiction treatment in California</Link></li>
              <li><Link href="/insurance/medicaid/florida" prefetch={false}>Florida Medicaid and addiction treatment</Link></li>
              <li><Link href="/insurance/medicaid/new-york" prefetch={false}>New York Medicaid and addiction treatment</Link></li>
              <li><Link href="/directory" prefetch={false}>Browse the TreatmentLane directory</Link></li>
              <li><Link href="/locations/texas" prefetch={false}>Treatment centers in Texas</Link></li>
              <li><Link href="/locations/california" prefetch={false}>Treatment centers in California</Link></li>
              <li><Link href="/locations/florida" prefetch={false}>Treatment centers in Florida</Link></li>
              <li><Link href="/locations/alaska" prefetch={false}>Treatment centers in Alaska</Link></li>
            </ul>
          </section>

          <h2>Sources</h2>
          <ul>
            <li>TreatmentLane provider database, {n0(stats.allProviders)} published providers, read {asOf}.</li>
            <li>U.S. Census Bureau, Annual Estimates of the Resident Population, July 1, 2025 (NST-EST2025-POP).</li>
          </ul>
        </article>

        <aside className="article-aside">
          <nav aria-label="On this page">
            <h2>On this page</h2>
            <ol>
              <li><a href="#key-findings">Key findings</a></li>
              <li><a href="#top-states">Top 5 states</a></li>
              <li><a href="#bottom-states">Bottom 5 states</a></li>
              <li><a href="#charts">Charts</a></li>
              <li><a href="#full-table">Every state, ranked</a></li>
              <li><a href="#method">Method</a></li>
              <li><a href="#related-pages">Related pages</a></li>
            </ol>
          </nav>
          <div className="article-cta">
            <h2>Next step</h2>
            <p>Compare treatment centers in your state, filtered by insurance, level of care, and location.</p>
            <Link className="button" href="/directory" prefetch={false}>
              Browse the directory <ArrowRight size={16} />
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
