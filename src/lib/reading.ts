export type Item = { id: string; title: string; url: string; description: string; tags_json: string; folder_id: string | null; liked_at: string | null; archived_at: string | null; created_at: string;
  author: string | null; cover_url: string | null; excerpt: string | null; word_count: number | null; article_status?: string | null; article_error?: string | null; progress: number | null; finished_at: string | null; read_at: string | null };
export type Mark = { id: string; bookmark_id: string; quote: string; color: string; start_offset: number; prefix: string; suffix: string; created_at: string; note_id: string | null; note: string | null; title: string; url: string; author: string | null };

export const tagsOf = (i: Item): string[] => { try { return JSON.parse(i.tags_json); } catch { return []; } };
export const domain = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
export const status = (i: Item) => i.finished_at ? "finished" : (i.progress ?? 0) > 0 ? "reading" : "unread";

/** Same page despite www, trailing slash, fragment or tracking parameters. */
export function urlKey(raw: string) {
  try {
    const u = new URL(raw);
    [...u.searchParams.keys()].filter((k) => /^(utm_|fbclid$|gclid$)/i.test(k)).forEach((k) => u.searchParams.delete(k));
    u.searchParams.sort();
    return `${domain(raw)}${u.pathname.replace(/\/$/, "")}${u.search}`;
  } catch { return raw; }
}

/** Finds a quote again: of all its occurrences, the one whose surroundings match best, then the nearest. */
export function findQuote(text: string, m: { quote: string; prefix: string; suffix: string; start_offset: number }): number {
  return findSpan(text, m)?.at ?? -1;
}

/** Ignores white space, since a selection made on the original page breaks lines differently from the stored article. */
export function findSpan(raw: string, mark: { quote: string; prefix: string; suffix: string; start_offset: number }): { at: number; length: number } | null {
  const index: number[] = [];
  let text = "";
  for (let i = 0; i < raw.length; i++) if (!/\s/.test(raw[i]!)) { index.push(i); text += raw[i]; }
  const bare = (s: string) => s.replace(/\s/g, "");
  const m = { quote: bare(mark.quote), prefix: bare(mark.prefix), suffix: bare(mark.suffix), start_offset: mark.start_offset };
  if (!m.quote) return null;
  let best = -1, top = -Infinity;
  for (let at = text.indexOf(m.quote); at >= 0; at = text.indexOf(m.quote, at + 1)) {
    let score = 0, n = 0;
    while (n < m.prefix.length && text[at - 1 - n] === m.prefix[m.prefix.length - 1 - n]) n++;
    score += n; n = 0;
    while (n < m.suffix.length && text[at + m.quote.length + n] === m.suffix[n]) n++;
    score += n - Math.abs(at - m.start_offset) / (text.length + 1);
    if (score > top) { top = score; best = at; }
  }
  return best < 0 ? null : { at: index[best]!, length: index[best + m.quote.length - 1]! - index[best]! + 1 };
}

const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
const quoted = (s: string) => s.split("\n").map((l) => `> ${l}`).join("\n");
export function exportAs(format: "json" | "csv" | "md", items: Item[], marks: Mark[]): string {
  const rows = items.map((i) => ({ id: i.id, title: i.title, url: i.url, author: i.author ?? "", source: domain(i.url), description: i.description || i.excerpt || "", saved: i.created_at,
    status: status(i), progress: i.progress ?? 0, last_read: i.read_at ?? "", tags: tagsOf(i),
    highlights: marks.filter((m) => m.bookmark_id === i.id).map((m) => ({ quote: m.quote, color: m.color, note: m.note ?? "", created: m.created_at })) }));
  if (format === "json") return JSON.stringify(rows, null, 2);
  if (format === "csv") {
    const keys = ["id", "title", "url", "author", "source", "description", "saved", "status", "progress", "last_read", "tags", "quote", "color", "note"];
    // One row per highlight; an article without any still gets a row.
    const lines = rows.flatMap((r) => (r.highlights.length ? r.highlights : [{ quote: "", color: "", note: "" }]).map((h) => {
      const all: Record<string, unknown> = { ...r, ...h, tags: r.tags.join("; ") };
      return keys.map((k) => cell(all[k])).join(",");
    }));
    return [keys.join(","), ...lines].join("\r\n");
  }
  return rows.map((r) => [`# ${r.title.replace(/\s+/g, " ")}`, "", `- URL: <${r.url}>`, r.author && `- Author: ${r.author}`, `- Saved: ${r.saved.slice(0, 10)}`, `- Status: ${r.status}`,
    r.tags.length && `- Tags: ${r.tags.join(", ")}`, r.description && `\n${r.description}`,
    ...r.highlights.map((h) => `\n${quoted(h.quote)}${h.note ? `\n\n${h.note}` : ""}`)].filter((l) => typeof l === "string").join("\n")).join("\n\n---\n\n") + "\n";
}

export function download(format: "json" | "csv" | "md", items: Item[], marks: Mark[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([exportAs(format, items, marks)], { type: "text/plain;charset=utf-8" }));
  a.download = `${items.length === 1 ? items[0]!.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) : "offorodo-reading"}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
