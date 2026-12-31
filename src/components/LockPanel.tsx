"use client";
import { useState } from "react";
import { Icon } from "./icons";
import { tryPin } from "@/lib/noteLock";
import "./pin-dialog.css";

/** Stands where a locked note's text would be, until its PIN is entered. */
export function LockPanel({ id, onUnlock }: { id: string; onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const wrong = await tryPin(id, pin);
    if (!wrong) return onUnlock();
    setError(wrong); setPin("");
  }
  return <div className="lock-panel">
    {/* Filler, not the note: nothing private is in the page while it is locked. */}
    <div className="lock-veil" aria-hidden="true"><i /><i /><i /><i /></div>
    <span className="lock-mark"><Icon name="lock" /></span>
    <strong>This note is locked</strong>
    <p>Enter its PIN to read and edit it.</p>
    <form onSubmit={(e) => void submit(e)}>
      <label htmlFor="note-pin"><Icon name="key" />Note PIN</label>
      <span className="lock-field">
        {/* A text field drawn as dots, so the browser never offers to save the PIN. */}
        <input id="note-pin" type="text" inputMode="numeric" autoComplete="off" autoFocus maxLength={4} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(""); }} />
        <span aria-hidden="true">{"•".repeat(pin.length)}</span>
      </span>
      <button type="submit" disabled={pin.length < 4}>Unlock</button>
    </form>
    <small role="alert">{error}</small>
  </div>;
}
