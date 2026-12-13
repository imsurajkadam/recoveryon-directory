import { ExternalLink, MessageSquareText, Star } from "lucide-react";
import { sourceDisplayName } from "@/lib/site";
import type { Provider } from "@/lib/types";

// "{name} reviews" searches land here. TreatmentLane does not copy or invent ratings: it points to the
// places where reviews of this provider are actually published, shows a public source rating only with
// its source named and linked, and explains how to read reviews of treatment providers.
export function ProviderReviewSources({ provider }: { provider: Provider }) {
  const where = [provider.city, provider.state].filter(Boolean).join(", ");
  const nameAndPlace = `${provider.name} ${where}`;
  const sourceName = sourceDisplayName(provider.sourceUrl);
  const hasSourceRating = provider.sourceRatingValue !== null && provider.sourceRatingCount !== null && provider.sourceRatingCount > 0 && Boolean(provider.sourceUrl);
  const links = [
    { label: "Google reviews", note: "Patient and family reviews on Google Maps", href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nameAndPlace)}` },
    { label: "Yelp", note: "Reviews and photos on Yelp", href: `https://www.yelp.com/search?find_desc=${encodeURIComponent(provider.name)}&find_loc=${encodeURIComponent(where)}` },
    { label: "Better Business Bureau", note: "Complaints and how they were answered", href: `https://www.bbb.org/search?find_text=${encodeURIComponent(provider.name)}&find_loc=${encodeURIComponent(where)}` },
  ];
  return <section className="listing-section" id="review-sources">
    <span className="section-label">Reputation</span><h2>{provider.name} reviews and ratings</h2>
    <p>TreatmentLane does not rate providers or copy reviews from other sites. To see what patients and families say about {provider.name} in {where}, read its reviews where they are published:</p>
    {hasSourceRating && <p className="listing-rating"><Star size={18} fill="currentColor" /> <strong>{(provider.sourceRatingValue as number).toFixed(1)}</strong> <span>from {(provider.sourceRatingCount as number).toLocaleString("en-US")} reviews on <a href={provider.sourceUrl as string} rel="noopener noreferrer nofollow" target="_blank">{sourceName || "the public source"} <ExternalLink size={13} /></a>. That rating belongs to its source; TreatmentLane has not checked it.</span></p>}
    <div className="provider-location-grid">
      {links.map((link) => <a className="provider-location-link" href={link.href} key={link.label} rel="noopener noreferrer nofollow" target="_blank"><MessageSquareText size={18} /><span><strong>{link.label}</strong><small>{link.note}</small></span></a>)}
    </div>
    <p className="section-caution">How to read treatment reviews: look for recent, specific accounts of intake, staff, and discharge planning rather than star averages. Some facilities ask happy clients for reviews, and some negative reviews come from people who left treatment early. Licensing and accreditation, listed above, are a firmer check than ratings.</p>
  </section>;
}
