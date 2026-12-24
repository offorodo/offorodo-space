"use client";
import { useEffect, useRef, useState } from "react";
import { Shot } from "@/components/Shot";

/** Catches pictures that failed before the page became interactive, when no error event reaches React. */
function useBroken(src: string) {
  const ref = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const img = ref.current;
    setBroken(Boolean(img && img.complete && img.naturalWidth === 0));
  }, [src]);
  return { ref, broken, fail: () => setBroken(true) };
}

export function CardImage({ url, image, screenshot, title }: { url: string; image: string; screenshot?: boolean; title: string }) {
  const { ref, broken, fail } = useBroken(image);
  // The screenshot is asked for only once the page is interactive, so a failure is always seen.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const plate = <span className="h-plate" aria-hidden="true">{title.charAt(0)}</span>;
  if (image && !broken) return <img ref={ref} src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={fail} />;
  return screenshot && mounted ? <Shot url={url} fallback={plate} /> : plate;
}

export function Favicon({ src, letter }: { src: string; letter: string }) {
  const { ref, broken, fail } = useBroken(src);
  return src.startsWith("https://") && !broken
    ? <img ref={ref} className="h-icon" src={src} alt="" width={16} height={16} loading="lazy" referrerPolicy="no-referrer" onError={fail} />
    : <span className="h-icon" aria-hidden="true">{letter}</span>;
}
