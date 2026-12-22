"use client";
import { useEffect, useRef, useState } from "react";
import { Shot } from "./Shot";

export type Meta = { title: string; description: string; image: string; frameable?: boolean };

/** Fetches page details for a link. `onMeta` also receives the previous result so typed values are kept. */
export function LinkPreview({ url, onMeta }: { url: string; onMeta: (next: Meta, previous?: Meta) => void }) {
  const [data, setData] = useState<Meta | null>(null);
  const [status, setStatus] = useState("");
  const last = useRef<Meta | undefined>(undefined);
  const apply = useRef(onMeta);
  apply.current = onMeta;

  useEffect(() => {
    setData(null); setStatus("");
    if (!/^https?:\/\/[^\s/]+\.[^\s]{2,}/.test(url)) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("Fetching details…");
      try {
        const res = await fetch(`/link-preview?url=${encodeURIComponent(url)}`, { signal: c.signal });
        if (!res.ok) throw new Error();
        const next = (await res.json()) as Meta;
        setData(next); setStatus("");
        apply.current(next, last.current); last.current = next;
      } catch { if (!c.signal.aborted) setStatus("Couldn’t read this page. Add the details yourself."); }
    }, 600);
    return () => { clearTimeout(timer); c.abort(); };
  }, [url]);

  if (!/^https?:\/\/[^\s/]+\.[^\s]{2,}/.test(url)) return null;
  // wait until typing settles (status or details present) before asking for a screenshot
  if (!data && !status) return null;
  return <figure className="preview">
    {data && <div className="preview-shot"><Shot url={url} image={data.image} frameable={data.frameable} fallback={<span className="muted">This site has no preview image and does not allow embedding.</span>} /></div>}
    <figcaption>{data ? <><strong>{data.title}</strong><span className="muted">{data.description}</span></> : <span role="status" className="muted">{status}</span>}</figcaption>
  </figure>;
}
