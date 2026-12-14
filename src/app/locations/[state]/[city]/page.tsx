import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { MapPin, SearchX, SlidersHorizontal } from "lucide-react";
import { BarList, StepsDiagram } from "@/components/illustrations";
import { JumpLinks } from "@/components/jump-links";
import { listingSteps } from "@/lib/care-facts";
import { ListingTrustNote } from "@/components/listing-trust-note";
import { JsonLd } from "@/components/json-ld";
import { FaqSection } from "@/components/faq-section";
import { Pagination } from "@/components/pagination";
import { ProviderCard } from "@/components/provider-card";
import { buildFaqPageJsonLd, type FaqEntry } from "@/lib/faq-schema";
import { CITY_CARE_MIN_LISTINGS, CITY_INDEX_MIN_LISTINGS, careSearchFilter, cityCarePath, cityCareTypes, cityAliasSlug, cityPath, citySlug, stateBySlug } from "@/lib/city-pages";
import { fitSeoDescription, fitSeoTitle } from "@/lib/provider-seo";
import { getStateCities, providerPath, searchProviders } from "@/lib/providers";
import { absoluteUrl } from "@/lib/site";
import { RelatedGuides } from "@/components/related-guides";
import { guidesForPlace } from "@/lib/directory-links";

import { pagedSeo, parsePage, withPageSuffix } from "@/lib/pagination-seo";
export const revalidate = 604800;

async function resolveCity(stateSlug: string, slug: string) {
  const state = stateBySlug(stateSlug);
  if (!state) return null;
  const cities = await getStateCities(state.code);
  const match = cities.find((item) => citySlug(item.city) === slug);
  return match ? { state, city: match.city, count: match.count, cities } : null;
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ state: string; city: string }>; searchParams: Promise<{ page?: string }> }): Promise<Metadata> {
  const { state: stateSlug, city: slug } = await params;
  const page = parsePage((await searchParams).page);
  const resolved = await resolveCity(stateSlug, slug);
  if (!resolved) return {};
  const { state, city, count } = resolved;
  return {
    title: { absolute: withPageSuffix(fitSeoTitle(`${count.toLocaleString("en-US")} Addiction Treatment & Rehab Centers in ${city}, ${state.code}`), page) },
    description: fitSeoDescription(`Compare ${count.toLocaleString("en-US")} addiction treatment, detox, sober living, and mental health listings in ${city}, ${state.name}, with insurance information and contact details.`),
    ...pagedSeo(cityPath(state, city), page, count, count >= CITY_INDEX_MIN_LISTINGS),
  };
}

export default async function CityPage({ params, searchParams }: { params: Promise<{ state: string; city: string }>; searchParams: Promise<{ page?: string }> }) {
  const { state: stateSlug, city: slug } = await params;
  const resolved = await resolveCity(stateSlug, slug);
  if (!resolved) {
    const state = stateBySlug(stateSlug);
    const alias = state ? cityAliasSlug(state.code, slug) : null;
    if (state && alias && (await getStateCities(state.code)).some((item) => citySlug(item.city) === alias)) permanentRedirect(`/locations/${state.slug}/${alias}`);
    notFound();
  }
  const { state, city, cities } = resolved;
  const query = await searchParams;
  const page = parsePage(query.page);
  const [guides, result, medicaid, ...careTotals] = await Promise.all([
    guidesForPlace(state.name).catch(() => []),
    searchProviders({ state: state.code, city, page }),
    searchProviders({ state: state.code, city, insurance: "Medicaid", pageSize: 1, countOnly: true }),
    ...cityCareTypes.map((type) => searchProviders({ state: state.code, city, ...careSearchFilter(type), pageSize: 1, countOnly: true })),
  ]);
  const careLinks = cityCareTypes
    .map((type, index) => ({ type, count: careTotals[index].total }))
    .filter((item) => item.count >= CITY_CARE_MIN_LISTINGS);
  const nearbyCities = cities.filter((item) => item.city !== city && item.count >= 10).slice(0, 8);
  const path = cityPath(state, city);

  const faqs: FaqEntry[] = [
    { question: `How many addiction treatment centers are in ${city}, ${state.code}?`, answer: `TreatmentLane lists ${result.total.toLocaleString("en-US")} published addiction treatment, detox, sober living, and mental health listings in ${city}, ${state.name}. Confirm licensing, services, and availability directly with each provider.` },
    ...(medicaid.total > 0 ? [{ question: `Are there rehabs in ${city} that accept Medicaid?`, answer: `${medicaid.total.toLocaleString("en-US")} listings in ${city} report accepting Medicaid. Insurance participation can change, so confirm network status with the provider and your plan before starting treatment.` }] : []),
    ...careLinks.map(({ type, count }) => ({ question: `How many ${type.short} options are in ${city}?`, answer: `TreatmentLane lists ${count.toLocaleString("en-US")} ${count === 1 ? type.singular : `${type.singular}s`} in ${city}, ${state.code}. See the ${type.label.toLowerCase()} page for the full list.` })),
  ];
  const itemListJsonLd = result.providers.length ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: result.providers.map((provider, index) => ({ "@type": "ListItem", position: index + 1, name: provider.name, url: absoluteUrl(providerPath(provider)) })),
  } : null;
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Locations", item: absoluteUrl("/locations") },
      { "@type": "ListItem", position: 2, name: state.name, item: absoluteUrl(`/locations/${state.slug}`) },
      { "@type": "ListItem", position: 3, name: city, item: absoluteUrl(path) },
    ],
  };

  return <>
    <JsonLd data={breadcrumbJsonLd} />
    {itemListJsonLd && <JsonLd data={itemListJsonLd} />}
    {faqs.length ? <JsonLd data={buildFaqPageJsonLd(faqs)} /> : null}
    <section className="page-hero page-hero-compact"><div className="shell">
      <div className="breadcrumb"><Link href="/locations" prefetch={false}>Locations</Link><span>/</span><Link href={`/locations/${state.slug}`} prefetch={false}>{state.name}</Link><span>/</span><span>{city}</span></div>
      <h1>Addiction treatment and rehab centers in {city}, {state.code}</h1>
      <p>TreatmentLane lists {result.total.toLocaleString("en-US")} published treatment and recovery listings in {city}, {state.name}{medicaid.total > 0 ? `, including ${medicaid.total.toLocaleString("en-US")} that report accepting Medicaid` : ""}. Compare services and insurance, then confirm details directly with each provider.</p>
      <JumpLinks label={`Care in ${city}`} links={careLinks.map(({ type, count }) => ({ href: cityCarePath(state, city, type.slug), label: type.label, count }))} />
    </div></section>

    <section className="section section-listings" id="listings"><div className="shell">
      <div className="results-bar"><h2>{result.total.toLocaleString("en-US")} listings in {city}</h2><Link className="verified-toggle" href={`/directory?state=${state.code}&location=${encodeURIComponent(city)}`} prefetch={false}><SlidersHorizontal size={16} /> Filters</Link></div>
      <ListingTrustNote />
      {result.providers.length
        ? <><div className="provider-list">{result.providers.map((provider, index) => <ProviderCard key={provider.id} provider={provider} preload={index === 0} />)}</div><Pagination pathname={path} page={result.page} totalPages={result.totalPages} /></>
        : <div className="empty-state"><SearchX size={36} /><h2>No listings yet</h2><p>Suggest an organization for review.</p><Link className="button" href="/providers/apply" prefetch={false}>Suggest an organization</Link></div>}
    </div></section>

    {careLinks.length ? <section className="section section-tint" id="care-types"><div className="shell">
      <div className="results-heading"><div><h2>Types of care in {city}</h2><p>Browse {city} listings by the kind of support you need.</p></div></div>
      <BarList items={careLinks.map(({ type, count }) => ({ label: `${type.label} in ${city}`, count, href: cityCarePath(state, city, type.slug) }))} />
      <div style={{ marginTop: 34 }}><h3 style={{ marginBottom: 14 }}>How do you use these listings?</h3><StepsDiagram steps={listingSteps} /></div>
    </div></section> : null}

    {nearbyCities.length ? <section className="section"><div className="shell">
      <div className="results-heading"><div><h2>Other cities in {state.name}</h2><p>Compare treatment options in nearby cities, or <Link href={`/locations/${state.slug}`} prefetch={false}>see all of {state.name}</Link>.</p></div></div>
      <div className="provider-location-grid">
        {nearbyCities.map((item) => <Link className="provider-location-link" href={cityPath(state, item.city)} key={item.city} prefetch={false}><MapPin size={18} /><span><strong>{item.city}</strong><small>{item.count.toLocaleString("en-US")} listings</small></span></Link>)}
      </div>
    </div></section> : null}

    {guides.length ? <section className="section section-snug"><div className="shell content-shell">
      <RelatedGuides guides={guides} title={`Guides for finding treatment in ${city}`} id="city-guides" />
    </div></section> : null}

    <FaqSection faqs={faqs} />
  </>;
}
