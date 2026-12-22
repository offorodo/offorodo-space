import type { Metadata } from "next";
import Link from "next/link";
import { Young_Serif, Newsreader } from "next/font/google";
import { Header } from "./Header";
import "./journal.css";

const serif = Young_Serif, Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--serif" });
const display = Young_Serif({ subsets: ["latin"], weight: "400", variable: "--display" });
export const metadata: Metadata = {
  title: { default: "Offorodo Space", template: "%s · Offorodo Space" },
  description: "A personal journal of things made, written and kept.",
  robots: { index: true, follow: true },
  openGraph: { siteName: "Offorodo Space", type: "website" },
};
const theme = `try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`j ${serif.variable} ${display.variable}`}>
      <script dangerouslySetInnerHTML={{ __html: theme }} />
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <footer><span>© {new Date().getFullYear()} Offorodo Space</span><Link href="/login">Sign in</Link></footer>
    </div>
  );
}
