import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { IntroVideo, INTRO_VIDEO, INTRO_VIDEO_TRANSCRIPT, introVideoJsonLd } from "@/components/intro-video";
import { JsonLd } from "@/components/json-ld";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Watch: TreatmentLane in one minute",
  description: INTRO_VIDEO.description,
  alternates: { canonical: INTRO_VIDEO.watchPath },
  openGraph: {
    title: "Watch: TreatmentLane in one minute",
    description: INTRO_VIDEO.description,
    url: absoluteUrl(INTRO_VIDEO.watchPath),
    type: "video.other",
    images: [{ url: absoluteUrl(INTRO_VIDEO.poster), width: 1920, height: 1080, alt: "TreatmentLane intro video" }],
    videos: [{ url: absoluteUrl(INTRO_VIDEO.src), type: "video/mp4", width: 1920, height: 1080 }],
  },
};

export default function VideoPage() {
  return <>
    <JsonLd data={introVideoJsonLd()} />
    <section className="section video-page-hero">
      <div className="shell video-narrow">
        <span className="kicker plain">Watch in 1 minute</span>
        <h1>TreatmentLane in one minute</h1>
        <p className="lead">What TreatmentLane is, what you can find here, and how to go from searching to calling the right place.</p>
        <IntroVideo />
        <div className="video-actions">
          <Link className="button" href="/directory" prefetch={false}>Find care near you <ArrowRight size={18} /></Link>
          <Link className="button button-secondary" href="/guides" prefetch={false}>Read our free guides</Link>
        </div>
      </div>
    </section>
    <section className="section section-snug section-tint">
      <div className="content-shell">
        <h2>Transcript</h2>
        {INTRO_VIDEO_TRANSCRIPT.map((line) => <p key={line}>{line}</p>)}
        <p className="video-crisis-note">In a crisis? Call or text <a href="tel:988">988</a>, or see <Link href="/emergency-help" prefetch={false}>emergency help options</Link>.</p>
      </div>
    </section>
  </>;
}
