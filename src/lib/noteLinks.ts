export const URL_IN_TEXT = /(https?:\/\/[^\s<>"]*[^\s<>".,;:!?'\])])/;
const SPELLED: Record<string, string> = { github: "GitHub", gitlab: "GitLab", youtube: "YouTube", linkedin: "LinkedIn", chatgpt: "ChatGPT" };

/** "https://www.github.com/a/b" reads as "GitHub". */
export function siteName(url: string) {
  let host: string;
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
  if (/^[\d.]+$|^\[|^[^.]+$/.test(host)) return host;
  const parts = host.split(".");
  // In names such as bbc.co.uk the site is third from the end.
  const name = parts.length > 2 && parts[parts.length - 2]!.length <= 3 ? parts[parts.length - 3]! : parts[parts.length - 2]!;
  return SPELLED[name] ?? name[0]!.toUpperCase() + name.slice(1);
}

/** An address that is safe inside Markdown's [name](address). */
export const linkAddress = (url: string) => { try { return new URL(url).href.replace(/\(/g, "%28").replace(/\)/g, "%29"); } catch { return ""; } };
