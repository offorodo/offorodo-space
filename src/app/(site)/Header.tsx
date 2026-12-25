"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { toggleTheme } from "@/lib/theme";

const links = [["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "Projects"], ["/shared", "Shared"], ["/about", "About"], ["/search", "Search"]];

export function Header() {
  const path = usePathname();
  return (
    <header>
      <Link className="mark" href="/">Offorodo Space</Link>
      <nav aria-label="Main">
        {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
        <button type="button" onClick={toggleTheme} aria-label="Switch between light and dark theme">◐</button>
      </nav>
    </header>
  );
}
