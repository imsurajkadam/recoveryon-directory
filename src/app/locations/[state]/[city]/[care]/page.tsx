import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { CareLadder } from "@/components/illustrations";
import { JumpLinks } from "@/components/jump-links";
import { careFacts } from "@/lib/care-facts";
import { ListingTrustNote } from "@/components/listing-trust-note";
import { JsonLd } from "@/components/json-ld";
import { FaqSection } from "@/components/faq-section";
import { Pagination } from "@/components/pagination";
import { ProviderCard } from "@/components/provider-card";
import { buildFaqPageJsonLd, type FaqEntry } from "@/lib/faq-schema";
import { CITY_CARE_MIN_LISTINGS, careSearchFilter, careTypeBySlug, careTypeFactsKey, cityCarePath, cityCareTypes, cityAliasSlug, cityPath, citySlug, isIndexedCityCarePage, stateBySlug } from "@/lib/city-pages";
import { fitSeoDescription, fitSeoTitle } from "@/lib/provider-seo";
import { getStateCities, providerPath, searchProviders } from "@/lib/providers";
import { absoluteUrl } from "@/lib/site";
import { RelatedGuides } from "@/components/related-guides";
import { guidesForCityCare } from "@/lib/directory-links";

import { pagedSeo, parsePage, withPageSuffix } from "@/lib/pagination-seo";
export const revalidate = 604800;

async function resolvePage(stateSlug: string, slug: string, careSlug: string) {
  const state = stateBySlug(stateSlug);
  const type = careTypeBySlug(careSlug);
  if (!state || !type) return null;
  const cities = await getStateCities(state.code);
  const match = cities.find((item) => citySlug(item.city) === slug);
  if (!match) return null;
  const { total } = await searchProviders({ state: state.code, city: match.city, ...careSearchFilter(type), pageSize: 1, countOnly: true });
  if (total < CITY_CARE_MIN_LISTINGS) return null;
  return { state, type, city: match.city, total, cities };
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ state: string; city: string; care: string }>; searchParams: Promise<{ page?: string }> }): Promise<Metadata> {
  const { state: stateSlug, city: slug, care } = await params;
  const page = parsePage((await searchParams).page);
  const resolved = await resolvePage(stateSlug, slug, care);
  if (!resolved) return {};
  const { state, type, city, total } = resolved;
  return {
    title: { absolute: withPageSuffix(fitSeoTitle(`${total.toLocaleString("en-US")} ${type.label} in ${city}, ${state.code}`), page) },
    description: fitSeoDescription(`Compare ${total.toLocaleString("en-US")} ${type.label.toLowerCase()} in ${city}, ${state.name}. See insurance, services, and contact details, with TreatmentLane Verified listings shown first.`),
    ...pagedSeo(cityCarePath(state, city, type.slug), page, total, isIndexedCityCarePage(state.code, city, type.slug, total)),
  };
}

export default async function CityCarePage({ params, searchParams }: { params: Promise<{ state: string; city: string; care: string }>; searchParams: Promise<{ page?: string }> }) {
  const { state: stateSlug, city: slug, care } = await params;
  const resolved = await resolvePage(stateSlug, slug, care);
  if (!resolved) {
    const state = stateBySlug(stateSlug);
    const alias = state ? cityAliasSlug(state.code, slug) : null;
    if (state && alias && (await getStateCities(state.code)).some((item) => citySlug(item.city) === alias)) permanentRedirect(`/locations/${state.slug}/${alias}/${care}`);
    notFound();
  }
  const { state, type, city, cities } = resolved;
  const query = await searchParams;
  const page = Math.max(Number.parseInt(query.page || "1", 10) || 1, 1);
  const filter = careSearchFilter(type);
  const otherTypes = cityCareTypes.filter((item) => item.slug !== type.slug);
  const nearby = cities.filter((item) => item.city !== city && item.count >= 10).slice(0, 10);
  const [guides, medicare, result, medicaid, verified, ...otherTotals] = await Promise.all([
    guidesForCityCare(type).catch(() => []),
    searchProviders({ state: state.code, city, ...filter, insurance: "Medicare", pageSize: 1, countOnly: true }),
    searchProviders({ state: state.code, city, ...filter, page }),
    searchProviders({ state: state.code, city, ...filter, insurance: "Medicaid", pageSize: 1, countOnly: true }),
    searchProviders({ state: state.code, city, ...filter, verified: true, pageSize: 1, countOnly: true }),
    ...otherTypes.map((item) => searchProviders({ state: state.code, city, ...careSearchFilter(item), pageSize: 1, countOnly: true })),
    ...nearby.map((item) => searchProviders({ state: state.code, city: item.city, ...filter, pageSize: 1, countOnly: true })),
  ]);
  const otherTypeLinks = otherTypes.map((item, index) => ({ item, count: otherTotals[index].total })).filter((entry) => entry.count >= CITY_CARE_MIN_LISTINGS);
  const nearbyLinks = nearby.map((item, index) => ({ city: item.city, count: otherTotals[otherTypes.length + index].total })).filter((entry) => entry.count >= CITY_CARE_MIN_LISTINGS).slice(0, 6);
  const path = cityCarePath(state, city, type.slug);
  const total = result.total;
  const noun = total === 1 ? type.singular : `${type.singular}s`;
  const factsKey = careTypeFactsKey[type.slug];
  const facts = factsKey ? careFacts[factsKey] : undefined;
  const ladder = type.slug === "iop" ? [3] : type.slug === "php" ? [2] : facts?.ladder || [];
  const share = (count: number) => (total > 0 ? Math.round((count / total) * 100) : 0);

  const faqs: FaqEntry[] = [
    { question: `How many ${type.short} options are in ${city}, ${state.code}?`, answer: `TreatmentLane lists ${total.toLocaleString("en-US")} ${noun} in ${city}, ${state.name}${medicaid.total > 0 ? `, and ${medicaid.total.toLocaleString("en-US")} of them report accepting Medicaid` : ""}. Confirm services, availability, and cost directly with each provider.` },
    ...(medicare.total > 0 ? [{ question: `Do any ${type.short} options in ${city} accept Medicare?`, answer: `${medicare.total.toLocaleString("en-US")} of the ${total.toLocaleString("en-US")} ${type.short} listings in ${city} (${share(medicare.total)}%) report accepting Medicare. Medicare coverage depends on the setting and medical necessity, so confirm with the provider and your plan.` }] : []),
    { question: `How much does ${type.short} cost in ${city}?`, answer: `Costs for ${type.short} in ${city} depend on the program, how long you stay, and your insurance. Most people pay less with in-network coverage, Medicaid, or Medicare. Ask each provider for a written estimate of your out-of-pocket cost before you start, and compare at least two options.` },
    ...type.questions,
  ];
  const itemListJsonLd = result.providers.length ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${type.label} in ${city}, ${state.code}`,
    itemListElement: result.providers.map((provider, index) => ({ "@type": "ListItem", position: index + 1, name: provider.name, url: absoluteUrl(providerPath(provider)) })),
  } : null;
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Locations", item: absoluteUrl("/locations") },
      { "@type": "ListItem", position: 2, name: state.name, item: absoluteUrl(`/locations/${state.slug}`) },
      { "@type": "ListItem", position: 3, name: city, item: absoluteUrl(cityPath(state, city)) },
      { "@type": "ListItem", position: 4, name: type.label, item: absoluteUrl(path) },
    ],
  };

  return <>
    <JsonLd data={breadcrumbJsonLd} />
    {itemListJsonLd && <JsonLd data={itemListJsonLd} />}
    <JsonLd data={buildFaqPageJsonLd(faqs)} />
    <section className="page-hero page-hero-compact"><div className="shell">
      <div className="breadcrumb"><Link href="/locations" prefetch={false}>Locations</Link><span>/</span><Link href={`/locations/${state.slug}`} prefetch={false}>{state.name}</Link><span>/</span><Link href={cityPath(state, city)} prefetch={false}>{city}</Link><span>/</span><span>{type.label}</span></div>
      <h1>{total.toLocaleString("en-US")} {type.label} in {city}, {state.code}</h1>
      <p>TreatmentLane lists {total.toLocaleString("en-US")} {noun} in {city}, {state.name}{medicaid.total > 0 ? `; ${medicaid.total.toLocaleString("en-US")} report accepting Medicaid` : ""}{verified.total > 0 ? ` and ${verified.total.toLocaleString("en-US")} ${verified.total === 1 ? "is" : "are"} TreatmentLane Verified` : ""}. Compare listings below and confirm details directly with each provider.</p>
      <JumpLinks label="Also see" links={[
        { href: cityPath(state, city), label: `All care in ${city}` },
        ...otherTypeLinks.map(({ item, count }) => ({ href: cityCarePath(state, city, item.slug), label: item.label, count })),
        { href: "#about", label: `About ${type.short}` },
        { href: "#faqs", label: "FAQs" },
      ]} />
    </div></section>

    <section className="section section-listings" id="listings"><div className="shell">
      <div className="results-bar"><h2>{type.label} in {city}</h2></div>
      <ListingTrustNote />
      <div className="provider-list">{result.providers.map((provider, index) => <ProviderCard key={provider.id} provider={provider} preload={index === 0} />)}</div>
      <Pagination pathname={path} page={result.page} totalPages={result.totalPages} />
    </div></section>

    <section className="section section-tint" id="about"><div className="shell content-shell prose">
      <h2>About {type.short} in {city}</h2>
      <p>{type.intro}</p>
      <p>{city} has {total.toLocaleString("en-US")} {noun} listed on TreatmentLane.{medicaid.total > 0 ? ` ${medicaid.total.toLocaleString("en-US")} (${share(medicaid.total)}%) report accepting Medicaid` : ""}{medicaid.total > 0 && medicare.total > 0 ? ` and ${medicare.total.toLocaleString("en-US")} (${share(medicare.total)}%) report accepting Medicare.` : medicaid.total > 0 ? "." : medicare.total > 0 ? ` ${medicare.total.toLocaleString("en-US")} (${share(medicare.total)}%) report accepting Medicare.` : ""}{verified.total > 0 ? ` ${verified.total.toLocaleString("en-US")} ${verified.total === 1 ? "listing is" : "listings are"} TreatmentLane Verified and shown first.` : ""}</p>
      <p>When you compare {type.short} options in {city}, ask about licensing or certification, staffing, insurance and total cost, and what happens after discharge. Verified listings were claimed by the provider, who confirmed their contact details directly with TreatmentLane.</p>
    </div></section>

    {facts ? <section className="section section-snug"><div className="shell">
      <div className="section-heading"><div><h2>{type.label} at a glance</h2><p>General information only. Programs differ, so confirm the details with each provider.</p></div></div>
      <dl className="fact-grid">
        <div><dt>Where it happens</dt><dd>{facts.setting}</dd></div>
        <div><dt>Typical schedule</dt><dd>{facts.schedule}</dd></div>
        <div><dt>Typical length</dt><dd>{facts.length}</dd></div>
        <div><dt>Often a fit for</dt><dd>{facts.fits}</dd></div>
        <div className="fact-wide"><dt>Good to know</dt><dd>{facts.next}</dd></div>
      </dl>
      <div style={{ marginTop: 30 }}><CareLadder current={ladder} /></div>
    </div></section> : null}

    {(otherTypeLinks.length || nearbyLinks.length) ? <section className="section"><div className="shell">
      {otherTypeLinks.length ? <><div className="results-heading"><div><h2>Other care in {city}</h2></div></div>
        <div className="provider-location-grid">
          {otherTypeLinks.map(({ item, count }) => <Link className="provider-location-link" href={cityCarePath(state, city, item.slug)} key={item.slug} prefetch={false}><ArrowRight size={18} /><span><strong>{item.label} in {city}</strong><small>{count.toLocaleString("en-US")} listings</small></span></Link>)}
        </div></> : null}
      {nearbyLinks.length ? <><div className="results-heading spacer-top"><div><h2>{type.label} near {city}</h2></div></div>
        <div className="provider-location-grid">
          {nearbyLinks.map((entry) => <Link className="provider-location-link" href={cityCarePath(state, entry.city, type.slug)} key={entry.city} prefetch={false}><ArrowRight size={18} /><span><strong>{type.label} in {entry.city}</strong><small>{entry.count.toLocaleString("en-US")} listings</small></span></Link>)}
        </div></> : null}
    </div></section> : null}

    {guides.length ? <section className="section section-snug"><div className="shell content-shell">
      <RelatedGuides guides={guides} title={`Guides about ${type.short}`} id="care-guides" />
    </div></section> : null}

    <FaqSection faqs={faqs} />
  </>;
}
