"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";

export type GalleryPhoto = { src: string; large: string; alt: string; unoptimized: boolean };

/**
 * Photos lead the listing, because people recognize a place by its pictures before they read about it.
 * Phones get a full-width swipeable strip with a "1 of 5" counter (shoppers swipe whatever the indicator,
 * and a counter is clearer than dots). Computers get a large main photo with the rest beside it.
 * Any photo opens a full-screen viewer with big previous and next buttons.
 */
export function ProviderGallery({ photos, name }: { photos: GalleryPhoto[]; name: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);
  const [viewing, setViewing] = useState(0);
  const count = photos.length;

  useEffect(() => {
    const track = trackRef.current;
    if (!track || count < 2) return;
    const onScroll = () => {
      const index = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
      setCurrent(Math.min(Math.max(index, 0), count - 1));
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, [count]);

  const open = useCallback((index: number) => {
    setViewing(index);
    dialogRef.current?.showModal();
  }, []);
  const step = useCallback((delta: number) => setViewing((index) => (index + delta + count) % count), [count]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    dialog.addEventListener("keydown", onKey);
    return () => dialog.removeEventListener("keydown", onKey);
  }, [step]);

  return <div className={`listing-gallery listing-gallery-count-${Math.min(count, 5)}`}>
    <div className="listing-gallery-track" ref={trackRef}>
      {photos.map((photo, index) => <button type="button" className="listing-gallery-item" key={photo.src} onClick={() => open(index)} aria-label={`Open photo ${index + 1} of ${count} of ${name}`}>
        <Image src={photo.src} alt={photo.alt} fill sizes={index === 0 ? "(max-width: 760px) 100vw, 60vw" : "(max-width: 760px) 100vw, 30vw"} priority={index === 0} loading={index === 0 ? undefined : "eager"} unoptimized={photo.unoptimized} />
      </button>)}
    </div>
    {count > 1 && <span className="listing-gallery-counter" aria-hidden="true">{current + 1} of {count}</span>}
    <button type="button" className="listing-gallery-all" onClick={() => open(0)}><Expand size={18} /> {count > 1 ? `See all ${count} photos` : "See photo"}</button>

    <dialog className="listing-viewer" ref={dialogRef} aria-label={`Photos of ${name}`} onClick={(event) => { if (event.target === dialogRef.current) dialogRef.current?.close(); }}>
      <div className="listing-viewer-bar">
        <span>{viewing + 1} of {count}</span>
        <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close photos"><X size={26} /> Close</button>
      </div>
      <div className="listing-viewer-photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photos[viewing]?.large} alt={photos[viewing]?.alt || ""} />
      </div>
      {count > 1 && <div className="listing-viewer-nav">
        <button type="button" onClick={() => step(-1)} aria-label="Previous photo"><ChevronLeft size={28} /> Previous</button>
        <button type="button" onClick={() => step(1)} aria-label="Next photo">Next <ChevronRight size={28} /></button>
      </div>}
    </dialog>
  </div>;
}
