import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { RelatedGuides } from "@/components/related-guides";
import { directoryLinksForGuide, guidesForProvider, cityCareLinksForProvider, type DirectoryLink } from "@/lib/directory-links";
import type { Provider } from "@/lib/types";
import { withQuestionMark } from "@/lib/text-question";

export function DirectoryLinkGrid({ links }: { links: DirectoryLink[] }) {
  if (!links.length) return null;
  return <div className="provider-location-grid">
    {links.map((link) => <Link className="provider-location-link" href={link.href} key={link.href} prefetch={false}><MapPin size={18} /><span><strong>{link.title}</strong><small>{link.detail}</small></span></Link>)}
  </div>;
}

/** End-of-guide block that sends readers into the matching city and care-type pages. */
export async function GuideDirectoryLinks({ slug, title }: { slug: string; title: string }) {
  const block = await directoryLinksForGuide(slug, title).catch(() => null);
  if (!block || (!block.links.length && !block.pillar)) return null;
  return <section className="guide-directory-links" id="find-care" aria-labelledby="find-care-title">
    <h2 id="find-care-title">{withQuestionMark(block.heading)}</h2>
    <p>{block.intro}</p>
    <DirectoryLinkGrid links={block.links} />
    {block.pillar ? <p><Link href={block.pillar.href} prefetch={false}>{block.pillar.title} <ArrowRight size={15} aria-hidden="true" /></Link></p> : null}
  </section>;
}

/** Provider page block: guides for this provider's care types and insurance, plus its city's care-type pages. */
export async function ProviderHelpfulLinks({ provider }: { provider: Provider }) {
  const [guides, careLinks] = await Promise.all([
    guidesForProvider(provider).catch(() => []),
    cityCareLinksForProvider(provider).catch(() => []),
  ]);
  if (!guides.length && !careLinks.length) return null;
  return <>
    {careLinks.length ? <section className="listing-section">
      <span className="section-label">Compare by care type</span><h2>Compare similar programs in {provider.city}</h2>
      <DirectoryLinkGrid links={careLinks} />
    </section> : null}
    {guides.length ? <section className="listing-section">
      <span className="section-label">Before you call</span>
      <RelatedGuides guides={guides} title="Guides that can help you decide" id="provider-guides" />
    </section> : null}
  </>;
}
