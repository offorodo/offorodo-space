"use client";
import { useEffect, useRef, useState } from "react";
import { Reveal } from "./Reveal";
import { Shot } from "@/components/Shot";
import "./cards.css";

export type CardItem = { id: string; title: string; url?: string; note?: string; image?: string; text?: string };

/** A screenshot service cannot reach addresses on your own machine or network. */
function publicHost(url = "") {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || !h.includes(".") ? "" : h;
  } catch { return ""; }
}

function Card({ item }: { item: CardItem }) {
  const host = publicHost(item.url);
  const image = item.image?.startsWith("https://") ? item.image : "";
  const letter = <i className={item.text ? undefined : "b-letter"}>{item.text ? item.text.slice(0, 140) : item.title.slice(0, 1)}</i>;
  const body = <>
    <span className="b-card-shot">{host ? <Shot url={item.url!} fallback={letter} /> : image ? <img src={image} alt="" loading="lazy" /> : letter}</span>
    <strong>{item.title}</strong>
    {item.note && <span className="b-card-note">{item.note}</span>}
  </>;
  const long = (item.text?.length ?? 0) > 140;
  return <Reveal className="b-slot">
    {item.url ? <a className="b-card" href={item.url} target="_blank" rel="noreferrer">{body}{host && <small>{host}</small>}</a>
      : <div className="b-card" tabIndex={0}>{body}{long && <details><summary>Read in full</summary><p>{item.text}</p></details>}</div>}
  </Reveal>;
}

/** A tilted pastel note; its picture, if any, sits in a circle at the bottom. */
function Note({ item }: { item: CardItem }) {
  const text = item.text ?? "";
  const long = text.length > 320;
  return <Reveal className="b-slot">
    <article className="b-sticky" tabIndex={0}>
      <strong>{item.title}</strong>
      <p>{long ? text.slice(0, 300).trimEnd() + "…" : text}</p>
      {long && <details><summary>Read in full</summary><p>{text}</p></details>}
      {item.image?.startsWith("https://") && <img src={item.image} alt="" loading="lazy" />}
    </article>
  </Reveal>;
}

/** A horizontal row that drifts back and forth, and stops while someone is using it. */
export function LinkCards({ items, notes = false }: { items: CardItem[]; notes?: boolean }) {
  const rail = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [paused, setPaused] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 4);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [items.length]);
  useEffect(() => {
    const el = rail.current;
    if (!el || paused || !overflows || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, last = 0, x = el.scrollLeft, dir = 1;
    const tick = (now: number) => {
      const max = el.scrollWidth - el.clientWidth;
      if (busy.current || el.querySelector("details[open]")) x = el.scrollLeft;
      else if (last) {
        x += dir * Math.min(now - last, 50) * 0.03;
        if (x >= max) { x = max; dir = -1; } else if (x <= 0) { x = 0; dir = 1; }
        el.scrollLeft = x;
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, overflows]);
  const hold = (on: boolean) => () => { busy.current = on; };
  return <div className="b-row">
    <div ref={rail} className={notes ? "b-rail b-stickies" : "b-rail"} onPointerEnter={hold(true)} onPointerLeave={hold(false)} onPointerDown={hold(true)}
      onPointerUp={hold(false)} onPointerCancel={hold(false)} onFocus={hold(true)} onBlur={hold(false)}>
      {items.map(item => notes ? <Note key={item.id} item={item} /> : <Card key={item.id} item={item} />)}
    </div>
    {overflows && <button type="button" className="b-more" onClick={() => setPaused(p => !p)}>{paused ? "Play" : "Pause"}</button>}
  </div>;
}
