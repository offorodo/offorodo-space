/** **bold** and `code` inside a line; everything else stays as typed. */
const inline = (text: string) => text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((part, i) =>
  part.length > 4 && part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong>
  : part.length > 2 && part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1, -1)}</code>
  : part);

/** Small Markdown preview. Builds React elements only, so note HTML is never executed. */
export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, "\n").split(/(```[\s\S]*?(?:```|$))|\n{2,}/).filter((b): b is string => Boolean(b?.trim()));
  return <>{blocks.map((b, i) => {
    if (b.startsWith("```")) return <pre key={i} style={{ overflowX: "auto" }}><code>{b.replace(/^```.*\n?|```$/g, "")}</code></pre>;
    const h = b.match(/^(#{1,3}) (.*)$/);
    if (h) { const H = (["h2", "h3", "h4"] as const)[h[1].length - 1]; return <H key={i}>{inline(h[2])}</H>; }
    const lines = b.split("\n");
    if (lines.every((l) => /^[-*] /.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
    return <p key={i} style={{ whiteSpace: "pre-wrap" }}>{inline(b)}</p>;
  })}</>;
}
