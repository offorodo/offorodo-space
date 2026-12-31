"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import "./pin-dialog.css";

/** Asks for a new four-digit PIN, twice. */
export function PinDialog({ name, onDone, onClose }: { name: string; onDone: (pin: string) => void; onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);

  // Escape closes this dialog only, not the note behind it.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [onClose]);

  function typed(value: string) {
    const next = value.replace(/\D/g, "").slice(0, 4);
    setPin(next); setError("");
    if (next.length < 4) return;
    if (!first) { setFirst(next); setPin(""); }
    else if (next === first) onDone(next);
    else { setFirst(""); setPin(""); setError("The PINs did not match. Start again."); setShake((n) => n + 1); }
  }

  const heading = first ? "Repeat the PIN" : "Choose a 4-digit PIN";
  return createPortal(<div className="scrim pin-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="pin-box" role="dialog" aria-modal="true" aria-label={heading}>
      <span className="pin-badge"><Icon name="lock" /></span>
      <strong>{heading}</strong>
      <p>{name}</p>
      <label key={shake} className={error ? "pin-cells wrong" : "pin-cells"}>
        {[0, 1, 2, 3].map((i) => <i key={i} data-filled={i < pin.length} data-next={i === pin.length} />)}
        <input aria-label="4-digit PIN" type="text" inputMode="numeric" autoComplete="off" autoFocus value={pin} onChange={(e) => typed(e.target.value)} />
      </label>
      <small role="alert">{error}</small>
      <button type="button" onClick={onClose}>Cancel</button>
    </section>
  </div>, document.querySelector(".shell") ?? document.body);
}
