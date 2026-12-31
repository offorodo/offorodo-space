"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DIRECT, SEQUENCES, SEQUENCE_MS, SPACE_MS, CREATE_HOME, press, timeout, type Action, type CreateId, type Prefix } from "@/lib/shortcuts";
import { Modal } from "./library";
import { useAccess } from "./Access";
import "./shortcuts.css";

// A create request waits here until the page that owns the form is ready for it.
let waiting: { id: CreateId; until: number } | null = null;
const CREATE = "shortcut-create";
const HINT_OFF = "shortcuts:hint-off";

/** Pages call this to open their own creation form when asked. */
export function useCreate(id: CreateId, open: () => void, ready = true) {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      if (waiting?.id !== id) return;
      const fresh = waiting.until > Date.now();
      waiting = null;
      if (fresh) latest.current();
    };
    run();
    window.addEventListener(CREATE, run);
    return () => window.removeEventListener(CREATE, run);
  }, [id, ready]);
}

const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=searchbox]";
/** Space already does something on these, unless the mouse put the focus there. */
const PRESSABLE = "a[href], button, summary, audio, video, [role=button], [tabindex]:not(main)";

export function Shortcuts({ path }: { path: string }) {
  const router = useRouter();
  const { can } = useAccess();
  const [pending, setPending] = useState<Prefix | null>(null);
  const [help, setHelp] = useState(false);
  const [hints, setHints] = useState(true);
  useEffect(() => { try { setHints(localStorage.getItem(HINT_OFF) !== "1"); } catch { /* storage blocked */ } }, []);
  function showHints(on: boolean) {
    setHints(on);
    try { localStorage.setItem(HINT_OFF, on ? "0" : "1"); } catch { /* storage blocked */ }
  }
  const prefix = useRef<Prefix | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // The control last clicked. :focus-visible cannot tell, as any key press switches it on.
  const clicked = useRef<Element | null>(null);

  const hold = useCallback((next: Prefix | null) => {
    window.clearTimeout(timer.current);
    prefix.current = next;
    setPending(next);
  }, []);

  const run = useCallback((action: Action | undefined) => {
    if (!action) return;
    if ("help" in action) return setHelp(true);
    if ("go" in action) {
      waiting = null;
      if (path !== action.go || window.location.search) router.push(action.go);
      return;
    }
    if (action.create === "capture") return void window.dispatchEvent(new Event("quick-capture"));
    const home = CREATE_HOME[action.create]!;
    // A locked section shows its notice instead of a form.
    if (!can(home.slice(1))) { if (path !== home) router.push(home); return; }
    // Open the form right here instead of loading that page first. On its own page, the full form is used.
    // Library is a file picker, which the Library page owns. Reading always uses the dialog, not a browser prompt.
    if (action.create !== "library" && (path !== home || action.create === "reading")) {
      return void window.dispatchEvent(new CustomEvent("quick-capture", { detail: action.create }));
    }
    waiting = { id: action.create, until: Date.now() + 10_000 };
    if (path !== home || window.location.search) router.push(home);
    window.dispatchEvent(new Event(CREATE));
  }, [path, router, can]);

  // A half-typed sequence never carries over to another page.
  useLayoutEffect(() => hold(null), [path, hold]);

  // Layout effect: the listener must know the new page before the next key arrives.
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const target = e.target instanceof Element ? e.target : document.body;
      // Dialogs, menus and text fields keep their keys.
      if (target.closest(TYPING) || document.querySelector("[role=dialog]")) return hold(null);
      if (e.key === "Escape") {
        if (prefix.current) { e.preventDefault(); hold(null); }
        return;
      }
      if (e.key === "Tab") clicked.current = null;
      const name = e.key === " " ? "space" : e.key.toLowerCase();
      if (name !== "space" && !/^[a-z?]$/.test(name)) return;
      if (name === "space") {
        if (e.shiftKey) return;
        const control = target.closest(PRESSABLE);
        if (control && control !== clicked.current) return;
        // On an open article, Space is for scrolling.
        if (!prefix.current && path.startsWith("/read/")) return;
      }
      if (e.repeat) { if (name === "space") e.preventDefault(); return; }
      const step = press(prefix.current, name, path);
      hold(step.pending);
      if (!step.handled) return;
      e.preventDefault();
      // Stops a clicked button from being pressed again by the key.
      if (name === "space") (document.activeElement as HTMLElement | null)?.blur();
      if (step.pending) {
        const held = step.pending;
        timer.current = window.setTimeout(() => {
          hold(null);
          if (!document.querySelector("[role=dialog]") && !document.activeElement?.closest(TYPING)) run(timeout(held, path));
        }, held === "space" ? SPACE_MS : SEQUENCE_MS);
      }
      run(step.action);
    };
    const cancel = () => hold(null);
    const point = (e: PointerEvent) => { clicked.current = e.target instanceof Element ? e.target.closest(PRESSABLE) : null; cancel(); };
    const show = () => setHelp(true);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", point, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("shortcut-help", show);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", point, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("shortcut-help", show);
    };
  }, [path, hold, run]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  const close = useCallback(() => setHelp(false), []);

  return <>
    <div className="keys-hint" role="status">
      {hints && pending && <p>
        <strong>{SEQUENCES[pending].title}</strong>
        {SEQUENCES[pending].entries.map((e) => <span key={e.key}><kbd>{e.key.toUpperCase()}</kbd> {e.label}</span>)}
      </p>}
    </div>
    {help && <Modal title="Keyboard shortcuts" onClose={close}>
      <label className="keys-toggle"><input type="checkbox" checked={hints} onChange={(e) => showHints(e.target.checked)} /> Show the hint after C, P, S or Space</label>
      <div className="keys-list">
        <h3>Go to</h3>
        {DIRECT.map((e) => <div key={e.key}><span>{e.label}</span><kbd>{e.key.toUpperCase()}</kbd></div>)}
        {(["c", "p", "s", "space"] as const).map((p) => <section key={p}>
          <h3>{SEQUENCES[p].title}</h3>
          {SEQUENCES[p].entries.map((e) => <div key={e.key}><span>{e.label}</span><span><kbd>{p === "space" ? "Space" : p.toUpperCase()}</kbd> <kbd>{e.key.toUpperCase()}</kbd></span></div>)}
        </section>)}
        <h3>General</h3>
        {[["Create here", "Space"], ["Search and commands", "Ctrl/⌘ K"], ["Search this page", "/"], ["This list", "?"], ["Cancel or close", "Esc"]].map(([label, k]) => <div key={k}><span>{label}</span><kbd>{k}</kbd></div>)}
      </div>
    </Modal>}
  </>;
}
