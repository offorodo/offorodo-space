import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./owner.css";
import "./dock.css";
import "./motion.css";
import "./glass.css";
import "./tabbar.css";
import { themeScript } from "@/lib/theme";
import { resumeScript } from "@/lib/resumeScript";
import { ServiceWorker } from "@/components/ServiceWorker";

export const metadata: Metadata = {
  metadataBase: new URL("https://offorodo-space.vercel.app"),
  title: {
    default: "Offorodo | Personal Website",
    template: "%s | Offorodo",
  },
  description: "The personal website and digital space of Offorodo. Explore projects, notes, and ways to connect.",
  applicationName: "Offorodo Space",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  twitter: {
    card: "summary_large_image",
    title: "Offorodo | Personal Website",
    description: "The personal website and digital space of Offorodo. Explore projects, notes, and ways to connect.",
  },
  openGraph: {
    type: "website",
    url: "https://offorodo-space.vercel.app/",
    siteName: "Offorodo Space",
    title: "Offorodo | Personal Website",
    description: "The personal website and digital space of Offorodo.",
  },
};

// Tells a saved page apart from a newer deploy.
const build = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID;

// Lets the page reach behind the camera cutout; glass.css keeps the controls clear of it.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#f7f5f0" />
        {build && <meta name="build" content={build} />}
        <meta name="google-site-verification" content="_4b2h_p1JGIXSxL7zS8aazida6p7b2L14jRpMCNw7n8" />
      </head>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: resumeScript }} />
        <ServiceWorker />
        {children}
      </body>
    </html>
  );
}
