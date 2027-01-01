/** **bold** and `code` inside a line; everything else stays as typed. */
const inline = (text: string) => text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((part, i) =>
  part.length > 4 && part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong>
  : part.length > 2 && part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1, -1)}</code>
  : part);

/** Small Markdown preview. Builds React elements only, so note HTML is never executed. */
export function Markdown({ source, rich }: { source: string; rich?: boolean }) {
  if (rich) return <>{blocksOf(source)}</>;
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

/* Notes use a fuller, line-based reading of Markdown. Public pages keep the small one above. */
const fine = (text: string): React.ReactNode[] => text.split(/(!\[[^\]\n]*\]\(https?:\/\/[^)\s]+\)|`[^`\n]+`|\*\*[^\n]+?\*\*|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/).map((part, i) => {
  if (i % 2 === 0) return part;
  if (part.startsWith("![")) {
    const at = part.indexOf("](");
    return <img key={i} className="reader-image" src={part.slice(at + 2, -1)} alt={part.slice(2, at)} loading="lazy" referrerPolicy="no-referrer" style={{ display: "block", maxWidth: "100%", height: "auto", margin: "1rem auto", borderRadius: 12 }} />;
  }
  if (part[0] === "`") return <code key={i}>{part.slice(1, -1)}</code>;
  if (part.startsWith("**")) return <strong key={i}>{fine(part.slice(2, -2))}</strong>;
  if (part[0] === "*") return <em key={i}>{fine(part.slice(1, -1))}</em>;
  const at = part.indexOf("](");
  return <a key={i} href={part.slice(at + 2, -1)} target="_blank" rel="noopener noreferrer">{part.slice(1, at)}</a>;
});

function blocksOf(source: string) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: React.ReactNode[] = [];
  const special = /^(```|#{1,3} |[-*] |\d+\. |> ?)/;
  for (let i = 0; i < lines.length;) {
    const line = lines[i], key = i;
    const take = (re: RegExp) => { const got: string[] = []; while (i < lines.length && re.test(lines[i])) got.push(lines[i++].replace(re, "")); return got; };
    const h = line.match(/^(#{1,3}) (.*)$/);
    if (!line.trim()) i++;
    else if (line.startsWith("```")) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) code.push(lines[i]);
      i++; out.push(<pre key={key}><code>{code.join("\n")}</code></pre>);
    } else if (h) { const H = (["h2", "h3", "h4"] as const)[h[1].length - 1]; out.push(<H key={key}>{fine(h[2])}</H>); i++; }
    else if (/^[-*] /.test(line)) out.push(<ul key={key}>{take(/^[-*] /).map((t, j) => {
      const task = t.match(/^\[([ xX])\](?: |$)/);
      return <li key={j} data-checked={task ? task[1] !== " " : undefined}>{fine(task ? t.slice(task[0].length) : t)}</li>;
    })}</ul>);
    else if (/^\d+\. /.test(line)) out.push(<ol key={key} start={parseInt(line, 10)}>{take(/^\d+\. /).map((t, j) => <li key={j}>{fine(t)}</li>)}</ol>);
    else if (line.startsWith(">")) out.push(<blockquote key={key}>{fine(take(/^> ?/).join("\n"))}</blockquote>);
    else {
      const text = [lines[i++]];
      while (i < lines.length && lines[i].trim() && !special.test(lines[i])) text.push(lines[i++]);
      out.push(<p key={key} style={{ whiteSpace: "pre-wrap" }}>{fine(text.join("\n"))}</p>);
    }
  }
  return out;
}
