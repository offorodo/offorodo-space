"use client";
import { useEffect, useRef, useState } from "react";
import { Reveal } from "./Reveal";
import { Shot } from "@/components/Shot";
import "./cards.css";

export type CardLink = { id: string; url: string; title: string; note?: string };
const STEP = 6;
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** Preview cards that arrive in batches as the reader scrolls. */
export function LinkCards({ items }: { items: CardLink[] }) {
  const [count, setCount] = useState(STEP);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!more.current || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setCount(n => n + STEP); }, { rootMargin: "0px 0px 120px" });
    io.observe(more.current);
    return () => io.disconnect();
  }, [count, items.length]);
  return <>
    <div className="b-cards">{items.slice(0, count).map((l, i) => <Reveal key={l.id} delay={(i % 2) * 140}>
      <a className="b-card" href={l.url} target="_blank" rel="noreferrer">
        <span className="b-card-shot"><Shot url={l.url} fallback={<i>{host(l.url)}</i>} /></span>
        <strong>{l.title}</strong>
        {l.note && <span>{l.note}</span>}
        <small>{host(l.url)}</small>
      </a>
    </Reveal>)}</div>
    {count < items.length && <button ref={more} type="button" className="b-more" onClick={() => setCount(n => n + STEP)}>Show more links</button>}
  </>;
}
