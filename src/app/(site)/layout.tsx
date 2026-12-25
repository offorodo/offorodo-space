import type { Metadata } from "next";
import { Cormorant_Garamond, Newsreader } from "next/font/google";
import { Header } from "./Header";
import { themeScript } from "@/lib/theme";
import "./journal.css";
import "./paper/paper.css";
import "./polish.css";
import { publicRead } from "@/lib/publicRead";

const serif = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--serif" });
const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600"], variable: "--display" });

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
    <div className={`j ${theme?.base === "paper" ? "paper-site " : ""}${serif.variable} ${display.variable}`}>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <footer><span>© {new Date().getFullYear()} Offorodo Space</span></footer>
    </div>
  );
}
