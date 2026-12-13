import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { ProviderDetailPage } from "@/components/provider-detail-page";
import { absoluteUrl } from "@/lib/site";
import { getProviderCtrMetadata } from "@/lib/provider-metadata";
import { duplicateCanonicals, fitSeoDescription, fitSeoTitle, isProviderIndexable } from "@/lib/provider-seo";
import { getProviderByCanonicalPath, getProvidersByOrganizationSlug, getNearbyProviders, providerPath } from "@/lib/providers";

export const revalidate = 604800;

// Cache each listing page the first time it is visited and refresh it weekly (ISR). Without generateStaticParams
// returning an array, Next.js renders this route on every request and ignores revalidate, so every crawler visit
// re-ran the provider queries against the database.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; location: string }> }): Promise<Metadata> {
  const { slug, location } = await params;
  const provider = await getProviderByCanonicalPath(slug, location);
  if (!provider) return {};
  const ctrMetadata = getProviderCtrMetadata(provider);
  // A location listed twice (same name, phone, street number and city) points its canonical at the primary listing.
  const siblings = provider.organizationLocationCount > 1 ? await getProvidersByOrganizationSlug(slug) : [];
  const canonicalProvider = duplicateCanonicals(siblings).get(provider.locationSlug) || provider;
  const title = fitSeoTitle(ctrMetadata.title);
  const description = fitSeoDescription(ctrMetadata.description);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: providerPath(canonicalProvider) },
    robots: { index: isProviderIndexable(provider), follow: true },
    openGraph: { type: "website", title, description, url: providerPath(canonicalProvider), ...(provider.featuredImageUrl ? { images: [{ url: provider.featuredImageUrl }] } : {}) },
  };
}

export default async function ProviderLocationPage({ params }: { params: Promise<{ slug: string; location: string }> }) {
  const { slug, location } = await params;
  const provider = await getProviderByCanonicalPath(slug, location);
  if (!provider) notFound();
  if (provider.organizationLocationCount <= 1) permanentRedirect(providerPath(provider));
  const organizationProviders = await getProvidersByOrganizationSlug(slug);
  const nearbyProviders = await getNearbyProviders(provider.id, provider.city, provider.state);
  // Mirrors the visible breadcrumb: Directory / {name} locations / {city}.
  const breadcrumbJsonLd = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Directory", item: absoluteUrl("/directory") },
      { "@type": "ListItem", position: 2, name: `${provider.name} locations`, item: absoluteUrl(`/providers/${provider.organizationSlug}`) },
      { "@type": "ListItem", position: 3, name: provider.city, item: absoluteUrl(providerPath(provider)) },
    ],
  };
  return <>
    <JsonLd data={breadcrumbJsonLd} />
    <ProviderDetailPage provider={provider} organizationProviders={organizationProviders} nearbyProviders={nearbyProviders} />
  </>;
}
