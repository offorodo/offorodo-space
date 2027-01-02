"use client";
import { SelectSheet } from "./SelectSheet";
import { AskHost } from "./ask";
import { clearCardImages } from "@/lib/cardImages";
import { clearCache, isOwnerDevice, rememberOwner } from "@/lib/cache";
import { animateNew } from "./animateNew";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CompactDock } from "./CompactDock";
import { TabEditor } from "./TabEditor";
import { ApiError, getApi, type Session } from "@/lib/api";
import { ICONS, NAV, NAV_GROUPS } from "@/lib/nav";
import { inOrder, useNavPrefs } from "@/lib/navPrefs";
import { Modal } from "./library";
import { QuickCapture } from "./QuickCapture";
import { CommandPalette } from "./CommandPalette";
import { Toaster } from "./toast";
import { Motion } from "./Motion";
import { Shortcuts } from "./Shortcuts";
import { hintFor } from "@/lib/shortcuts";
import { toggleTheme } from "@/lib/theme";
import { hideBarsOnScroll } from "@/lib/hideBars";
import { offlineStore } from "@/lib/offline/store";
import { watchSync } from "@/lib/offline/sync";
import { clearArticles, downloadArticles } from "@/lib/offline/articles";
import { warmData } from "@/lib/offline/warmData";
import { forgetPlace, pendingResume, useResume } from "@/lib/resume";
import { closeTopLayer, visit } from "@/lib/back";
import { Button, Notice, Skeleton } from "./ui";
import { Icon as Glyph } from "./icons";
import { AccessProvider, accessFor, Lock, Locked } from "./Access";
import { canOpen } from "@/lib/access";

/** An open article lives at /read/:id and still belongs to Reading. */
const within = (path: string, href: string) => path.startsWith(href) || (href === "/reading" && path.startsWith("/read/"));
const Icon = ({ href }: { href: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[href]} /></svg>;

/** Stands in until the server answers, and while offline. It carries no credentials. */
const SAVED: Session = { session: { id: "offline", expires_at: "", created_at: "" }, user: { id: "offline", username: "Owner", role: "owner" }, csrf_token: "" };

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const prefs = useNavPrefs();
  const ordered = inOrder(prefs.order);
  const tabs = prefs.tabs;
  // A custom order is one list; the headings only fit the built-in one.
  const groups = prefs.custom ? [{ label: "Sections", items: ordered }] : NAV_GROUPS;
  // The trail survives the full page loads that happen when navigating offline.
  const trail = useRef<string[] | null>(null);
  useEffect(() => {
    if (!trail.current) {
      try { trail.current = JSON.parse(sessionStorage.getItem("nav:trail") ?? "[]") as string[]; } catch { trail.current = []; }
    }
    trail.current = visit(trail.current, path);
    try { sessionStorage.setItem("nav:trail", JSON.stringify(trail.current)); } catch { /* storage blocked */ }
  }, [path]);

  // Android Back closes the topmost layer first, then walks the app's route history.
  // At the dashboard root it stays in the app. preventDefault tells the Android shell it was handled.
  useEffect(() => {
    const back = (event: Event) => {
      event.preventDefault();
      if (closeTopLayer()) return;
      const history = trail.current ?? [];
      if (history.length > 1) router.replace(history[history.length - 2]!);
      else if (path !== "/dashboard") router.replace("/dashboard");
    };
    window.addEventListener("offorodo:back", back);
    return () => window.removeEventListener("offorodo:back", back);
  }, [path, router]);
  // A new page starts with both bars showing.
  useEffect(() => hideBarsOnScroll(), [path]);
  const [session, setSession] = useState<Session | null>(null);
  // Decided before the first paint and before useResume runs: hold Overview back while reopening.
  const [resuming, setResuming] = useState(false);
  useLayoutEffect(() => {
    if (!isOwnerDevice()) return;
    // The owner's device opens at once with what it saved; the server's answer follows.
    setSession((current) => current ?? SAVED);
    if (pendingResume(path)) setResuming(true);
  }, []);
  useEffect(() => { if (path !== "/dashboard") setResuming(false); }, [path]);
  useResume(path, !!session && !session.guest);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [editingTabs, setEditingTabs] = useState(false);
  // The pill leaves on the tap, without waiting for the new page.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [path]);
  useEffect(() => setMore(false), [path]);
  useEffect(() => { if (!more) setEditingTabs(false); }, [more]);
  const [compact, setCompact] = useState(false);
  useEffect(() => { try { setCompact(localStorage.getItem("nav:compact") === "1"); } catch { /* storage blocked */ } }, []);
  function switchMode(next: boolean) {
    const apply = () => { setCompact(next); setMore(false); };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(() => flushSync(apply));
    else apply();
    try { localStorage.setItem("nav:compact", next ? "1" : "0"); } catch { /* storage blocked */ }
  }

  // Settings asks for compact mode with an event, so the switch animates the same way.
  useEffect(() => {
    const ask = () => switchMode(true);
    window.addEventListener("compact-mode", ask);
    return () => window.removeEventListener("compact-mode", ask);
  }, []);

  const main = useRef<HTMLElement | null>(null);
  const ready = !!session;
  useEffect(() => { if (ready && main.current) return animateNew(main.current); }, [ready, path]);

  useEffect(() => {
    const c = new AbortController();
    getApi().getSession(c.signal).then(async value => {
      // A guest sign-in withdraws the device's offline access to the owner's saved notes.
      await offlineStore.setPreference("offline:trusted-device", !value.guest).catch(() => {});
      if (value.guest) { clearCache(); await clearArticles(); } else rememberOwner();
      if (!c.signal.aborted) { setSession(value); setError(null); }
    }).catch(async (e) => {
      if (c.signal.aborted) return;
      if (e instanceof ApiError && e.kind === "unauthorized") {
        clearCache();
        await clearArticles();
        await offlineStore.setPreference("offline:trusted-device", false);
        router.replace("/login");
        return;
      }
      const trusted = await offlineStore.getPreference<boolean>("offline:trusted-device").catch(() => false);
      if (trusted) {
        // Offline-only shell: the marker grants no API access or credentials.
        setSession(SAVED);
      } else setError("Could not check your session. Connect once to sign in on this device.");
    });
    const reconnect = () => {
      getApi().getSession().then(async value => {
        await offlineStore.setPreference("offline:trusted-device", !value.guest).catch(() => {});
        setSession(value); setError(null);
      }).catch(async e => {
        if (e instanceof ApiError && e.kind === "unauthorized") {
          clearCache();
          await clearArticles();
          await offlineStore.setPreference("offline:trusted-device", false);
          router.replace("/login");
        }
      });
    };
    window.addEventListener("online", reconnect);
    return () => { c.abort(); window.removeEventListener("online", reconnect); };
  }, [router]);

  // Once signed in: send queued note changes from any page, and keep the offline pages ready.
  const signedIn = !!session && session.session.id !== "offline" && !session.guest;
  useEffect(() => {
    if (!signedIn) return;
    const again = () => { void warmData(); void downloadArticles(); };
    // Loading ahead waits until the first screen has had the network and the processor to itself.
    const later = window.setTimeout(() => {
      void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: "warm" }));
      again();
    }, 4000);
    // Load the other pages ahead, so moving to one does not wait for the server.
    const ahead = window.setTimeout(() => NAV.forEach((n) => router.prefetch(n.href)), 1200);
    window.addEventListener("online", again);
    const stop = watchSync(() => window.dispatchEvent(new Event("notes-synced")));
    return () => { window.clearTimeout(later); window.clearTimeout(ahead); window.removeEventListener("online", again); stop(); };
  }, [signedIn, router]);

  // Say so instead of redirecting, so nothing half-typed is thrown away.
  const [expired, setExpired] = useState(false);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const check = () => setOffline(!navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => { window.removeEventListener("online", check); window.removeEventListener("offline", check); };
  }, []);
  useEffect(() => {
    const lost = (e: Event) => setExpired((e as CustomEvent<number>).detail === 401);
    window.addEventListener("auth-lost", lost);
    return () => window.removeEventListener("auth-lost", lost);
  }, []);

  // A temporary session ends on screen as soon as the API stops accepting it. The server decides,
  // so a wrong clock on this device cannot end it early.
  const guestUntil = session?.guest ? session.session.expires_at : null;
  useEffect(() => {
    if (!guestUntil) return;
    // A full load, so nothing already on screen or in memory stays behind.
    const check = () => void getApi().getSession().catch((e) => {
      if (e instanceof ApiError && e.kind === "unauthorized") window.location.replace("/login#ended");
    });
    const every = window.setInterval(check, 30_000);
    const atExpiry = window.setTimeout(check, Math.min(Math.max(Date.parse(guestUntil) - Date.now() + 1000, 1000), 2 ** 31 - 1));
    window.addEventListener("auth-lost", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(every); clearTimeout(atExpiry);
      window.removeEventListener("auth-lost", check); document.removeEventListener("visibilitychange", check);
    };
  }, [guestUntil]);

  // Where "Go back" returns to: the last page this session could open.
  const sections = session?.guest?.sections ?? null;
  const access = useMemo(() => accessFor(sections), [sections]);
  const lastOpen = useRef<string | null>(null);
  useEffect(() => { if (session && canOpen(path, sections)) lastOpen.current = path; }, [path, session, sections]);

  if (error) return <main className="center"><Notice>{error}</Notice></main>;
  if (!session || (resuming && path === "/dashboard")) return <main className="center" aria-busy="true"><div className="card"><Skeleton /></div></main>;

  const allowed = canOpen(path, sections);
  // An open article has the screen to itself; its own bar leads back to Reading.
  const article = allowed && path.startsWith("/read/");
  const current = tabs.findIndex((href) => tapped ? href === tapped : within(path, href));
  const active = current < 0 ? tabs.length : current;
  const lockOf = (href: string) => canOpen(href, sections) ? null : <Lock />;
  const hint = (href: string) => lockOf(href) ?? (hintFor(href) && <kbd aria-hidden="true">{hintFor(href)}</kbd>);

  // Tabs slide in from the side they sit on; every other move just rises.
  function slide(to: number) {
    document.documentElement.dataset.slide = to === active ? "" : to > active ? "next" : "prev";
  }

  async function signOut() {
    // The unsaved draft and offline trust belong to the owner, so a guest signing out leaves them alone.
    try { if (!access.guest) localStorage.removeItem("notes:draft"); } catch { /* storage blocked */ }
    if (!access.guest) { clearCache(); await clearArticles(); forgetPlace(); await offlineStore.setPreference("offline:trusted-device", false).catch(() => {}); }
    await getApi().logout().catch(() => {}); await clearCardImages(); router.replace("/login");
  }

  return (
    <AccessProvider value={access}><div className={`shell${compact ? " compact" : ""}${path === "/dashboard" ? "" : " plain-head"}${article ? " article-open" : ""}`}>
      <a className="skip" href="#content">Skip to content</a>
      <aside className="side">
        <Link className="brand" href="/" aria-label="Offorodo Space home">Offorodo Space</Link>
        <QuickCapture />
        <nav className="nav" aria-label="Main">
          {groups.map((group) => <div className="nav-group" key={group.label}>
            <span className="nav-title">{group.label}</span>
            {group.items.map((n) => <Link key={n.href} href={n.href} aria-current={within(path, n.href) ? "page" : undefined}><Icon href={n.href} />{n.label}{hint(n.href)}</Link>)}
          </div>)}
        </nav>
        <div className="side-foot">
          {!access.guest && <Button className="search-open" onClick={() => window.dispatchEvent(new Event("command-palette"))}><Glyph name="search" />Search <kbd>⌘K</kbd></Button>}
          <Button className="tool" onClick={toggleTheme} aria-label="Switch between light and dark theme"><Glyph name="theme" />Theme</Button>
          <Button className="tool" onClick={() => switchMode(true)}><Glyph name="compact" />Compact</Button>
          <Button className="tool sign-out" onClick={signOut}><Glyph name="signOut" />Sign out</Button>
        </div>
      </aside>
      <main ref={main} className="main" id="content" tabIndex={-1} key={path}>
        {offline && <p className="offline-note" role="status">You’re offline</p>}
        {expired && !access.guest && <Notice>Your session has expired. <a href="/login" target="_blank" rel="noopener">Sign in in a new tab</a>, then try again.</Notice>}
        {allowed ? children : <Locked onBack={() => router.replace(lastOpen.current ?? `/${sections![0]}`)} />}
      </main>
      {/* One pill slides under the current tab; the columns are equal, so its place is just an index. */}
      <nav className="tabbar" aria-label="Sections" style={{ "--tabs": tabs.length + 1, "--at": active } as React.CSSProperties}>
        <i className="tab-thumb" aria-hidden="true" />
        {tabs.map((href) => { const n = NAV.find((x) => x.href === href)!; return <Link key={href} href={href} onClick={() => { slide(tabs.indexOf(href)); setTapped(href); }} aria-current={within(path, href) ? "page" : undefined}><Icon href={href} />{n.label}{lockOf(href)}</Link>; })}
        <button type="button" aria-haspopup="dialog" aria-current={active === tabs.length ? "page" : undefined} onClick={() => setMore(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" /></svg>More
        </button>
      </nav>
      {more && <Modal title={editingTabs ? "Edit navigation" : "More"} onClose={() => setMore(false)}>
        {editingTabs ? <TabEditor onDone={() => setEditingTabs(false)} /> : <>
          <div className="sheet-links">
            {ordered.filter((n) => !tabs.includes(n.href)).map((n) => <Link key={n.href} href={n.href} onClick={() => { delete document.documentElement.dataset.slide; setMore(false); }} aria-current={within(path, n.href) ? "page" : undefined}><Icon href={n.href} />{n.label}{hint(n.href)}</Link>)}
          </div>
          <Button onClick={() => setEditingTabs(true)}>Edit navigation</Button>
          <Button onClick={() => switchMode(true)}>Compact mode</Button>
          <Button onClick={signOut}>Sign out</Button>
        </>}
      </Modal>}
      {compact && !article && <CompactDock path={path} onExpand={() => switchMode(false)} onSignOut={signOut} />}
      {/* The palette is search, which guests cannot open. */}
      {!access.guest && <CommandPalette />}
      <Shortcuts path={path} />
      <Toaster />
      <AskHost />
      <SelectSheet />
      <Motion />
    </div></AccessProvider>
  );
}
