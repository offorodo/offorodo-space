/* Markdown <-> editable DOM. A block you did not touch is written back exactly as it was stored. */
const INLINE = /(`[^`\n]+`|\*\*[^\n]+?\*\*|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/;
const origin = new WeakMap<Element, { html: string; source: string }>();

function inline(into: HTMLElement, text: string) {
  text.split(INLINE).forEach((part, i) => {
    if (i % 2 === 0) return void (part && into.append(part));
    const link = part[0] === "[";
    const el = document.createElement(link ? "a" : part[0] === "`" ? "code" : part.startsWith("**") ? "strong" : "em");
    if (link) { const at = part.indexOf("]("); el.setAttribute("href", part.slice(at + 2, -1)); el.textContent = part.slice(1, at); }
    else if (el.tagName === "CODE") el.textContent = part.slice(1, -1);
    else { const n = part.startsWith("**") ? 2 : 1; inline(el, part.slice(n, -n)); }
    into.append(el);
  });
}

export function toDom(root: HTMLElement, markdown: string) {
  root.replaceChildren();
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const special = /^(```|#{1,3} |- |\d+\. |> )/;
  for (let i = 0; i < lines.length;) {
    if (!lines[i].trim()) { i++; continue; }
    const from = i, line = lines[i], h = line.match(/^(#{1,3}) (.*)$/);
    const el = document.createElement(h ? `h${h[1].length}` : line.startsWith("```") ? "pre" : line.startsWith("- ") ? "ul" : /^\d+\. /.test(line) ? "ol" : line.startsWith("> ") ? "blockquote" : "p");
    if (h) { inline(el, h[2]); i++; }
    else if (el.tagName === "PRE") {
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++);
      el.textContent = lines.slice(from + 1, i).join("\n"); i++;
    } else if (el.tagName === "UL" || el.tagName === "OL") {
      const re = el.tagName === "UL" ? /^- / : /^\d+\. /;
      while (i < lines.length && re.test(lines[i])) {
        const li = el.appendChild(document.createElement("li"));
        let item = lines[i++].replace(re, "");
        const task = el.tagName === "UL" && item.match(/^\[([ xX])\](?: |$)/);
        if (task) { li.setAttribute("data-checked", String(task[1] !== " ")); item = item.slice(task[0].length); }
        inline(li, item);
        if (!item) li.append(document.createElement("br"));
      }
    } else {
      const text = [line.replace(/^> /, "")];
      for (i++; i < lines.length && lines[i].trim() && (el.tagName === "P" ? !special.test(lines[i]) : lines[i].startsWith("> ")); i++) text.push(lines[i].replace(/^> /, ""));
      inline(el, text.join("\n"));
    }
    root.append(el);
    origin.set(el, { html: el.outerHTML, source: lines.slice(from, i).join("\n") });
  }
  if (!root.firstChild) root.appendChild(document.createElement("p")).append(document.createElement("br"));
}

const isBlock = (n: Node) => /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|PRE)$/.test(n.nodeName);

function text(node: Node): string {
  if (node.nodeType === 3) return node.textContent!.replace(/\u00a0/g, " ");
  const el = node as HTMLElement, inner = Array.from(el.childNodes).map(text).join("");
  const around = (m: string) => inner.trim() ? inner.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${m}$2${m}$3`) : inner;
  switch (el.tagName) {
    case "BR": return el.nextSibling ? "\n" : "";
    case "STRONG": case "B": return around("**");
    case "EM": case "I": return around("*");
    case "CODE": return around("`");
    case "A": return `[${inner}](${el.getAttribute("href")})`;
    default: return inner;
  }
}

function block(el: HTMLElement): string {
  const kept = origin.get(el);
  if (kept?.html === el.outerHTML) return kept.source;
  if (Array.from(el.childNodes).some(isBlock)) return toMarkdown(el);
  if (/^H\d$/.test(el.tagName)) return `${"#".repeat(Math.min(Number(el.tagName[1]), 3))} ${text(el)}`;
  if (el.tagName === "UL" || el.tagName === "OL") return Array.from(el.children).map((li, i) => `${el.tagName === "OL" ? `${i + 1}.` : "-"} ${li.hasAttribute("data-checked") ? `[${li.getAttribute("data-checked") === "true" ? "x" : " "}] ` : ""}${text(li)}`).join("\n");
  if (el.tagName === "BLOCKQUOTE") return text(el).split("\n").map((l) => `> ${l}`).join("\n");
  if (el.tagName === "PRE") return "```\n" + el.innerText.replace(/\n$/, "") + "\n```";
  return text(el);
}

export function toMarkdown(root: HTMLElement) {
  const out: string[] = [];
  let loose = "";
  for (const node of Array.from(root.childNodes)) {
    if (!isBlock(node)) { loose += text(node); continue; }
    out.push(loose, block(node as HTMLElement)); loose = "";
  }
  return [...out, loose].filter((b) => b.trim()).join("\n\n");
}
