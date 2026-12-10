// Target path in repo: src/app/research/medicaid-treatment-access/page.tsx
// Prepared 2026-12-10 as a change-set file. NOT yet pushed: the repo clone
// failed an execution-risk check, so no PR was opened (see build note).
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { IllustratedHero } from "@/components/illustrations";
import { ArrowRight } from "lucide-react";
import { absoluteUrl, SITE_NAME } from "@/lib/site";

export const revalidate = 3600;

const PAGE_PATH = "/research/medicaid-treatment-access";
const PAGE_TITLE = "Where Medicaid covers rehab, state by state";
const PAGE_DESCRIPTION =
  "Alaska has 12.75 Medicaid-accepting treatment centers per 100,000 people. Texas has 1.67. See every state, ranked, from TreatmentLane data on 33,317 US providers.";
const H1 = "Where Medicaid pays for addiction treatment, and where it barely does";

export const metadata: Metadata = {
  // seo_title is written to fit search results, so the site-name suffix is skipped.
  title: { absolute: PAGE_TITLE },
  description: PAGE_DESCRIPTION,
  alternates: { canonical: PAGE_PATH },
  openGraph: {
    type: "article",
    url: absoluteUrl(PAGE_PATH),
    siteName: SITE_NAME,
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: PAGE_TITLE, description: PAGE_DESCRIPTION },
};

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

const topFive: Array<[string, string, string, string]> = [
  ["Alaska", "12.75", "94", "159"],
  ["Vermont", "12.56", "81", "122"],
  ["Maine", "12.51", "177", "316"],
  ["Idaho", "11.68", "237", "344"],
  ["Kentucky", "11.35", "523", "906"],
];

const bottomFive: Array<[string, string, string, string]> = [
  ["Alabama", "2.85", "148", "266"],
  ["Florida", "2.24", "525", "1,510"],
  ["Georgia", "2.05", "232", "669"],
  ["Texas", "1.67", "530", "1,363"],
  ["Puerto Rico", "1.57", "50", "128"],
];

// Full 52-row table, in CSV order (Medicaid-accepting centers per 100,000, highest first).
// Columns: state, per 100,000, Medicaid-accepting centers, total centers, share of centers
// with insurance data that accept Medicaid. Source: data-story-2026-12-10.csv.
const fullTable: Array<[string, string, string, string, string]> = [
  ["Alaska", "12.75", "94", "159", "86.2%"],
  ["Vermont", "12.56", "81", "122", "93.1%"],
  ["Maine", "12.51", "177", "316", "91.2%"],
  ["Idaho", "11.68", "237", "344", "94.8%"],
  ["Kentucky", "11.35", "523", "906", "88.2%"],
  ["Maryland", "10.12", "634", "979", "91.6%"],
  ["West Virginia", "9.68", "171", "268", "93.4%"],
  ["Montana", "9.61", "110", "199", "90.9%"],
  ["Minnesota", "9.07", "529", "941", "85.2%"],
  ["North Dakota", "8.63", "69", "130", "84.1%"],
  ["Utah", "8.59", "304", "657", "73.8%"],
  ["Wyoming", "7.81", "46", "77", "95.8%"],
  ["Iowa", "7.72", "250", "414", "95.1%"],
  ["Ohio", "7.21", "858", "1,405", "91.3%"],
  ["Indiana", "7.10", "495", "840", "85.8%"],
  ["Arkansas", "7.06", "220", "387", "84.9%"],
  ["New Mexico", "6.96", "148", "243", "95.5%"],
  ["New Hampshire", "6.92", "98", "218", "74.8%"],
  ["South Dakota", "6.84", "64", "105", "83.1%"],
  ["Pennsylvania", "6.76", "883", "1,457", "84.7%"],
  ["Nebraska", "6.64", "134", "230", "89.3%"],
  ["Wisconsin", "6.61", "395", "808", "81.4%"],
  ["Rhode Island", "6.55", "73", "121", "94.8%"],
  ["Massachusetts", "6.15", "440", "942", "80.3%"],
  ["Arizona", "6.06", "462", "968", "77.8%"],
  ["Kansas", "5.58", "166", "300", "82.6%"],
  ["Connecticut", "5.56", "205", "421", "81.7%"],
  ["Oregon", "5.41", "231", "470", "85.2%"],
  ["Delaware", "5.28", "56", "120", "82.4%"],
  ["Louisiana", "5.20", "240", "413", "86.6%"],
  ["Tennessee", "5.18", "379", "811", "70.3%"],
  ["Virginia", "5.07", "450", "701", "84.0%"],
  ["New York", "5.02", "1,005", "1,790", "93.1%"],
  ["Michigan", "4.75", "481", "851", "89.2%"],
  ["Nevada", "4.72", "155", "270", "80.7%"],
  ["Colorado", "4.64", "279", "674", "72.7%"],
  ["New Jersey", "4.48", "428", "912", "70.5%"],
  ["District of Columbia", "4.47", "31", "60", "96.9%"],
  ["North Carolina", "4.37", "489", "986", "81.6%"],
  ["Illinois", "4.28", "545", "1,233", "70.7%"],
  ["Washington", "4.27", "342", "752", "81.6%"],
  ["Oklahoma", "4.24", "175", "337", "87.9%"],
  ["Missouri", "4.05", "254", "533", "76.7%"],
  ["Mississippi", "3.89", "115", "227", "77.7%"],
  ["California", "3.08", "1,212", "3,825", "52.9%"],
  ["South Carolina", "2.94", "164", "296", "86.3%"],
  ["Hawaii", "2.86", "41", "152", "78.8%"],
  ["Alabama", "2.85", "148", "266", "77.1%"],
  ["Florida", "2.24", "525", "1,510", "58.1%"],
  ["Georgia", "2.05", "232", "669", "58.1%"],
  ["Texas", "1.67", "530", "1,363", "62.6%"],
  ["Puerto Rico", "1.57", "50", "128", "55.6%"],
];

function StateTable({ rows, caption }: { rows: Array<[string, string, string, string, string?]>; caption?: string }) {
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

export default function MedicaidAccessStudyPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: H1,
    description: PAGE_DESCRIPTION,
    datePublished: "2026-12-10",
    dateModified: "2026-12-10",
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
        <p>{PAGE_DESCRIPTION}</p>
        <ul className="article-meta">
          <li>TreatmentLane data</li>
          <li>33,317 providers</li>
          <li>Data as of December 10, 2026</li>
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
            Where you live changes your odds of finding a treatment center that takes Medicaid by a factor of eight. We analyzed 33,317
            addiction and mental health treatment providers listed on TreatmentLane, and counted how many in each state accept Medicaid.
            Alaska has 12.75 Medicaid-accepting centers per 100,000 people. Texas, last among the 50 states, has 1.67.
          </p>
          <p>
            The biggest states are among the worst served per person. Texas (1.67), Georgia (2.05), Florida (2.24), and California (3.08)
            all sit in the bottom eight, while the top five are all small states. The national average is 4.76 Medicaid-accepting centers
            per 100,000 people.
          </p>

          <section id="key-findings">
            <h2>Key findings</h2>
            <ul>
              <li>Alaska leads at 12.75 per 100,000, more than 8 times Puerto Rico (1.57) and more than 7 times Texas (1.67).</li>
              <li>Texas has the fewest Medicaid-accepting centers per person of any state, even though it has 530 of them in absolute terms.</li>
              <li>
                California has the most treatment centers in the country (3,825) but only 3.08 Medicaid-accepting centers per 100,000,
                and the lowest Medicaid acceptance rate of any state: 52.9% of its centers with insurance data.
              </li>
              <li>Kentucky, at 11.35 per 100,000, has the highest Medicaid-accepting rate in the South, nearly 7 times Texas.</li>
              <li>
                Minnesota has more than twice as many Medicaid-accepting centers per person as neighboring Missouri: 9.07 vs 4.05.
              </li>
            </ul>
          </section>

          <section id="top-states">
            <h2>Top 5 states</h2>
            <StateTable rows={topFive} caption="Medicaid-accepting centers per 100,000 people, highest first." />
          </section>

          <section id="bottom-states">
            <h2>Bottom 5 states</h2>
            <StateTable rows={bottomFive} caption="Medicaid-accepting centers per 100,000 people, lowest first." />
            <p>Puerto Rico is a territory, not a state. Among the 50 states alone, Texas is last.</p>
          </section>

          <section id="charts">
            <h2>Top 5 vs bottom 5</h2>
            <BarChart
              max={12.75}
              caption="Medicaid-accepting centers per 100,000 people. Bars are scaled to Alaska, the highest value."
              rows={[
                { label: "Alaska", value: 12.75 },
                { label: "Vermont", value: 12.56 },
                { label: "Maine", value: 12.51 },
                { label: "Idaho", value: 11.68 },
                { label: "Kentucky", value: 11.35 },
                { label: "Alabama", value: 2.85 },
                { label: "Florida", value: 2.24 },
                { label: "Georgia", value: 2.05 },
                { label: "Texas", value: 1.67 },
                { label: "Puerto Rico", value: 1.57 },
              ]}
            />
            <h2>The four biggest states vs the national average</h2>
            <BarChart
              max={5.02}
              caption="Medicaid-accepting centers per 100,000 people. The national average is 4.76. Bars are scaled to New York, the highest value in this chart."
              rows={[
                { label: "New York", value: 5.02 },
                { label: "National average", value: 4.76, note: "national average" },
                { label: "California", value: 3.08 },
                { label: "Florida", value: 2.24 },
                { label: "Texas", value: 1.67 },
              ]}
            />
          </section>

          <section id="full-table">
            <h2>Every state, ranked</h2>
            <p>
              All 50 states, the District of Columbia, and Puerto Rico, sorted by Medicaid-accepting centers per 100,000 people,
              highest first. In total, 16,423 Medicaid-accepting centers were counted across the ranked states, out of 33,306 listed
              providers. Of the 21,095 providers with any insurance information recorded, 77.9% accept Medicaid.
            </p>
            <StateTable rows={fullTable} caption="Share is the share of centers with insurance data that accept Medicaid." />
          </section>

          <section id="method">
            <h2>Method</h2>
            <ul>
              <li>
                Source: TreatmentLane&apos;s own provider database, 33,317 providers, read December 10, 2026. A center counts as
                Medicaid-accepting if its insurance field lists &ldquo;Medicaid&rdquo; or &ldquo;Medi-Cal&rdquo; (California&apos;s Medicaid
                program). 351 centers list Medi-Cal without Medicaid and would otherwise be missed.
              </li>
              <li>Populations: U.S. Census Bureau July 1, 2025 estimates.</li>
              <li>
                Insurance information is recorded for 21,095 of 33,306 providers in the ranked states (63.3%). The remaining 36.7% have
                no insurance data at all, so the per-100,000 figures are a floor: the true count is higher wherever insurance data is
                missing. Hawaii is thinnest (34.2% coverage).
              </li>
              <li>
                The database records whether a center lists Medicaid as accepted, not whether it currently has open beds, what it charges,
                or whether it is in network for a specific Medicaid plan. Counts are listings, not capacity.
              </li>
              <li>
                Guam (5 centers), U.S. Virgin Islands (4), and Northern Mariana Islands (2) are excluded from the per-capita ranking
                because no July 2025 population estimate is published for them.
              </li>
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
            <li>TreatmentLane provider database, 33,317 providers, read December 10, 2026.</li>
            <li>U.S. Census Bureau, July 1, 2025 population estimates.</li>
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
