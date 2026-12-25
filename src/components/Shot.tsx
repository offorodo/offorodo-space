"use client";
import { useEffect, useRef, useState } from "react";

/** WordPress's free screenshot service. It only receives the address, and can only see what a signed-out visitor sees. */
const screenshot = (url: string) => `https://s0.wp.com/mshots/v1/${encodeURIComponent(url)}?w=1280&h=720`;

function Screenshot({ url, fallback }: { url: string; fallback: React.ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A server-rendered image can fail before React is listening for the error.
  useEffect(() => { if (img.current?.complete && !img.current.naturalWidth) setBroken(true); }, []);
  useEffect(() => {
    if (!waiting || attempt >= 10) return;
    const timer = setTimeout(() => { setWaiting(false); setAttempt((n) => n + 1); }, 3000 + attempt * 1500);
    return () => clearTimeout(timer);
  }, [waiting, attempt]);
  if (broken || !/^https?:\/\//i.test(url)) return <>{fallback}</>;
  // A new screenshot takes a few seconds; until then the service sends a small 400x300 placeholder.
  return <>
    {waiting && fallback}
    <img ref={img} src={`${screenshot(url)}${attempt ? `&retry=${attempt}` : ""}`} alt="" referrerPolicy="no-referrer" style={waiting ? { display: "none" } : undefined}
      onLoad={(e) => { if (e.currentTarget.naturalWidth === 400 && e.currentTarget.naturalHeight === 300) setWaiting(true); }}
      onError={() => setBroken(true)} />
  </>;
}

/** The page's own preview image; without one, a screenshot of the page. */
export function Shot({ url, image, fallback = null }: { url: string; image?: string | null; fallback?: React.ReactNode }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [image]);
  if (image && !broken) return <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <Screenshot key={url} url={url} fallback={fallback} />;
}
