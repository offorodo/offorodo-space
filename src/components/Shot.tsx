"use client";
import { useEffect, useState } from "react";

// Free screenshot service. It receives the link, so links that may carry a secret are never sent.
function screenshot(url: string) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash || !u.hostname.includes(".")) return "";
    return `https://s.wordpress.com/mshots/v1/${encodeURIComponent(u.href)}?w=800&h=450`;
  } catch { return ""; }
}

/** The given image if it loads, otherwise a screenshot of the page, otherwise the fallback. */
export function Shot({ url, image, fallback = null }: { url: string; image?: string | null; fallback?: React.ReactNode }) {
  const [broken, setBroken] = useState(false);
  const [tries, setTries] = useState(0);
  const [pending, setPending] = useState(false);
  useEffect(() => { setBroken(false); }, [image]);
  useEffect(() => { setTries(0); setPending(false); }, [url]);
  const shot = screenshot(url);
  const own = image && !broken ? image : "";
  const src = own || (shot && tries < 6 ? `${shot}&try=${tries}` : "");

  // The service answers with a 400x300 placeholder while it is still rendering, so ask again.
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => { setPending(false); setTries((n) => n + 1); }, 4000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  if (!src) return <>{fallback}</>;
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer"
    onLoad={(e) => { if (!own && e.currentTarget.naturalWidth === 400) setPending(true); }}
    onError={() => (own ? setBroken(true) : setTries(6))} />;
}
