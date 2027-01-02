"use client";
/* Frosted replacements for window.confirm and window.prompt, which look dated, above all in the Android app. */
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui";
import { Modal } from "./library";
import "./vault-dialog.css";

type Request = { title: string; message?: string; ok: string; danger?: boolean; initial?: string; done: (answer: string | null) => void };

let show: ((next: Request) => void) | null = null;

/** True when the person agrees. */
export function askConfirm(title: string, options: { message?: string; ok?: string; danger?: boolean } = {}) {
  return new Promise<boolean>((resolve) => {
    if (!show) return resolve(window.confirm([title, options.message].filter(Boolean).join(" ")));
    show({ title, ok: "OK", ...options, done: (answer) => resolve(answer !== null) });
  });
}

/** The typed text, or null when cancelled. */
export function askText(title: string, initial = "", ok = "Save") {
  return new Promise<string | null>((resolve) => {
    if (!show) return resolve(window.prompt(title, initial));
    show({ title, initial, ok, done: resolve });
  });
}

export function AskHost() {
  const [request, setRequest] = useState<Request | null>(null);
  const [text, setText] = useState("");
  useEffect(() => {
    show = (next) => {
      setText(next.initial ?? "");
      setRequest((old) => { old?.done(null); return next; });
    };
    return () => { show = null; };
  }, []);
  const answer = useCallback((value: string | null) => {
    setRequest(null);
    // Answer once the dialog is gone and focus is back where it was.
    if (request) setTimeout(() => request.done(value), 0);
  }, [request]);
  // Escape and Android Back close only this dialog, not the note or folder behind it.
  useEffect(() => {
    if (!request) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); answer(null); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [request, answer]);
  const close = useCallback(() => answer(null), [answer]);
  if (!request) return null;
  const typing = request.initial !== undefined;
  return <Modal title={request.title} className="vault-dialog" scrimClass="ask-scrim" onClose={close}>
    <form onSubmit={(e) => { e.preventDefault(); answer(typing ? text : ""); }}>
      {request.message && <p className="vault-hint">{request.message}</p>}
      {typing && <div className="field"><input className="input" aria-label={request.title} value={text} onChange={(e) => setText(e.target.value)} autoFocus autoComplete="off" enterKeyHint="done" /></div>}
      <div className="dialog-actions">
        <Button type="button" onClick={close}>Cancel</Button>
        <Button primary type="submit" className={request.danger ? "destructive" : ""} autoFocus={!typing}>{request.ok}</Button>
      </div>
    </form>
  </Modal>;
}
