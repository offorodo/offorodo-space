"use client";
/*
 * On touch screens, a dropdown opens as a frosted sheet instead of the system's own list.
 * The real <select> stays and receives the choice, so no screen needs to change.
 */
import { useCallback, useEffect, useState } from "react";
import { Modal } from "./library";
import { Icon } from "./icons";
import "./vault-dialog.css";

export function SelectSheet() {
  const [select, setSelect] = useState<HTMLSelectElement | null>(null);
  useEffect(() => {
    const open = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLSelectElement) || target.disabled || target.multiple || target.size > 1) return;
      if (!target.closest(".shell") || !matchMedia("(pointer: coarse)").matches) return;
      e.preventDefault(); // Keeps the system list closed.
      if (e.type === "click") setSelect(target);
    };
    document.addEventListener("mousedown", open, true);
    document.addEventListener("click", open, true);
    return () => { document.removeEventListener("mousedown", open, true); document.removeEventListener("click", open, true); };
  }, []);
  const close = useCallback(() => setSelect(null), []);
  // Escape and Android Back close only the sheet, not the dialog it was opened from.
  useEffect(() => {
    if (!select) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); close(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [select, close]);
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
  return <Modal title={title} className="vault-dialog options" scrimClass="ask-scrim" onClose={close}>
    <div className="option-list" role="listbox" aria-label={title}>
      {Array.from(select.options, (o, i) => <button type="button" role="option" key={i} disabled={o.disabled} aria-selected={o.selected} onClick={() => choose(o.value)}>
        <span>{o.text}</span>{o.selected && <Icon name="check" />}
      </button>)}
    </div>
  </Modal>;
}
