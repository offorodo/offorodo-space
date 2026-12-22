import type { Metadata } from "next";
import "./globals.css";
import "./owner.css";
import { themeScript } from "@/lib/theme";

export const metadata: Metadata = { title: "Offorodo Space", description: "Your private space.", robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: themeScript }} />{children}</body></html>;
}
