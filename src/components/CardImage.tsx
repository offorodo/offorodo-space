"use client";
import { useEffect, useRef, useState } from "react";
import { imageKey, loadImage, peekImage, type CardArt } from "@/lib/cardImages";
import { Icon } from "./icons";
import "./card-image.css";

/** Loads only once the element is near the screen. */
function useArt(url: string, image?: string | null, icon = false) {
  const key = /^https?:\/\//i.test(url) ? imageKey(url, image, icon) : "";
  const ref = useRef<HTMLSpanElement>(null);
  const [loaded, setLoaded] = useState<{ key: string; art: CardArt | null }>({ key: "", art: null });
  useEffect(() => {
    if (!key) return;
    let live = true;
    const load = () => void loadImage(key).then((art) => { if (live) setLoaded({ key, art }); });
    let watch: IntersectionObserver | undefined;
    if (peekImage(key) !== undefined || typeof IntersectionObserver === "undefined" || !ref.current) load();
    else {
      watch = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) { watch?.disconnect(); load(); } }, { rootMargin: "300px" });
      watch.observe(ref.current);
    }
    return () => { live = false; watch?.disconnect(); };
  }, [key]);
  return { ref, art: loaded.key === key ? loaded.art : peekImage(key) ?? null };
}

function look(url: string) {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* not a URL */ }
  // The same site always gets the same colour.
  const hue = [...host].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  return { letter: (host.charAt(0) || "?").toUpperCase(), hue };
}

/** A link's share image or icon, with a tinted initial while there is none. */
export function CardImage({ url, image }: { url: string; image?: string | null }) {
  const { ref, art } = useArt(url, image);
  const { letter, hue } = look(url);
  return <span ref={ref} className="card-image" data-kind={art?.kind ?? "none"} style={{ "--hue": hue } as React.CSSProperties}>
    {art ? <img src={art.src} alt="" decoding="async" draggable={false} /> : <b aria-hidden="true">{letter}</b>}
  </span>;
}

export function SiteIcon({ url }: { url: string }) {
  const { ref, art } = useArt(url, null, true);
  return <span ref={ref} className="site-icon">{art ? <img src={art.src} alt="" width={16} height={16} /> : <Icon name="globe" />}</span>;
}
