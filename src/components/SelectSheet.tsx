"use client";
/*
 * Every dropdown opens as a themed menu beside it, instead of the system's own list.
 * The real <select> stays and receives the choice, so no screen needs to change.
 */
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import "./select-menu.css";

export function SelectSheet() {
  const [select, setSelect] = useState<HTMLSelectElement | null>(null);
  useEffect(() => {
    const open = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLSelectElement) || target.disabled || target.multiple || target.size > 1) return;
      if (!target.closest(".shell")) return;
      // From the keyboard, only the keys that would open the system list.
      if (e.type === "keydown" && !["Enter", " ", "ArrowDown", "ArrowUp"].includes((e as KeyboardEvent).key)) return;
      e.preventDefault(); // Keeps the system list closed.
      if (e.type !== "mousedown") setSelect(target);
    };
    document.addEventListener("mousedown", open, true);
    document.addEventListener("click", open, true);
    document.addEventListener("keydown", open, true);
    return () => { document.removeEventListener("mousedown", open, true); document.removeEventListener("click", open, true); document.removeEventListener("keydown", open, true); };
  }, []);
  const close = useCallback(() => setSelect((field) => { field?.focus(); return null; }), []);
  // Arrow keys walk the choices.
  function walk(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]?.focus();
  }
  // Escape and Android Back close only the sheet, not the dialog it was opened from.
  useEffect(() => {
    if (!select) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); close(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [select, close]);
  // Beside the field: below it, or above when there is more room there.
  const [place, setPlace] = useState<React.CSSProperties>({});
  useLayoutEffect(() => {
    if (!select) return;
    const aim = () => {
      const field = select.getBoundingClientRect(), wide = window.innerWidth, tall = window.innerHeight;
      const width = Math.min(Math.max(field.width, 200), wide - 16);
      const below = tall - field.bottom - 14, above = field.top - 14;
      const down = below >= Math.min(select.options.length * 48 + 12, 320) || below >= above;
      setPlace({
        width, left: Math.max(8, Math.min(field.left, wide - width - 8)), maxHeight: Math.min(down ? below : above, 360),
        ...(down ? { top: field.bottom + 6 } : { bottom: tall - field.top + 6 }),
      });
    };
    aim();
    window.addEventListener("resize", aim);
    return () => window.removeEventListener("resize", aim);
  }, [select]);
  if (!select) return null;

  function choose(value: string) {
    const target = select!;
    close();
    if (value === target.value) return;
    // After the sheet is gone, so a dialog opened by this choice is not closed with it.
    setTimeout(() => {
      // The native setter, then the event React listens for.
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(target, value);
      target.dispatchEvent(new Event("change", { bubbles: true }));
    }, 0);
  }
  const title = select.getAttribute("aria-label") ?? select.closest("label")?.querySelector("span")?.textContent ?? "Choose";
  return createPortal(<div className="option-shade" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
    {/* A dialog, so that Android Back closes it. */}
    <div className="option-menu" role="dialog" aria-modal="true" aria-label={title} style={place}>
      <div className="option-list" role="listbox" aria-label={title} onKeyDown={walk}>
        {Array.from(select.options, (o, i) => <button type="button" role="option" key={i} disabled={o.disabled} aria-selected={o.selected}
          ref={o.selected ? (node) => { node?.scrollIntoView({ block: "nearest" }); node?.focus({ preventScroll: true }); } : undefined} onClick={() => choose(o.value)}>
          <span>{o.text}</span>{o.selected && <Icon name="check" />}
        </button>)}
      </div>
    </div>
  </div>, document.querySelector(".shell") ?? document.body);
}
