import { isPlaceholderImage, isSourceImage, sizedImageUrl } from "@/lib/images";
import { cityPath, stateByCode } from "@/lib/city-pages";
import { ProviderHelpfulLinks } from "@/components/directory-links";
import { ProviderGallery, type GalleryPhoto } from "@/components/provider-gallery";
import { careExpectations, questionsToAsk } from "@/lib/care-expectations";
import { buildProviderSummary, hasTemplateDescription } from "@/lib/provider-summary";
import { listWithMore, osmEmbedUrl, providerCareLabels, providerCityLine, providerInsuranceLabels, providerSpecialties, providerStreet, providerTherapies } from "@/lib/provider-display";
import { VerifiedTick } from "@/components/verified-tick";
import Link from "next/link";
import { Award, BadgeCheck, Building2, ClipboardList, Navigation, CalendarCheck, Clock3, DollarSign, ExternalLink, Globe, Images, Layers3, MapPin, MapPinned, Phone, ShieldCheck, Star, Users } from "lucide-react";
import { JumpLinks } from "@/components/jump-links";
import { accreditationLookups, listingAccreditation, listingLicensing } from "@/lib/credentials";
import { formatPhone } from "@/lib/phone";
import { withQuestionMark } from "@/lib/text-question";
import { JsonLd } from "@/components/json-ld";
import { buildFaqPageJsonLd, getProviderFaqs } from "@/lib/faq-schema";
import { ProviderReviews } from "@/components/provider-reviews";
import { TrackedContactLink } from "@/components/tracked-contact-link";
import { providerPath } from "@/lib/providers";
import { absoluteUrl, sourceDisplayName } from "@/lib/site";
import type { Provider } from "@/lib/types";

export const verificationLabels = {
  listed: "Directory listing",
  "data-verified": "Data verified",
  "provider-confirmed": "TreatmentLane Verified",
  "independently-reviewed": "Independently reviewed",
};

function unique(values: string[]) { return values.filter((item, index) => values.indexOf(item) === index); }

function InformationTags({ items }: { items: string[] }) {
  return <div className="information-tags">{items.map((item) => <span key={item}>{item}</span>)}</div>;
}

export function ProviderDetailPage({ provider, organizationProviders = [provider], nearbyProviders = [] }: { provider: Provider; organizationProviders?: Provider[]; nearbyProviders?: Provider[] }) {
  const gallery = unique(provider.isSponsored && provider.featuredImageUrl
    ? [provider.featuredImageUrl, ...provider.imageUrls]
    : provider.imageUrls).filter((image) => !isPlaceholderImage(image)).slice(0, 5);
  const careTypes = providerCareLabels(provider);
  const therapies = providerTherapies(provider);
  const { populations, focus } = providerSpecialties(provider);
  const insuranceLabels = providerInsuranceLabels(provider);
  const street = providerStreet(provider);
  const cityLine = providerCityLine(provider);
  const path = providerPath(provider);
  const isVerified = provider.verificationStatus === "provider-confirmed";
  const hasMultipleLocations = organizationProviders.length > 1;
  const sourceName = sourceDisplayName(provider.sourceUrl);
  const ratingValue = provider.sourceRatingValue;
  const ratingCount = provider.sourceRatingCount;
  const mapQuery = [street, provider.city, provider.state, provider.postalCode].filter(Boolean).join(", ");
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const faqs = getProviderFaqs(provider);
  const accreditation = listingAccreditation(provider);
  const licensing = listingLicensing(provider);
  const lookups = accreditation.all.map((name) => accreditationLookups[name]).filter(Boolean);
  const reviewedOn = provider.lastVerifiedAt ? new Date(provider.lastVerifiedAt).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : null;
  const photos: GalleryPhoto[] = gallery.map((image, index) => ({
    src: sizedImageUrl(image, index === 0 ? 1400 : 800, index === 0 ? 900 : 520),
    large: sizedImageUrl(image, 1800, 1200),
    alt: `${provider.name}${index ? ` photo ${index + 1}` : ""}`,
    unoptimized: isSourceImage(image),
  }));
  const hasMap = typeof provider.latitude === "number" && typeof provider.longitude === "number" && Number.isFinite(provider.latitude) && Number.isFinite(provider.longitude);
  const expectations = careExpectations(provider);
  const questions = questionsToAsk(provider);
  const careShown = listWithMore(careTypes, 3);
  const insuranceShown = listWithMore(insuranceLabels, 3);
  // The facts people decide on, named in full at the top of the page: what care, which insurance, who it serves.
  const keyFacts: Array<{ icon: React.JSX.Element; label: string; value: string; more?: { count: number; href: string } }> = [
    careTypes.length > 0 ? { icon: <Layers3 size={20} />, label: "Care offered", value: careShown.shown.join(", "), more: careShown.more ? { count: careShown.more, href: "#care" } : undefined } : null,
    { icon: <ShieldCheck size={20} />, label: "Insurance", value: insuranceLabels.length ? insuranceShown.shown.join(", ") : "Not listed. Ask when you call.", more: insuranceShown.more ? { count: insuranceShown.more, href: "#payment" } : undefined },
    populations.length > 0 ? { icon: <Users size={20} />, label: "Serves", value: populations.join(", ") } : null,
    accreditation.all.length > 0 ? { icon: <Award size={20} />, label: accreditation.confirmed ? "Accredited" : "Reports accreditation", value: accreditation.all.slice(0, 2).join(", ") } : null,
    reviewedOn ? { icon: <CalendarCheck size={20} />, label: "Details checked", value: reviewedOn } : null,
  ].filter((fact): fact is NonNullable<typeof fact> => Boolean(fact));
  const jsonLd = {
    "@context": "https://schema.org", "@type": "MedicalBusiness", name: provider.name,
    url: absoluteUrl(path), telephone: provider.phone || undefined,
    image: provider.featuredImageUrl || undefined,
    address: {
      "@type": "PostalAddress", streetAddress: street || undefined, addressLocality: provider.city,
      addressRegion: provider.state, postalCode: provider.postalCode || undefined, addressCountry: "US",
    },
  };

  return <>
    <JsonLd data={jsonLd} />
    {faqs.length ? <JsonLd data={buildFaqPageJsonLd(faqs)} /> : null}
    <section className={`provider-hero listing-top${isVerified ? " is-verified" : ""}`}><div className="shell">
      <div className="breadcrumb listing-breadcrumb"><Link href="/directory" prefetch={false}>Directory</Link><span>/</span>{hasMultipleLocations ? <><Link href={`/providers/${provider.organizationSlug}`} prefetch={false}>{provider.name} locations</Link><span>/</span><span>{provider.city}</span></> : <span>{provider.name}</span>}</div>

      {/* Photos first: people recognize a place by its pictures before they read about it. */}
      <div className="listing-media">
        {photos.length > 0
          ? <ProviderGallery photos={photos} name={provider.name} />
          : hasMap
            ? <div className="listing-map-hero">
              <iframe src={osmEmbedUrl(provider.latitude as number, provider.longitude as number)} title={`Map showing where ${provider.name} is`} loading="eager" tabIndex={-1} aria-hidden="true" />
              <div className="listing-media-note"><MapPin size={18} /> <span>No photos yet. The map shows where {provider.name} is.{!isVerified && <> <Link href={`/providers/apply?provider=${encodeURIComponent(path)}`} prefetch={false}>Add photos</Link></>}</span></div>
              <TrackedContactLink className="listing-map-open" href={mapUrl} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="directions"><MapPinned size={18} /> Open in Google Maps</TrackedContactLink>
            </div>
            : <div className="listing-place-card">
              <span className="listing-place-icon"><Building2 size={34} /></span>
              <strong>{provider.name}</strong>
              <span>{[street, cityLine].filter(Boolean).join(", ")}</span>
              <small>No photos yet</small>
              {!isVerified && <Link className="listing-place-claim" href={`/providers/apply?provider=${encodeURIComponent(path)}`} prefetch={false}>Represent {provider.name}? Add your photos</Link>}
            </div>}
        {photos.length > 0 && <p className="image-attribution"><Images size={14} /> {photos.some((photo) => photo.unoptimized)
          ? <>Photos come from public listings for this organization and may not be current. {isVerified ? "" : <>Represent {provider.name}? <Link href={`/providers/apply?provider=${encodeURIComponent(path)}`} prefetch={false}>Claim the listing</Link> to add your own photos.</>}</>
          : <>Photos are hosted by TreatmentLane and may have been supplied by the organization.</>}</p>}
      </div>

      <div className="listing-heading">
        <div className="listing-badges">
          {provider.isSponsored && <span className="kicker plain">Featured listing</span>}
          <details className={`listing-status-badge${isVerified ? " is-verified" : ""}${provider.verificationStatus === "data-verified" || provider.verificationStatus === "independently-reviewed" ? " is-checked" : ""}`}>
            <summary>{isVerified ? <VerifiedTick size={18} /> : provider.verificationStatus === "data-verified" ? <ShieldCheck size={17} /> : <BadgeCheck size={17} />} {isVerified ? "TreatmentLane Verified provider" : verificationLabels[provider.verificationStatus]}</summary>
            <div className="verification-details">
              <p><strong>What this means:</strong> {provider.verificationStatus === "independently-reviewed" ? "Our team independently verified this listing's details against primary sources." : provider.verificationStatus === "provider-confirmed" ? "This provider claimed its listing and confirmed these details directly with TreatmentLane." : provider.verificationStatus === "data-verified" ? `We checked this listing's address and phone number against the provider's official website${reviewedOn ? ` in ${reviewedOn}` : ""}. The provider has not claimed the listing.` : "This listing is compiled from public source data and has not yet been independently verified."}</p>
              <p><Link href="/how-we-verify" prefetch={false}>Read our verification standards</Link></p>
            </div>
          </details>
        </div>
        <h1>{provider.name}{isVerified && <VerifiedTick size={34} className="verified-tick-title" />}</h1>
        <p className="listing-place"><MapPin size={18} /> {provider.city}, {provider.state}</p>
        {ratingValue !== null && ratingCount !== null && ratingCount > 0 && <p className="listing-rating"><Star size={18} fill="currentColor" /> <strong>{ratingValue.toFixed(1)}</strong> <span>from {ratingCount.toLocaleString("en-US")} {sourceName ? `${sourceName} ` : ""}reviews</span></p>}
      </div>

      <dl className="provider-key-facts">{keyFacts.map((fact) => <div key={fact.label}>
        <dt>{fact.icon}{fact.label}</dt>
        <dd>{fact.value}{fact.more ? <> <a href={fact.more.href}>and {fact.more.count} more</a></> : null}</dd>
      </div>)}</dl>
      <div className="provider-hero-actions">
        {provider.phone && <TrackedContactLink className="button provider-call-main" href={`tel:${provider.phone}`} providerId={provider.id} kind="call"><Phone size={20} /> Call {formatPhone(provider.phone)}</TrackedContactLink>}
        {provider.website && <TrackedContactLink className="button button-secondary" href={provider.website} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="website"><Globe size={18} /> Website</TrackedContactLink>}
        <TrackedContactLink className="button button-secondary" href={mapUrl} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="directions"><MapPinned size={18} /> Directions</TrackedContactLink>
      </div>
    </div></section>

    {provider.verificationStatus === "provider-confirmed" && <section className="shell"><div className="claimed-banner"><VerifiedTick size={30} /><p><strong>TreatmentLane Verified.</strong> This listing has been claimed by {provider.name}. The provider confirmed their details directly with TreatmentLane{provider.lastVerifiedAt ? ` on ${new Date(provider.lastVerifiedAt).toLocaleDateString("en-US", { dateStyle: "long" })}` : ""}, so the contact details on this page are the ones they asked us to show.</p></div></section>}

    <div className="shell provider-jump"><JumpLinks label="On this page" links={[
      { href: "#overview", label: "Overview" },
      { href: "#care", label: "Care options" },
      { href: "#payment", label: "Insurance and cost" },
      { href: "#questions", label: "Questions to ask" },
      { href: "#credentials", label: "Licensing" },
      { href: "#location", label: "Getting there" },
      ...(provider.amenities.length ? [{ href: "#amenities", label: "Amenities" }] : []),
      ...(faqs.length ? [{ href: "#faqs", label: "FAQs" }] : []),
      { href: "#contact", label: "Contact" },
    ]} /></div>

    <div className={`shell provider-detail-grid${isVerified ? " is-verified" : ""}`}>
      <main className="provider-content">
        {!isVerified && <div className="notice notice-compact">{provider.verificationStatus === "independently-reviewed" ? <><strong>Independently reviewed.</strong> Our team verified this listing&apos;s details against primary sources.</> : provider.verificationStatus === "data-verified" ? <><strong>Data verified.</strong> We checked the address and phone number against the provider&apos;s official website. Other details come from public source data and the provider has not claimed this listing.</> : <><strong>{verificationLabels[provider.verificationStatus]}.</strong> Information below comes from public source data and has not necessarily been confirmed by the provider.</>} <Link href="/how-we-verify" prefetch={false}>Read our verification standards</Link>.</div>}

        {provider.isSponsored && <div className="featured-profile-notice"><strong>Featured profile.</strong> This organization pays a flat monthly fee for enhanced placement, a longer profile, and photos. Payment does not affect its verification status.</div>}

        {hasMultipleLocations && <section className="listing-section provider-location-section">
          <span className="section-label">Multiple locations</span>
          <h2>{provider.name} has {organizationProviders.length.toLocaleString()} published locations</h2>
          <p>You are viewing the {provider.city}, {provider.state} location. Choose another location to compare its address, services, contact details, and verification information.</p>
          <div className="provider-location-grid">
            {organizationProviders.map((location) => {
              const isCurrent = location.id === provider.id;
              const label = `${location.city}, ${location.state}`;
              return isCurrent
                ? <div className="provider-location-link is-current" key={location.id}><MapPin size={18} /><span><strong>{label}</strong><small>Current location</small></span></div>
                : <Link className="provider-location-link" href={providerPath(location)} key={location.id} prefetch={false}><MapPin size={18} /><span><strong>{label}</strong><small>View location details</small></span></Link>;
            })}
          </div>
          <Link className="text-link provider-all-locations-link" href={`/providers/${provider.organizationSlug}`} prefetch={false}>View all {provider.name} locations</Link>
        </section>}

        <section className="listing-section" id="overview">
          <span className="section-label">Overview</span><h2>About {provider.name}</h2>
          {hasTemplateDescription(provider) ? buildProviderSummary(provider).map((paragraph, index) => <p className={index === 0 ? "listing-lead" : "listing-summary"} key={index}>{paragraph}</p>) : <p className="listing-lead">{provider.description}</p>}
          {(provider.priceRange || provider.treatmentDuration) && <div className="quick-facts">
            {provider.treatmentDuration && <div><Clock3 /><span>Typical duration</span><strong>{provider.treatmentDuration}</strong></div>}
            {provider.priceRange && <div><DollarSign /><span>Source price information</span><strong>{provider.priceRange}</strong></div>}
          </div>}
        </section>

        <section className="listing-section" id="credentials">
          <span className="section-label">Safety checks</span><h2>Licensing and accreditation</h2>
          {provider.licenseSummary && <p>{provider.licenseSummary}</p>}
          <div className="credential-grid">
            <div className="credential-card">
              <h3><Award size={18} /> Accreditation</h3>
              {accreditation.all.length ? <>
                <InformationTags items={accreditation.all} />
                <p className="credential-source">{accreditation.confirmed ? "Confirmed by the provider with TreatmentLane." : "Reported by this facility to SAMHSA, the federal agency that surveys treatment facilities. TreatmentLane has not independently confirmed it."}</p>
              </> : <p className="credential-source">No accreditation is on file for this location. Ask whether it is accredited by The Joint Commission or CARF, and for which programs.</p>}
            </div>
            <div className="credential-card">
              <h3><ShieldCheck size={18} /> Licensing</h3>
              {licensing.length ? <>
                <InformationTags items={licensing} />
                <p className="credential-source">Licensing or certifying authorities this facility reported to SAMHSA. Ask for the license number and check it with the state agency.</p>
              </> : <p className="credential-source">No licensing authority is on file for this location. Ask which state agency licenses it and verify the license directly.</p>}
            </div>
          </div>
          <p className="section-caution">Accreditation and licenses can lapse or apply to only some programs. Check current status at the source: {lookups.map((lookup) => <span key={lookup.href}><a href={lookup.href} rel="noopener noreferrer nofollow" target="_blank">{lookup.label}</a>, </span>)}<a href="https://findtreatment.gov/" rel="noopener noreferrer nofollow" target="_blank">FindTreatment.gov</a>, or your state licensing agency.</p>
        </section>

        <section className="listing-section" id="care">
          <span className="section-label">Care options</span><h2>Treatment types and levels of care</h2>
          {careTypes.length ? <InformationTags items={careTypes} /> : <p>No treatment types are listed in the available source data. Ask the organization which levels of care it currently provides.</p>}
        </section>

        {expectations.length > 0 && <section className="listing-section" id="expect">
          <span className="section-label">What to expect</span><h2>What these kinds of care are like</h2>
          <div className="expect-grid">{expectations.map((item) => <article className="expect-card" key={item.title}>
            <h3>{item.title}</h3>
            <p>{item.what}</p>
            <p className="expect-time"><Clock3 size={17} /> {item.time}</p>
            {item.href && <Link className="text-link" href={item.href} prefetch={false}>Learn more about {item.title.replace(/ \(.*\)$/, "").toLowerCase()}</Link>}
          </article>)}</div>
          <p className="section-caution">These are typical figures. Ask {provider.name} for its own schedule and length of stay.</p>
        </section>}

        {therapies.length > 0 && <section className="listing-section">
          <span className="section-label">Clinical approaches</span><h2>Therapies and services</h2>
          <InformationTags items={therapies} />
        </section>}

        <section className="listing-section" id="payment">
          <span className="section-label">Payment</span><h2>Accepted insurance and payment options</h2>
          {insuranceLabels.length ? <InformationTags items={insuranceLabels} /> : <p>No accepted insurance is named in the available source data. Ask about your plan when you call.</p>}
          {provider.insuranceDetails && <p className="source-detail">Source information: {provider.insuranceDetails}</p>}
          {provider.priceRange && <p className="price-estimate"><DollarSign size={16} /> <strong>Estimated cost:</strong> {provider.priceRange} <span className="estimate-note">(estimate, verify directly)</span></p>}
          <p className="section-caution">Insurance participation changes. Verify network status, authorization requirements, and expected out-of-pocket cost with both the provider and insurer.</p>
        </section>

        <section className="listing-section" id="questions">
          <span className="section-label">Before you call</span><h2>Questions to ask {provider.name}</h2>
          <ol className="call-questions">{questions.map((question) => <li key={question}><ClipboardList size={19} /><span>{question}</span></li>)}</ol>
          {provider.phone && <TrackedContactLink className="button provider-call-inline" href={`tel:${provider.phone}`} providerId={provider.id} kind="call"><Phone size={19} /> Call {formatPhone(provider.phone)}</TrackedContactLink>}
        </section>

        {provider.amenities.length > 0 && <section className="listing-section" id="amenities">
          <span className="section-label">Environment</span><h2>Amenities and facility features</h2>
          <InformationTags items={unique(provider.amenities)} />
        </section>}

        {(populations.length > 0 || focus.length > 0) && <section className="listing-section">
          <span className="section-label">Program focus</span><h2>Who it serves and what it focuses on</h2>
          {populations.length > 0 && <><h3 className="tag-group-heading">Serves</h3><InformationTags items={populations} /></>}
          {focus.length > 0 && <><h3 className="tag-group-heading">Focus areas</h3><InformationTags items={focus} /></>}
        </section>}

        <section className="listing-section" id="location">
          <span className="section-label">Getting there</span><h2>Where {provider.name} is</h2>
          <p className="listing-address"><MapPin size={19} /> <span>{street && <>{street}<br /></>}{cityLine}</span></p>
          {hasMap && photos.length > 0 && <div className="listing-map-inline">
            <iframe src={osmEmbedUrl(provider.latitude as number, provider.longitude as number)} title={`Map showing where ${provider.name} is`} loading="lazy" tabIndex={-1} aria-hidden="true" />
          </div>}
          <TrackedContactLink className="button button-secondary listing-directions" href={mapUrl} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="directions"><Navigation size={18} /> Get directions</TrackedContactLink>
        </section>

        <ProviderReviews providerId={provider.id} providerName={provider.name} />

        {faqs.length > 0 && <section className="listing-section" id="faqs">
          <span className="section-label">Questions</span><h2>Frequently asked questions about {provider.name}</h2>
          {faqs.map((faq) => <section key={faq.question}><h3>{withQuestionMark(faq.question)}</h3><p>{faq.answer}</p></section>)}
        </section>}

        {nearbyProviders.length > 0 && <section className="listing-section">
          <span className="section-label">Nearby options</span><h2>Other providers near {provider.city}, {provider.state}</h2>
          <p>Compare other published providers in the same area. Confirm services, licensing, insurance, and availability directly with each provider.</p>
          <div className="provider-location-grid">
            {nearbyProviders.map((nearby) => {
              const primaryType = providerCareLabels(nearby)[0];
              return <Link className="provider-location-link" href={providerPath(nearby)} key={nearby.id} prefetch={false}><MapPin size={18} /><span><strong>{nearby.name}</strong><small>{nearby.city}, {nearby.state}{primaryType ? ` - ${primaryType}` : ""}</small></span></Link>;
            })}
          </div>
        </section>}

        {(() => {
          const state = stateByCode(provider.state);
          if (!state) return null;
          return <section className="listing-section">
            <span className="section-label">Explore the area</span><h2>More treatment options in {provider.city}</h2>
            <div className="provider-location-grid">
              <Link className="provider-location-link" href={cityPath(state, provider.city)} prefetch={false}><MapPin size={18} /><span><strong>All treatment in {provider.city}</strong><small>Compare every listing in {provider.city}, {state.code}</small></span></Link>
              <Link className="provider-location-link" href={`/locations/${state.slug}`} prefetch={false}><MapPin size={18} /><span><strong>Treatment in {state.name}</strong><small>Cities, care types, and insurance across the state</small></span></Link>
            </div>
          </section>;
        })()}

        <ProviderHelpfulLinks provider={provider} />

        <section className="listing-section">
          <span className="section-label">Accuracy</span><h2>Sources and corrections</h2>
          <p>{provider.verificationStatus === "provider-confirmed" ? <>This listing has been claimed and its contact details were confirmed by {provider.name}. Provider? <Link href={`/providers/badge?listing=${encodeURIComponent(path)}`} prefetch={false}>Add the TreatmentLane Verified badge to your website</Link>.</> : <>Represent this organization? <Link href={`/providers/apply?provider=${encodeURIComponent(path)}`} prefetch={false}>Claim this listing</Link>.</>} See inaccurate information? <Link href={`/corrections?provider=${encodeURIComponent(path)}`} prefetch={false}>Request a correction</Link>. TreatmentLane keeps source-derived information clearly separated from provider-confirmed facts.</p>
        </section>
      </main>

      <aside id="contact" className={`detail-sidebar provider-contact-card${provider.verificationStatus === "provider-confirmed" ? " is-claimed" : ""}`}>
        <h2>Contact information</h2><dl>
          <dt>Location</dt><dd>{street && <>{street}<br /></>}{cityLine}</dd>
          <dt>Map</dt><dd><TrackedContactLink href={mapUrl} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="directions"><MapPinned size={15} /> View map and directions</TrackedContactLink></dd>
          {provider.phone && <><dt>Phone</dt><dd><TrackedContactLink href={`tel:${provider.phone}`} providerId={provider.id} kind="call"><Phone size={15} /> {formatPhone(provider.phone)}</TrackedContactLink></dd></>}
          {provider.website && <><dt>Official website</dt><dd><TrackedContactLink href={provider.website} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="website">Visit website <ExternalLink size={14} /></TrackedContactLink></dd></>}
          {provider.sourceUrl && <><dt>Public source</dt><dd><a href={provider.sourceUrl} rel="noopener noreferrer nofollow" target="_blank">View source record <ExternalLink size={14} /></a></dd></>}
          <dt>Listing status</dt><dd className="listing-status">{isVerified ? <VerifiedTick size={16} /> : <BadgeCheck size={15} />} {verificationLabels[provider.verificationStatus]}</dd>
          <dt>Last reviewed</dt><dd>{provider.lastVerifiedAt ? new Date(provider.lastVerifiedAt).toLocaleDateString("en-US", { dateStyle: "medium" }) : "Not independently reviewed"}</dd>
        </dl>
        {provider.phone && <TrackedContactLink className="button provider-call-button" href={`tel:${provider.phone}`} providerId={provider.id} kind="call"><Phone size={17} /> Call organization</TrackedContactLink>}
        {provider.verificationStatus !== "provider-confirmed" && <Link className="button button-secondary provider-claim-button" href={`/providers/apply?provider=${encodeURIComponent(path)}`} prefetch={false}><BadgeCheck size={17} /> Claim this listing</Link>}
        <p className="form-disclaimer">TreatmentLane does not recommend or guarantee any provider. In an emergency, call 911 or 988.</p>
      </aside>
    </div>
    {provider.phone && <div className="provider-mobile-bar">
      <TrackedContactLink className="button" href={`tel:${provider.phone}`} providerId={provider.id} kind="call" aria-label={`Call ${provider.name} at ${formatPhone(provider.phone)}`}><Phone size={20} /> Call {formatPhone(provider.phone)}</TrackedContactLink>
      <TrackedContactLink className="button button-secondary" href={mapUrl} rel="noopener noreferrer nofollow" target="_blank" providerId={provider.id} kind="directions"><MapPinned size={20} /> Map</TrackedContactLink>
    </div>}
  </>;
}
