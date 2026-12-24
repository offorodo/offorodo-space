"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Cormorant_Garamond } from "next/font/google";
import { toggleTheme } from "@/lib/theme";
import "./hero.css";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--mast" });

export interface HeroCard { kind: string; title: string; text?: string; image?: string; href: string }

const nav = [["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "Projects"], ["/about", "About"], ["/search", "Search"]];

/** Breaks the headline into balanced lines; the last one is set in italic. */
function lines(title: string) {
  const words = title.trim().split(/\s+/);
  const count = Math.min(words.length, title.length > 40 ? 3 : 2);
  const out: string[] = [];
  let rest = words;
  for (let left = count; left > 1; left--) {
    const target = rest.join(" ").length / left;
    let take = 1;
    while (take < rest.length - left + 1 && rest.slice(0, take + 1).join(" ").length <= target + 3) take++;
    out.push(rest.slice(0, take).join(" "));
    rest = rest.slice(take);
  }
  return [...out, rest.join(" ")];
}

export function Hero({ title, description, cards, next, onOrnament }: { title: string; description: string; cards: HeroCard[]; next: string; onOrnament: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [now, setNow] = useState<Date | null>(null); // the visitor's clock, so set after mount

  useEffect(() => {
    setNow(new Date());
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 24);
      root.current?.style.setProperty("--s", still.matches ? "0" : String(Math.min(window.scrollY, window.innerHeight * 1.2)));
    };
    const onScroll = () => { frame ||= requestAnimationFrame(update); };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    return () => { removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);

  const hour = now?.getHours() ?? 9;
  const greeting = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return <div ref={root} className={`h ${display.variable}`}>
    <header className={scrolled ? "h-bar on" : "h-bar"}>
      <Link className="h-brand" href="/">Offorodo <em>Space</em></Link>
      <nav aria-label="Main">
        {nav.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
      </nav>
      <button type="button" onClick={toggleTheme} aria-label="Switch between light and dark theme">◐</button>
    </header>

    <div className="h-scene" aria-hidden="true">
      <i className="h-sky" /><i className="h-clouds"><b /></i><i className="h-hills" /><i className="h-trees" />
      <i className="h-shade" />
    </div>

    <div className="h-copy">
      <p className="h-date">{now ? <>{greeting}<span /><time>{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</time></> : "\u00a0"}</p>
      <h1>{lines(title).map((l, i) => <span key={i}><span style={{ animationDelay: `${.2 + i * .16}s` }}>{l}</span></span>)}</h1>
      <p className="h-lede">{description}</p>
      <p className="h-actions">
        <a className="h-button" href={next}>Start reading</a>
        <button type="button" className="h-orn" aria-label="Ornament" onClick={onOrnament}>❦</button>
      </p>
    </div>

    {cards.length > 0 && <ul className="h-cards">
      {cards.map((c, i) => <li key={c.kind} className={`h-card h-card${i}`}>
        <a href={c.href}>
          {i === 0 && (c.image ? <img src={c.image} alt="" /> : <span className="h-crop" />)}
          <small>{c.kind}</small>
          <strong>{c.title}</strong>
          {c.text && <span>{c.text}</span>}
        </a>
      </li>)}
    </ul>}
  </div>;
}
