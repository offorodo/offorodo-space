"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "Projects"], ["/about", "About"], ["/search", "Search"]];

export function Header() {
  const path = usePathname();
  function toggle() {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch {}
  }
  return (
    <header>
      <Link className="mark" href="/">Offorodo Space</Link>
      <nav aria-label="Main">
        {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
        <button type="button" onClick={toggle} aria-label="Switch between light and dark theme">◐</button>
      </nav>
    </header>
  );
}
