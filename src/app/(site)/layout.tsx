import type { Metadata } from "next";
import { Header } from "./Header";
import { themeScript } from "@/lib/theme";
import "./journal.css";
import "./paper/paper.css";
import "./polish.css";
import "./motion.css";
import "./personal/personal.css";
import { serif } from "./personal/font";
import { publicRead } from "@/lib/publicRead";


export const metadata: Metadata = {
  title: { default: "Offorodo Space", template: "%s · Offorodo Space" },
  description: "A personal journal of things made, written and kept.",
  robots: { index: true, follow: true },
  openGraph: { siteName: "Offorodo Space", type: "website" },
};

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  // The paper-cut palette follows the live theme onto the other public pages.
  const theme = await publicRead<{ base: string } | null>("theme", null);
  return (
    <div className={`j ${serif.variable} ${theme?.base === "paper" ? "paper-site " : theme?.base === "personal" ? "ps-site " : ""}`} style={{ "--serif": 'Georgia, "Times New Roman", serif', "--display": 'Georgia, "Times New Roman", serif' } as React.CSSProperties}>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <footer><span>© {new Date().getFullYear()} Offorodo Space</span></footer>
    </div>
  );
}
