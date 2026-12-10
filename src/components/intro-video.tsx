import { PlayCircle } from "lucide-react";
import { absoluteUrl, SITE_NAME } from "@/lib/site";

export const INTRO_VIDEO = {
  src: "/videos/treatmentlane-intro.mp4",
  poster: "/videos/treatmentlane-intro-poster.jpg",
  captions: "/videos/treatmentlane-intro.vtt",
  title: "TreatmentLane in one minute",
  description: "A one-minute introduction to TreatmentLane: a free place to find, compare, and contact addiction and mental health treatment centers across the United States.",
  uploadDate: "2026-12-11T00:00:00+05:30",
  duration: "PT59S",
  watchPath: "/video",
};

export const INTRO_VIDEO_TRANSCRIPT = [
  "Finding help for addiction or mental health can feel overwhelming.",
  "Maybe it’s for you. Maybe it’s for someone you love. And you don’t know where to start.",
  "That’s why we made TreatmentLane.",
  "One free place to find treatment across the United States. More than 33,000 centers, in over 6,000 cities.",
  "Detox. Rehab. Outpatient programs. Therapy. Sober living. All in one place.",
  "Worried about cost? See which insurance each place accepts. More than 16,000 take Medicaid.",
  "Every listing shows the phone number, the services, and how the details were checked.",
  "It’s simple. Search your city. Compare your options. Then call the place that feels right.",
  "Not sure what kind of care you need? Our free guides explain it in plain, simple words.",
  "Recovery starts with one small step. Take it today, at TreatmentLane.com.",
];

/** schema.org VideoObject for pages where the intro video is shown prominently. */
export function introVideoJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: INTRO_VIDEO.title,
    description: INTRO_VIDEO.description,
    thumbnailUrl: [absoluteUrl(INTRO_VIDEO.poster)],
    uploadDate: INTRO_VIDEO.uploadDate,
    duration: INTRO_VIDEO.duration,
    contentUrl: absoluteUrl(INTRO_VIDEO.src),
    inLanguage: "en-US",
    transcript: INTRO_VIDEO_TRANSCRIPT.join(" "),
    publisher: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
  };
}

/** Self-hosted intro video. Nothing downloads until the visitor presses play. */
export function IntroVideo({ caption = true, className = "" }: { caption?: boolean; className?: string }) {
  return (
    <figure className={`intro-video ${className}`.trim()}>
      <div className="intro-video-frame">
        <video controls preload="none" playsInline poster={INTRO_VIDEO.poster} width={1920} height={1080} aria-label={INTRO_VIDEO.title}>
          <source src={INTRO_VIDEO.src} type="video/mp4" />
          <track src={INTRO_VIDEO.captions} kind="captions" srcLang="en" label="English" />
          Your browser cannot play this video. <a href={INTRO_VIDEO.src}>Download the video</a>.
        </video>
      </div>
      {caption ? <figcaption><PlayCircle size={16} aria-hidden="true" /> {INTRO_VIDEO.title}. Captions available.</figcaption> : null}
    </figure>
  );
}
