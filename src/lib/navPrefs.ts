/** The owner's own section order and compact-mode buttons, kept on this device. */
import { useEffect, useState } from "react";
import { NAV } from "./nav";

export const DOCK_MAX = 6;
/** Sections in the phone tab bar, not counting "More". */
export const TABS_MAX = 5;
const DEFAULT_ORDER: string[] = NAV.map((n) => n.href);
const DEFAULT_DOCK = ["/notes", "/projects", "/bookmarks", "/library", "/settings"];
export type NavPrefs = { order: string[]; dock: string[]; tabs: string[]; custom: boolean };

function list(key: string): string[] | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(value) ? value.filter((href) => DEFAULT_ORDER.includes(href)) : null;
  } catch { return null; }
}
function read(): NavPrefs {
  const saved = list("nav:order");
  // Sections added to the app later join at the end.
  const order = saved ? [...saved, ...DEFAULT_ORDER.filter((href) => !saved.includes(href))] : DEFAULT_ORDER;
  // Until the bar is edited, it shows the first four sections of the order.
  const tabs = [...new Set(list("nav:tabs"))].slice(0, TABS_MAX);
  return { order, dock: list("nav:dock") ?? DEFAULT_DOCK, tabs: tabs.length ? tabs : order.slice(0, 4), custom: !!saved };
}
export function saveNav(key: "order" | "dock" | "tabs", value: string[] | null) {
  try { if (value) localStorage.setItem(`nav:${key}`, JSON.stringify(value)); else localStorage.removeItem(`nav:${key}`); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event("nav-prefs"));
}
export function useNavPrefs() {
  const [prefs, setPrefs] = useState<NavPrefs>({ order: DEFAULT_ORDER, dock: DEFAULT_DOCK, tabs: DEFAULT_ORDER.slice(0, 4), custom: false });
  useEffect(() => {
    const load = () => setPrefs(read());
    load();
    window.addEventListener("nav-prefs", load);
    return () => window.removeEventListener("nav-prefs", load);
  }, []);
  return prefs;
}
export const inOrder = (order: string[]) => order.map((href) => NAV.find((n) => n.href === href)!);
