"use client";
import { askConfirm, askText } from "./ask";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Reader } from "./Reader";
import { CopyButton } from "./library";
import { Icon, IconButton } from "./icons";
import { toDom, toMarkdown } from "@/lib/noteHtml";
import { TINTS } from "@/lib/noteTints";
import { LockPanel } from "./LockPanel";
import { useNoteEditing } from "./useNoteEditing";
import "@fontsource/marcellus/400.css";
import "./note-popup.css";

type Note = { id: string; name: string; content: string; updated_at: string };
type Props = {
  note: Note; pinned: boolean; published: boolean;
  readOnly?: boolean;
  locked: boolean; onLock: () => void;
  sealed: boolean; onUnlock: () => void;
  tint: string; onTint: (tint: string) => void;
  onPin: () => void; onPublish: (note: Note) => void; onDownload: (note: Note) => void; onDelete: (note: Note) => void;
  save: (id: string, content: string, title?: string) => Promise<void>;
  create: (title: string, content: string) => Promise<string>;
  onDraft: (title: string, content: string) => void; onDiscard: () => void;
  onImport: (input: HTMLInputElement) => Promise<{ title: string; text: string } | undefined>;
  onSaved: (note: Note, oldName: string) => void; onClose: (note: Note, oldName: string | null) => void;
};
const base = (name: string) => name.replace(/\.md$/i, "");

export function NotePopup(props: Props) {
  const [note, setNote] = useState(props.note);
  const [title, setTitle] = useState(base(props.note.name));
  const [status, setStatus] = useState("");
  const [full, setFull] = useState(false);
  const [palette, setPalette] = useState(false);
  const [marking, setMarking] = useState(false);
  // Guests can create a new note once, then view existing notes read-only.
  const lockedOut = !!props.readOnly && !!note.id;
  const viewOnly = marking || lockedOut;
  const body = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  function startSwipe(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipeStart.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  // The sheet follows the finger, so it is clear what letting go will do.
  const pull = (by: number) => { if (dialog.current) dialog.current.style.translate = by ? `0 ${by}px` : ""; };
  function moveSwipe(e: React.PointerEvent<HTMLDivElement>) {
    if (swipeStart.current) pull(Math.max(0, e.clientY - swipeStart.current.y));
  }
  function cancelSwipe() { swipeStart.current = null; pull(0); }
  function finishSwipe(e: React.PointerEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    cancelSwipe();
    if (start && e.clientY - start.y > 80 && Math.abs(e.clientX - start.x) < 100) void close();
  }
  const stored = useRef(props.note);
  const first = useRef(props.note.id ? props.note.name : "");
  const draft = useRef(props.note.content);
  const name = useRef(title);
  name.current = title;
  const changed = useRef(false);
  const timer = useRef(0);
  const queue = useRef(Promise.resolve(true));

  // Saves run one at a time. The title is renamed on blur and close, not mid-word.
  function save(rename = false) {
    clearTimeout(timer.current);
    return queue.current = queue.current.then(async () => {
      const content = draft.current, old = stored.current;
      const next = base(name.current.trim());
      if (props.readOnly && old.id) return true;
      if (!old.id) {
        // A new note is created once it has a title; until then it stays a draft in this browser.
        props.onDraft(name.current, content);
        if (!next || !(rename || (!props.readOnly && document.activeElement === body.current))) return true;
        if (/[/\\]/.test(next)) { setStatus("Titles cannot contain slashes"); return false; }
        setStatus("Saving…");
        try {
          const id = await props.create(next, content);
          const made = { id, name: `${next}.md`, content, updated_at: new Date().toISOString() };
          stored.current = made; first.current = made.name; setNote(made); setStatus("Saved");
          props.onSaved(made, made.name);
          return true;
        } catch { setStatus("Not saved. Is the title already used?"); return false; }
      }
      const retitle = rename && !!next && next !== base(old.name);
      if (content === old.content && !retitle) return true;
      if (retitle && /[/\\]/.test(next)) { setStatus("Titles cannot contain slashes"); return false; }
      setStatus("Saving…");
      try {
        await props.save(old.id, content, retitle ? next : undefined);
        const saved = { ...old, content, name: retitle ? `${next}.md` : old.name, updated_at: new Date().toISOString() };
        stored.current = saved; changed.current = true; setNote(saved); setStatus("Saved");
        props.onSaved(saved, old.name);
        return true;
      } catch { setStatus(retitle ? "Not saved. Is the title already used?" : "Not saved. Retrying on your next change."); return false; }
    });
  }
  function edited() {
    draft.current = toMarkdown(body.current!);
    setStatus("Unsaved");
    clearTimeout(timer.current);
    // Guests save a new note explicitly so it does not turn read-only mid-sentence.
    if (!props.readOnly) timer.current = window.setTimeout(() => void save(), 900);
  }
  async function close() {
    if (!lockedOut && !(await save(true)) && !(await askConfirm("Close without saving?", { message: "Your latest changes are not saved.", ok: "Close anyway", danger: true }))) return;
    aim();
    props.onClose(stored.current, changed.current ? first.current : null);
  }

  // The dialog grows out of this note's card and returns to it. A new note has no card yet, so it rises.
  function aim() {
    const id = stored.current.id, box = dialog.current;
    const card = id && document.querySelector(`[data-note="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    if (!card || !box) return;
    const vars = {
      "--dx": `${card.left + card.width / 2 - window.innerWidth / 2}px`, "--dy": `${card.top + card.height / 2 - window.innerHeight / 2}px`,
      "--sx": `${card.width / box.offsetWidth}`, "--sy": `${card.height / box.offsetHeight}`,
    };
    for (const [key, value] of Object.entries(vars)) box.style.setProperty(key, value);
  }
  useLayoutEffect(aim, []);
  useEffect(() => {
    if (!viewOnly && body.current) toDom(body.current, draft.current);
  }, [viewOnly, props.sealed]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (!lockedOut && draft.current !== stored.current.content) e.preventDefault(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") void close(); };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("keydown", key); };
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const editing = useNoteEditing(dialog, body, edited);
  const run = (command: string, value?: string) => { body.current?.focus(); document.execCommand(command, false, value); edited(); editing.read(); };
  const link = async () => {
    // Typing in the dialog drops the selection, so keep it to put back.
    const picked = window.getSelection();
    const range = picked?.rangeCount ? picked.getRangeAt(0).cloneRange() : null;
    const url = await askText("Link address", "https://", "Add link");
    if (!url || !/^(https?:\/\/|mailto:)\S+$/.test(url)) return;
    body.current?.focus();
    if (range) { const now = window.getSelection(); now?.removeAllRanges(); now?.addRange(range); }
    run("createLink", url);
  };
  // Each inner list is one group on the toolbar, set apart by a separator.
  const format: [React.ReactNode, string, () => void][][] = [
    [["H1", "Heading", () => run("formatBlock", "h1")], ["H2", "Subheading", () => run("formatBlock", "h2")], ["¶", "Normal text", () => run("formatBlock", "p")]],
    [[<Icon key="b" name="bold" />, "Bold", () => run("bold")], [<Icon key="i" name="italic" />, "Italic", () => run("italic")], [<Icon key="l" name="link" />, "Link", link]],
    [[<Icon key="u" name="bullets" />, "Bulleted list", () => run("insertUnorderedList")], [<Icon key="o" name="numbers" />, "Numbered list", () => run("insertOrderedList")], [<Icon key="c" name="checklist" />, "Checklist", editing.checklist], [<Icon key="q" name="quote" />, "Quote", () => run("formatBlock", "blockquote")]],
  ];

  return createPortal(<div className="scrim npop-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) void close(); }}>
    <section ref={dialog} className={full ? "npop full" : "npop"} data-tint={props.tint} role="dialog" aria-modal="true" aria-label={title || "Note"}>
      <div className="npop-drag-handle" aria-hidden="true" onPointerDown={startSwipe} onPointerMove={moveSwipe} onPointerUp={finishSwipe} onPointerCancel={cancelSwipe} />
      <header className="npop-head">
        <input aria-label="Title" enterKeyHint="next" onKeyDown={(e) => {
          // Enter moves on to the note itself.
          if (e.key !== "Enter" || e.nativeEvent.isComposing || !body.current) return;
          e.preventDefault();
          body.current.focus();
          window.getSelection()?.collapse(body.current.firstElementChild ?? body.current, 0);
        }} value={title} readOnly={props.sealed || lockedOut} placeholder="Title" autoFocus={!props.note.id} onChange={(e) => { setTitle(e.target.value); if (!stored.current.id) props.onDraft(e.target.value, draft.current); }} onBlur={() => { if (!props.readOnly) void save(true); }} />
        <div className="npop-window">
          {!props.readOnly && note.id && <IconButton icon="pin" label={props.pinned ? "Unpin" : "Pin to top"} aria-pressed={props.pinned} onClick={props.onPin} />}
          <IconButton icon={full ? "shrink" : "expand"} label={full ? "Smaller" : "Full screen"} onClick={() => setFull(!full)} />
        </div>
      </header>
      {!viewOnly && !props.sealed && <div className="npop-format" role="toolbar" aria-label="Formatting">
        {format.map((group, n) => <Fragment key={n}>
          {n > 0 && <i className="npop-sep" aria-hidden="true" />}
          {group.map(([face, label, act]) => <button type="button" key={label} title={label} aria-label={label} aria-pressed={editing.active.includes(label)} onPointerDown={(e) => e.preventDefault()} onClick={act}>{face}</button>)}
        </Fragment>)}
      </div>}
      <div className="npop-scroll" onScroll={(e) => { editing.setBar(null); editing.setLink(null); e.currentTarget.dataset.scroll = String(e.currentTarget.scrollTop); }}>
        {props.sealed && props.readOnly ? <p className="muted">This note is locked.</p>
          : props.sealed ? <LockPanel id={note.id} onUnlock={props.onUnlock} />
          : viewOnly ? <Reader noteId={note.id} source={note.content} readOnly={props.readOnly} />
          : <div ref={body} className="npop-body" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Note text" data-placeholder="Write something…"
            // Enter makes a <p>, as in a saved note, not the browser's default <div>.
            onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
            onInput={(e) => {
              // A new checklist line starts unticked.
              if ((e.nativeEvent as InputEvent).inputType === "insertParagraph") {
                const at = window.getSelection()?.anchorNode;
                (at instanceof Element ? at : at?.parentElement)?.closest("li[data-checked]")?.setAttribute("data-checked", "false");
              }
              editing.setLink(null);
              edited();
            }}
            onMouseDown={(e) => {
              // The box is drawn to the left of its line.
              const li = (e.target as Element).closest("li[data-checked]");
              if (li && e.clientX < li.getBoundingClientRect().left) { e.preventDefault(); editing.tick(li); }
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
              const at = window.getSelection()?.anchorNode;
              const li = (at instanceof Element ? at : at?.parentElement)?.closest("li[data-checked]");
              if (li) { e.preventDefault(); editing.tick(li); }
            }}
            onMouseOver={(e) => editing.showLink(e.target)}
            onMouseOut={(e) => { if ((e.target as Element).closest("a")) editing.leaveLink(); }}
            onClick={(e) => editing.showLink(e.target)}
            onDoubleClick={(e) => { const href = (e.target as Element).closest("a")?.getAttribute("href"); if (href) { e.preventDefault(); editing.open(href); } }}
            onPaste={(e) => { e.preventDefault(); editing.paste(e.clipboardData.getData("text/plain")); }}
            onDrop={(e) => e.preventDefault()} />}
      </div>
      {!viewOnly && editing.bar && <div className={editing.bar.below ? "npop-pop npop-select below" : "npop-pop npop-select"} role="toolbar" aria-label="Selected text" style={{ left: editing.bar.x, top: editing.bar.y }} onPointerDown={(e) => e.preventDefault()}>
        <button type="button" onClick={() => void editing.copy(window.getSelection()?.toString() ?? "")}>{editing.copied ? "Copied" : "Copy"}</button>
        <button type="button" aria-label="Bold" aria-pressed={editing.active.includes("Bold")} onClick={() => run("bold")}><Icon name="bold" /></button>
        <button type="button" aria-label="Italic" aria-pressed={editing.active.includes("Italic")} onClick={() => run("italic")}><Icon name="italic" /></button>
        <button type="button" aria-label="Link" onClick={link}><Icon name="link" /></button>
      </div>}
      {!viewOnly && !editing.bar && editing.link && <div className="npop-pop npop-link" style={{ left: editing.link.x, top: editing.link.y }} onMouseEnter={editing.keepLink} onMouseLeave={editing.leaveLink} onPointerDown={(e) => e.preventDefault()}>
        <span title={editing.link.href}>{editing.link.href.replace(/^https?:\/\/(www\.)?/, "")}</span>
        <CopyButton text={editing.link.href} label="Copy link" icon="copy" />
        <IconButton icon="external" label="Open website" onClick={() => editing.open(editing.link!.href)} />
      </div>}
      <footer className="npop-foot">
        {note.id ? <>
        {!props.readOnly && <>
        <button type="button" title="Colour" aria-label="Colour" aria-expanded={palette} onClick={() => setPalette(!palette)}><i className="npop-dot" data-tint={props.tint} /></button>
        {palette && <span className="npop-swatches" role="group" aria-label="Note colour">
          {TINTS.map((t) => <button type="button" key={t} title={t || "Default"} aria-label={t || "Default"} aria-pressed={props.tint === t} onClick={() => { props.onTint(t); setPalette(false); }}><i className="npop-dot" data-tint={t} /></button>)}
        </span>}
        </>}
        {props.sealed ? <IconButton icon="lock" label={props.readOnly ? "Locked" : "Locked. Enter the PIN above."} disabled /> : <>
        {!props.readOnly && <>
        <IconButton icon={marking ? "edit" : "highlight"} label={marking ? "Write" : "Highlights"} onClick={async () => { if (marking || await save()) setMarking(!marking); }} />
        <IconButton icon="lock" label={props.locked ? "Remove lock" : "Lock with a PIN"} aria-pressed={props.locked} onClick={async () => { if (props.locked || await save(true)) props.onLock(); }} />
        {!props.locked && <IconButton icon={props.published ? "homeOff" : "home"} label={props.published ? "Remove from homepage" : "Publish to homepage"} onClick={async () => { if (await save(true)) props.onPublish(stored.current); }} />}
        </>}
        <CopyButton text={note.content} label="Copy text" icon="copy" />
        <IconButton icon="download" label="Export .md" onClick={() => props.onDownload({ ...stored.current, content: draft.current })} />
        {!props.readOnly && <IconButton icon="trash" label="Delete" onClick={async () => { clearTimeout(timer.current); await queue.current; props.onDelete(stored.current); }} />}
        </>}
        </> : <>
          <label className="npop-import">Import .md<input type="file" accept=".md,text/markdown" hidden onChange={async (e) => {
            const file = await props.onImport(e.target);
            if (!file) return;
            setTitle(file.title); name.current = file.title; draft.current = file.text; toDom(body.current!, file.text); void save(true);
          }} /></label>
          <button type="button" onClick={() => { clearTimeout(timer.current); props.onDiscard(); }}>Discard</button>
          {props.readOnly && <button type="button" disabled={!base(title.trim())} onClick={() => void save(true)}>Save note</button>}
        </>}
        <small role="status" key={status}>{status || (!note.id ? "Add a title to save" : `Edited ${new Date(note.updated_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`)}</small>
        <button type="button" className="npop-close" onClick={() => void close()}>Close</button>
      </footer>
    </section>
  </div>, document.querySelector(".shell") ?? document.body);
}
