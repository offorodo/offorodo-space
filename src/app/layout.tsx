import type { Metadata } from "next";
import " ./globals.css";
import "./owner.css";
import { themeScript } from "@/lib/theme";

export const metadata: Metadata = { title: "Offorodo Space", description: "Your private space.", robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><head><meta name="google-site-verification" content="_4b2h_p1JGIXSxL7zS8aazida6p7b2L14jRpMCNw7n8" /></head><body><script dangerouslySetInnerHTML={{ __html: themeScript }} />{children}</body></html>;
}
