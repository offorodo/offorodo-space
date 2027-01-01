"use client";

import { createElement, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api/client";
import { csrf } from "@/lib/api/real";
import { IconButton } from "@/components/icons";
import { useAccess } from "@/components/Access";
import { keepArticle, pendingProgress, readArticle, saveProgress } from "@/lib/offline/articles";
import { Highlights } from "./Highlights";
import "./reader.css";

type State = {
  bookmark_id: string;
  bookmark: { title: string; url: string; liked_at: string | null; archived_at: string | null };
  article: { status: string; title: string | null; author: string | null; excerpt: string | null; word_count: number | null; error_message: string | null } | null;
  progress: { progress: number; position: number; finished_at: string | null } | null;
};
type Look = { size: number; width: number; theme: "auto" | "light" | "sepia" | "dark" };

const root = "/api/v1/reading";
async function send<T = unknown>(method: string, path: string, body: object, keepalive = false) {
  const headers = await csrf();
  if (!keepalive) return (await apiFetch<{ data: T }>(`${root}/${path}`, { method, body, headers, timeoutMs: 30_000 })).data;
  // Survives the tab closing.
  await fetch(`${root}/${path}`, { method, keepalive, credentials: "include", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) });
  return undefined as T;
}

const TAGS = new Set("P H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE CODE EM STRONG B I A IMG FIGURE FIGCAPTION BR HR SUP SUB TABLE THEAD TBODY TR TH TD".split(" "));
/** Stored HTML is untrusted: rebuild it as elements, copying only allowed tags and attributes. */
function render(node: Node, key: number): ReactNode {
  if (node.nodeType === 3) return node.textContent;
  if (!(node instanceof Element) || !TAGS.has(node.tagName)) return null;
  const tag = node.tagName.toLowerCase();
  const web = (name: string) => { const v = node.getAttribute(name) ?? ""; return /^https?:\/\//i.test(v) ? v : undefined; };
  if (tag === "img") return web("src") ? <img key={key} src={web("src")} alt={node.getAttribute("alt") ?? ""} loading="lazy" referrerPolicy="no-referrer" /> : null;
  if (tag === "br" || tag === "hr") return createElement(tag, { key });
  const props = tag === "a" ? { key, href: web("href"), target: "_blank", rel: "noreferrer" } : { key };
  return createElement(tag, props, ...Array.from(node.childNodes, render));
}

export function ArticleReader({ id }: { id: string }) {
  const [state, setState] = useState<State | null>(null);
  const [html, setHtml] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(true);
  const [percent, setPercent] = useState(0);
  const [look, setLook] = useState<Look>({ size: 21, width: 34, theme: "auto" });
  const body = useRef<HTMLDivElement>(null);
  const textMenu = useRef<HTMLDetailsElement>(null);
  const [slot, setSlot] = useState<HTMLSpanElement | null>(null); // where the highlights button goes
  const router = useRouter();
  const { guest } = useAccess();
  const base = `bookmarks/${encodeURIComponent(id)}`;
  const get = useCallback(async <T,>(path: string) => (await apiFetch<{ data: T }>(`${root}/${path}`)).data, []);

  useEffect(() => {
    try { const saved = localStorage.getItem("reader-look"); if (saved) setLook((l) => ({ ...l, ...JSON.parse(saved) })); } catch { /* private mode */ }
  }, []);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !textMenu.current?.contains(event.target)) textMenu.current?.removeAttribute("open");
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") textMenu.current?.removeAttribute("open"); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, []);

  const change = (next: Partial<Look>) => setLook((l) => {
    const value = { ...l, ...next };
    try { localStorage.setItem("reader-look", JSON.stringify(value)); } catch { /* private mode */ }
    return value;
  });

  const load = useCallback(async (extract: boolean) => {
    setBusy(true); setProblem("");
    const kept = guest ? undefined : await readArticle<State>(id);
    if (kept) { setState(kept.state); setPercent(kept.state.progress?.progress ?? 0); setHtml(kept.html); setBusy(false); }
    try {
      let now = await get<State>(base);
      // A link from before Reading and Bookmarks were split.
      if (now.bookmark_id !== id) return router.replace(`/read/${now.bookmark_id}${location.search}`);
      // A first open fetches the article; a failed one waits for "Try again".
      if (!guest && (extract || !now.article || now.article.status === "pending")) {
        try { await send("POST", `${base}/extract`, {}); }
        catch (e) { setProblem((e as Error).message); }
        now = await get<State>(base);
      }
      // A place saved offline is newer than the server's.
      const waiting = pendingProgress()[id];
      if (waiting && !guest) now = { ...now, progress: { finished_at: null, ...now.progress, ...waiting } };
      setState(now);
      setPercent(now.progress?.progress ?? 0);
      if (now.article?.status === "ready") {
        const text = (await get<{ content: string }>(`${base}/content`)).content;
        setHtml(text); setProblem("");
        if (!guest) await keepArticle(id, now, text);
      }
    } catch (e) { if (!kept) setProblem((e as Error).message); }
    finally { setBusy(false); }
  }, [base, get, guest, id, router]);
  useEffect(() => { void load(false); }, [load]);

  const content = useMemo(() => html ? Array.from(new DOMParser().parseFromString(html, "text/html").body.childNodes, render) : null, [html]);
  const saved = useRef(state?.progress);
  saved.current = state?.progress;

  // Restore the position, then save it (debounced) as the reader scrolls.
  useEffect(() => {
    const el = body.current;
    // A guest's reading is neither tracked nor saved.
    if (guest || !html || !el) return;
    let timer = 0, frame = 0, pending: { progress: number; position: number } | null = null, ready = false;
    const flush = (keepalive = false) => {
      clearTimeout(timer);
      if (pending) { void saveProgress(id, pending, keepalive); pending = null; }
    };
    // Measuring the text forces layout, so do it at most once per frame.
    const scroll = () => { frame ||= requestAnimationFrame(measure); };
    const measure = () => {
      frame = 0;
      if (!ready) return;
      const box = el.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight - box.top) / box.height));
      const position = Math.max(0, Array.from(el.children).findIndex((c) => c.getBoundingClientRect().bottom > 80));
      pending = { progress, position };
      setPercent(progress);
      clearTimeout(timer);
      timer = window.setTimeout(() => flush(), 2000);
    };
    const restore = window.setTimeout(() => {
      const at = saved.current;
      if (at && at.progress < 0.98 && at.position > 0) el.children[at.position]?.scrollIntoView();
      requestAnimationFrame(() => { ready = true; });
    }, 300);
    const hide = () => flush(true);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pagehide", hide);
    return () => { cancelAnimationFrame(frame); clearTimeout(restore); window.removeEventListener("scroll", scroll); window.removeEventListener("pagehide", hide); flush(true); };
  }, [html, base, guest, id]);

  // One session per visit, counting only visible time with recent activity.
  useEffect(() => {
    if (guest || !html) return;
    let session = "", seconds = 0, active = Date.now(), gone = false, opening = false;
    // A session is recorded only after 10 s of reading, so a glance adds no row.
    const open = () => {
      if (opening) return;
      opening = true;
      void send<{ id: string }>("POST", `${base}/sessions`, {}).then((s) => { session = s.id; beat(gone); }).catch(() => { opening = false; });
    };
    const beat = (ended = false) => { if (session) void send("PATCH", `sessions/${session}`, { active_seconds: seconds, ended }, true).catch(() => {}); };
    const end = () => beat(true);
    const touch = () => { active = Date.now(); };
    const tick = window.setInterval(() => {
      if (document.visibilityState !== "visible" || Date.now() - active > 120_000) return;
      seconds += 5;
      if (seconds === 10 || (!session && seconds > 10)) open();
      else if (seconds % 30 === 0) beat();
    }, 5000);
    const events = ["scroll", "pointermove", "keydown", "touchstart"];
    events.forEach((n) => window.addEventListener(n, touch, { passive: true }));
    window.addEventListener("pagehide", end);
    return () => { gone = true; clearInterval(tick); events.forEach((n) => window.removeEventListener(n, touch)); window.removeEventListener("pagehide", end); end(); };
  }, [html, base, guest]);

  async function act(path: string, value: object) {
    try { await send("PATCH", path, value); const now = await get<State>(base); setState(now); if ("progress" in value) setPercent(1); }
    catch (e) { setProblem((e as Error).message); }
  }

  const article = state?.article, mark = state?.bookmark;
  return <div className={`reading ${look.theme}`} style={{ "--size": `${look.size}px`, "--measure": `${look.width}em` } as React.CSSProperties}>
    <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,600;1,400&display=swap" />
    <div className="rule" role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent * 100)} style={{ width: `${percent * 100}%` }} />
    <header>
      <Link href="/reading">← Reading</Link>
      <span className="tools">
      {state && !guest && <>
        <IconButton icon="heart" label={mark?.liked_at ? "Unlike" : "Like"} aria-pressed={!!mark?.liked_at} onClick={() => void act(base, { liked: !mark?.liked_at })} />
        <IconButton icon="archive" label={mark?.archived_at ? "Unarchive" : "Archive"} aria-pressed={!!mark?.archived_at} onClick={() => void act(base, { archived: !mark?.archived_at })} />
      </>}
      <details ref={textMenu} className="reader-text-menu">
        <summary aria-label="Text settings" title="Text settings">A<span>a</span></summary>
        <div>
          <label>Text size<input type="range" min={17} max={28} value={look.size} onChange={(e) => change({ size: +e.target.value })} /></label>
          <label>Width<input type="range" min={26} max={44} value={look.width} onChange={(e) => change({ width: +e.target.value })} /></label>
          <p>{(["auto", "light", "sepia", "dark"] as const).map((t) => <button key={t} aria-pressed={look.theme === t} onClick={() => change({ theme: t })}>{t}</button>)}</p>
        </div>
      </details>
      <span ref={setSlot} />
      </span>
    </header>
    <main>
      {mark && <>
        <h1>{article?.title || mark.title}</h1>
        <p className="byline">
          {article?.author && <span>{article.author}</span>}
          {!!article?.word_count && <span>{Math.max(1, Math.round(article.word_count / 230))} min read</span>}
          <a href={/^https?:\/\//i.test(mark.url) ? mark.url : undefined} target="_blank" rel="noreferrer">Original article</a>
        </p>
        {article?.excerpt && <p className="standfirst">{article.excerpt}</p>}
      </>}
      {busy && <p role="status">Fetching the article…</p>}
      {!busy && (problem || article?.error_message) && <div role="alert">
        <p>{problem || article?.error_message}</p>
        <button onClick={() => void load(true)}>Try again</button>
        {!state && <Link href="/login">Sign in</Link>}
      </div>}
      {guest && !busy && state && state.article?.status !== "ready" && <p role="status">This article has not been fetched.</p>}
      <div className="prose" ref={body}>{content}</div>
      {state && <Highlights id={id} body={body} ready={content} slot={slot} readOnly={guest} />}
      {state && !guest && <footer>
        {content && <button disabled={!!state.progress?.finished_at} onClick={() => void act(`${base}/progress`, { progress: 1, position: 0 })}>{state.progress?.finished_at ? "Finished" : "Mark as finished"}</button>}
      </footer>}
    </main>
  </div>;
}
