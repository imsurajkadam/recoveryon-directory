import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, ClipboardCheck, MapPinned, PhoneCall, ShieldCheck } from "lucide-react";
import { careAccentStyle, getCareVisual } from "@/components/care-visuals";
import { IntroVideo, INTRO_VIDEO, introVideoJsonLd } from "@/components/intro-video";
import { JsonLd } from "@/components/json-ld";
import { SearchForm } from "@/components/search-form";
import { careCategories, featuredStateCodes, guides, states } from "@/lib/content";
import { insurers } from "@/lib/insurance-data";
import { ProviderCard } from "@/components/provider-card";
import { VerifiedTick } from "@/components/verified-tick";
import { searchProviders } from "@/lib/providers";
import { withQuestionMark } from "@/lib/text-question";
import type { Provider } from "@/lib/types";

export const revalidate = 86400;

/** Brand key from the first significant word of the name, so sister brands of one operator count as one. */
function brandKey(name: string) {
  return name.toLowerCase().replace(/^the\s+/, "").split(/[^a-z0-9]+/).filter(Boolean)[0] || name;
}

/** One well-documented listing per brand, so a single multi-site operator cannot fill the homepage. */
async function getHomeListings(): Promise<{ listings: Provider[]; total: number; verifiedTotal: number }> {
  try {
    const [top, verified] = await Promise.all([
      searchProviders({ pageSize: 100 }),
      searchProviders({ verified: true, pageSize: 1, countOnly: true }),
    ]);
    const seen = new Set<string>();
    const listings = top.providers.filter((provider) => {
      const key = brandKey(provider.name);
      if (!provider.featuredImageUrl || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6);
    return { listings, total: top.total, verifiedTotal: verified.total };
  } catch {
    return { listings: [], total: 0, verifiedTotal: 0 };
  }
}

export const metadata: Metadata = {
  title: { absolute: "Find and Compare Addiction Treatment Centers in the US" },
  description: "Compare addiction treatment, detox, and mental health centers in all 50 states, with services, insurance, costs, and contact details. Free for families.",
  alternates: { canonical: "/" },
};


export default async function Home() {
  const { listings, total, verifiedTotal } = await getHomeListings();
  const featuredStates = states.filter((state) => featuredStateCodes.includes(state.code));
  return (
    <>
      <section className="hero">
        <div className="hero-orb hero-orb-one" />
        <div className="hero-orb hero-orb-two" />
        <div className="shell hero-inner">
          <span className="kicker"><ShieldCheck size={16} /> Clear information. Better questions. Safer decisions.</span>
          <h1>Find recovery support with more confidence.</h1>
          <p className="hero-copy">Search {total ? `${total.toLocaleString("en-US")} ` : ""}treatment, detox, therapy, sober living, and recovery listings across the United States. See how each listing was reviewed.</p>
          <SearchForm />
          <div className="popular-links"><span>Explore:</span>{careCategories.slice(0, 5).map((category) => <Link key={category.slug} href={`/care/${category.slug}`} prefetch={false}>{category.shortName}</Link>)}</div>
        </div>
      </section>

      <section className="trust-strip" aria-label="TreatmentLane principles">
        <div className="shell trust-grid">
          <div><ClipboardCheck /><span><strong>{total ? `${total.toLocaleString("en-US")} listings` : "Nationwide listings"}</strong><small>All 50 states, searchable by care, city, and insurance</small></span></div>
          <div><VerifiedTick size={30} /><span><strong>{verifiedTotal ? `${verifiedTotal.toLocaleString("en-US")} provider-verified` : "Provider-verified listings"}</strong><small>Claimed and confirmed by the provider, marked with a blue tick</small></span></div>
          <div><BadgeCheck /><span><strong>No hidden paid ranking</strong><small>Paid placements are always labeled Featured</small></span></div>
        </div>
      </section>

      <section className="section section-video" aria-labelledby="intro-video-heading">
        <JsonLd data={introVideoJsonLd()} />
        <div className="shell video-split">
          <div>
            <span className="kicker plain">Watch in 1 minute</span>
            <h2 id="intro-video-heading">New here? See how TreatmentLane works</h2>
            <p className="lead">A short, plain-language tour of how to find, compare, and contact treatment, for free.</p>
            <ul className="check-list">
              <li><Check /> Search {total ? `${Math.floor(total / 1000).toLocaleString("en-US")},000+` : "thousands of"} listings by city, care type, and insurance</li>
              <li><Check /> See phone numbers, services, and how each listing was checked</li>
              <li><Check /> Learn the basics with free, plain-language guides</li>
            </ul>
            <Link className="text-link" href={INTRO_VIDEO.watchPath} prefetch={false}>Watch with transcript <ArrowRight size={16} /></Link>
          </div>
          <IntroVideo />
        </div>
      </section>

      {listings.length ? <section className="section section-listings section-home-listings" id="listings">
        <div className="shell">
          <div className="section-heading"><div><span className="kicker plain">Start comparing</span><h2>Well-documented listings to start with</h2><p>Ordered by source evidence, profile completeness, and verification. Open a profile for services, insurance, and contact details.</p></div><Link className="text-link" href="/directory" prefetch={false}>Browse all {total.toLocaleString("en-US")} listings <ArrowRight size={17} /></Link></div>
          <div className="provider-grid">{listings.map((provider) => <ProviderCard key={provider.id} provider={provider} layout="tile" />)}</div>
        </div>
      </section> : null}

      <section className="section">
        <div className="shell">
          <div className="section-heading"><div><span className="kicker plain">Types of support</span><h2>Start with the care you are looking for</h2><p>Understand the main options, then compare organizations that fit your location and needs.</p></div><Link className="text-link" href="/care" prefetch={false}>View all care types <ArrowRight size={17} /></Link></div>
          <div className="category-grid">
            {careCategories.map((category) => {
              const { Icon } = getCareVisual(category.slug);
              return <Link className="category-card care-card" style={careAccentStyle(category.slug)} key={category.slug} href={`/care/${category.slug}`} prefetch={false}><span className="care-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.8} /></span><h3>{category.name}</h3><p>{category.description}</p><span className="card-link">Explore <ArrowRight size={16} /></span></Link>;
            })}
          </div>
        </div>
      </section>

      <section className="section section-tint">
        <div className="shell split-layout">
          <div>
            <span className="kicker plain">A clearer process</span>
            <h2>Know what to check before you call</h2>
            <p className="lead">Treatment decisions can feel urgent. TreatmentLane is designed to slow down the confusion, not the help.</p>
            <ul className="check-list">
              <li><Check /> Understand the level of care and who provides it</li>
              <li><Check /> Confirm licensing, accreditation, and credentials</li>
              <li><Check /> Ask for written insurance and cost information</li>
              <li><Check /> See when important listing details were last reviewed</li>
            </ul>
            <Link className="button button-secondary" href="/how-we-verify" prefetch={false}>How our verification works</Link>
          </div>
          <div className="steps-card">
            <div><span>1</span><h3>Search</h3><p>Choose a service and location.</p></div>
            <div><span>2</span><h3>Review</h3><p>Compare details, sources, and verification labels.</p></div>
            <div><span>3</span><h3>Confirm</h3><p>Contact providers and insurers directly before deciding.</p></div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <div className="section-heading"><div><span className="kicker plain">Browse by location</span><h2>Explore recovery resources by state</h2><p>We only index location pages when they contain useful, reviewed listings.</p></div><Link className="text-link" href="/locations" prefetch={false}>All locations <ArrowRight size={17} /></Link></div>
          <div className="state-grid">{featuredStates.map((state) => <Link key={state.code} href={`/locations/${state.slug}`} prefetch={false}><MapPinned size={18} /><span>{state.name}</span><ArrowRight size={16} /></Link>)}</div>
        </div>
      </section>

      <section className="section section-tint">
        <div className="shell">
          <div className="section-heading"><div><span className="kicker plain">Insurance</span><h2>Find centers that accept your insurance</h2><p>Coverage is often the first question. Start with your insurer, then confirm benefits directly before you decide.</p></div><Link className="text-link" href="/insurance" prefetch={false}>All insurance options <ArrowRight size={17} /></Link></div>
          <div className="state-grid">{insurers.map((insurer) => <Link key={insurer.slug} href={`/insurance/${insurer.slug}`} prefetch={false}><ShieldCheck size={18} /><span>{insurer.name}</span><ArrowRight size={16} /></Link>)}</div>
        </div>
      </section>

      <section className="section section-dark">
        <div className="shell crisis-grid">
          <div><span className="kicker kicker-light">Need help now?</span><h2>For an immediate crisis, use a crisis service, not a directory.</h2><p>Call or text 988 in the United States for the Suicide & Crisis Lifeline. If there is immediate danger, call 911.</p></div>
          <div className="crisis-actions"><a className="button button-light" href="tel:988"><PhoneCall size={18} /> Call 988</a><Link className="button button-outline-light" href="/emergency-help" prefetch={false}>More help options</Link></div>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <div className="section-heading"><div><span className="kicker plain">Decision guides</span><h2>Useful questions before choosing care</h2><p>Plain-language guidance with links to authoritative resources.</p></div><Link className="text-link" href="/guides" prefetch={false}>View all guides <ArrowRight size={17} /></Link></div>
          <div className="guide-grid">{guides.slice(0, 6).map((guide) => <article className="guide-card" key={guide.slug}><span>Reviewed guidance</span><h3><Link href={`/guides/${guide.slug}`} prefetch={false}>{withQuestionMark(guide.title)}</Link></h3><p>{guide.description}</p><Link className="card-link" href={`/guides/${guide.slug}`} prefetch={false}>Read guide <ArrowRight size={16} /></Link></article>)}</div>
        </div>
      </section>

      <section className="section provider-cta">
        <div className="shell provider-cta-inner"><div><span className="kicker plain">For providers</span><h2>Represent a treatment or recovery organization?</h2><p>Submit a new listing, claim an existing one, or send a correction. Publication is reviewed and never automatic.</p></div><Link className="button" href="/providers/apply" prefetch={false}>Submit your organization <ArrowRight size={17} /></Link></div>
      </section>
    </>
  );
}
