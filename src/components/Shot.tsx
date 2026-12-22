"use client";
import { useEffect, useState } from "react";

/** The page's preview image; without one, a scaled-down live view of the page if it allows framing. */
export function Shot({ url, image, frameable, fallback = null }: { url: string; image?: string | null; frameable?: boolean; fallback?: React.ReactNode }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [image]);
  if (image && !broken) return <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  // never frame our own origin: the sandbox would not contain it
  if (!frameable || typeof window === "undefined" || url.startsWith(window.location.origin)) return <>{fallback}</>;
  return <span className="live" aria-hidden="true"><iframe src={url} title="" tabIndex={-1} loading="lazy" scrolling="no" sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" /></span>;
}
