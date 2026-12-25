import type { MetadataRoute } from "next";

const SITE_URL = "https://offorodo-space.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: SITE_URL, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/about`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/writing`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/photographs`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/work`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/shared`, lastModified, changeFrequency: "weekly", priority: 0.7 },
  ];
}
