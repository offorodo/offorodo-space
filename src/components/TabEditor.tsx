"use client";
import { useEffect, useRef, useState } from "react";
import { ICONS, NAV } from "@/lib/nav";
import { TABS_MAX, inOrder, saveNav, useNavPrefs } from "@/lib/navPrefs";
import { Button } from "./ui";

const ROW = 52;
const label = (href: string) => NAV.find((n) => n.href === href)!.label;
const Glyph = ({ href }: { href: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[href]} /></svg>;

/** Choose what the phone tab bar holds, and drag it into order. */
export function TabEditor({ onDone }: { onDone: () => void }) {
  const { order, tabs } = useNavPrefs();
  const [drag, setDrag] = useState<{ href: string; from: number; start: number; by: number } | null>(null);
  const live = useRef(tabs);
  live.current = tabs;

  const place = (href: string, to: number) => {
    const next = live.current.filter((x) => x !== href);
    next.splice(Math.min(Math.max(to, 0), next.length), 0, href);
    if (next.join() === live.current.join()) return;
    live.current = next;
    saveNav("tabs", next);
  };

  // On the window, so the drag carries on when the finger leaves the handle.
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const by = e.clientY - drag.start;
      setDrag({ ...drag, by });
      place(drag.href, Math.round((drag.from * ROW + by) / ROW));
    };
    const up = () => setDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  });

  const others = inOrder(order).filter((n) => !tabs.includes(n.href));
  return <div className="tab-edit">
    <p className="muted">Drag to reorder. The bar holds up to {TABS_MAX}, plus More.</p>
    {/* The rows keep one DOM order and move by position, so each one slides to its new place. */}
    <ul className="tab-rows" style={{ height: tabs.length * ROW }}>
      {NAV.filter((n) => tabs.includes(n.href)).map(({ href }) => {
        const at = tabs.indexOf(href), held = drag?.href === href;
        return <li key={href} className={held ? "held" : undefined} style={{ translate: `0 ${held ? drag.from * ROW + drag.by : at * ROW}px` }}>
          <button type="button" className="tab-minus" aria-label={`Remove ${label(href)}`} disabled={tabs.length === 1} onClick={() => saveNav("tabs", tabs.filter((x) => x !== href))}>−</button>
          <Glyph href={href} /><span>{label(href)}</span>
          <button type="button" className="tab-grip" aria-label={`Move ${label(href)}. Drag, or use the up and down arrow keys.`}
            onPointerDown={(e) => { e.preventDefault(); setDrag({ href, from: at, start: e.clientY, by: 0 }); }}
            onKeyDown={(e) => { const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (by) { e.preventDefault(); place(href, at + by); } }}>≡</button>
        </li>;
      })}
    </ul>
    {!!others.length && <>
      <h3>Add to the bar</h3>
      <ul className="tab-more">
        {others.map(({ href }) => <li key={href}>
          <button type="button" className="tab-plus" aria-label={`Add ${label(href)}`} disabled={tabs.length >= TABS_MAX} onClick={() => saveNav("tabs", [...tabs, href])}>+</button>
          <Glyph href={href} /><span>{label(href)}</span>
        </li>)}
      </ul>
    </>}
    <div className="quick">
      <Button onClick={() => saveNav("tabs", null)}>Reset</Button>
      <Button onClick={onDone}>Done</Button>
    </div>
  </div>;
}
