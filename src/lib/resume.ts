/** The Android app reopens where it was left: page, scroll position and open note. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const PAGE = "resume:page", NOTE = "resume:note", STARTED = "resume:started";
type Place = { path: string; y: number };
type OpenNote = { vault: string; id: string };

const inApp = () => !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
function read<T>(key: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined; } catch { return undefined; }
}
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } };

export const readOpenNote = () => inApp() ? read<OpenNote>(NOTE) : undefined;
export const saveOpenNote = (note: OpenNote | null) => write(NOTE, note);
export function forgetPlace() {
  try { localStorage.removeItem(PAGE); localStorage.removeItem(NOTE); } catch { /* storage blocked */ }
}

/** Where a fresh app start is about to go, so the start page is never drawn first. */
export function pendingResume(path: string) {
  if (!inApp() || path !== "/dashboard") return false;
  try { if (sessionStorage.getItem(STARTED)) return false; } catch { return false; }
  const last = read<Place>(PAGE);
  return !!last && last.path !== path;
}

export function useResume(path: string, owner: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!owner || !inApp()) return;
    // sessionStorage is empty only when the app has just been started.
    let fresh = false;
    try { fresh = !sessionStorage.getItem(STARTED); sessionStorage.setItem(STARTED, "1"); } catch { /* storage blocked */ }
    const last = read<Place>(PAGE);
    if (fresh && last && path === "/dashboard" && last.path !== path) {
      try { sessionStorage.setItem("resume:scroll", String(last.y)); } catch { /* storage blocked */ }
      router.replace(last.path);
      return;
    }
    // Put the list back where it was once it is tall enough. Articles restore their own place.
    let y = 0;
    try { y = Number(sessionStorage.getItem("resume:scroll")); sessionStorage.removeItem("resume:scroll"); } catch { /* storage blocked */ }
    let tries = 0;
    const restore = y && !path.startsWith("/read/") ? window.setInterval(() => {
      if (document.documentElement.scrollHeight >= y + window.innerHeight || ++tries > 20) { window.scrollTo(0, y); clearInterval(restore); }
    }, 100) : 0;
    let timer = 0;
    const save = () => write(PAGE, { path, y: window.scrollY });
    const later = () => { clearTimeout(timer); timer = window.setTimeout(save, 250); };
    if (!y) save();
    window.addEventListener("scroll", later, { passive: true });
    return () => { clearInterval(restore); clearTimeout(timer); window.removeEventListener("scroll", later); };
  }, [path, owner, router]);
}
