"use client";
import { upload } from "@vercel/blob/client";
import { useCallback, useEffect, useState } from "react";
import { category, warning, type LibraryFile } from "@/lib/library";

const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const csrf = async () => (await (await fetch("/api/v1/auth/session", { cache: "no-store" })).json()).data.csrf_token as string;

export function LibraryPanel() {
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [usage, setUsage] = useState<{ used: number; limit: number | null } | null>(null);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [trash, setTrash] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/library", { cache: "no-store" });
    if (!res.ok) return setStatus("Could not load the Library. Sign in and try again.");
    setFiles((await res.json()).data);
    const u = await fetch("/blob/upload", { cache: "no-store" });
    setUsage(u.ok ? await u.json() : null);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async (url: string, method: string, body?: object) => {
    const res = await fetch(url, { method, headers: { "X-CSRF-Token": await csrf() }, body: body && JSON.stringify(body) });
    setStatus(res.ok ? "" : "That change failed.");
    await load();
  };
  const add = async (list: FileList) => {
    for (const f of Array.from(list)) {
      try {
        const token = await csrf();
        const mime = f.type || (f.name.endsWith(".md") ? "text/markdown" : "application/octet-stream");
        const blob = await upload(`library/${crypto.randomUUID()}/${f.name.replace(/[?#]|\.\./g, "_")}`, f, {
          access: "private", handleUploadUrl: "/blob/upload", clientPayload: token, contentType: mime, multipart: f.size > 5e6,
          onUploadProgress: (p) => setStatus(`${f.name}: ${Math.round(p.percentage)}%`),
        });
        await send("/api/v1/library", "POST", { pathname: blob.pathname, name: f.name, mime, size: f.size });
      } catch { setStatus(`${f.name} failed to upload.`); }
    }
  };

  const shown = files.filter((f) => !!f.deleted_at === trash && `${f.name} ${f.description}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.favorite - a.favorite);
  const level = usage?.limit ? warning(usage.used, usage.limit) : null;

  return <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
    <h1>Library</h1>
    <h2>Storage &amp; Usage</h2>
    <p>{!usage ? "Storage usage is unavailable right now." : usage.limit
      ? `${mb(usage.used)} of ${mb(usage.limit)} used (${Math.round((usage.used / usage.limit) * 100)}%), ${mb(Math.max(0, usage.limit - usage.used))} left.`
      : `${mb(usage.used)} used. Allowance not configured.`} Data transfer is shown in the Vercel dashboard.</p>
    {level && <p role="alert">Storage is at {level}% or more.</p>}
    <p><label>Upload files (or drop them here) <input type="file" multiple onChange={(e) => e.target.files && void add(e.target.files)} /></label></p>
    <p role="status">{status}</p>
    <input type="search" aria-label="Search files" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />{" "}
    <button onClick={() => setTrash(!trash)}>{trash ? "Back to files" : "Trash"}</button>
    {["Images", "Audio", "Videos", "Documents", "Other"].map((c) => {
      const group = shown.filter((f) => category(f.mime) === c);
      return group.length ? <section key={c}><h2>{c}</h2><ul>{group.map((f) => {
        const url = `/blob/files/${f.id}`, path = `/api/v1/library/${f.id}`;
        return <li key={f.id}>
          <strong>{f.name}</strong> · {mb(f.size)} {f.description && <em>{f.description}</em>}
          {!f.deleted_at && <Preview url={url} mime={f.mime} name={f.name} />}
          <div>
            {f.deleted_at ? <>
              <button onClick={() => void send(path, "PATCH", { restore: true })}>Restore</button>
              <button onClick={() => confirm("Delete forever?") && void send(`/blob/upload?id=${f.id}`, "DELETE")}>Delete forever</button>
            </> : <>
              <label><input type="checkbox" checked={!!f.published} onChange={(e) => void send(path, "PATCH", { published: e.target.checked })} /> Show on homepage</label>{" "}
              <button onClick={() => void send(path, "PATCH", { favorite: !f.favorite })}>{f.favorite ? "★" : "☆"} Favorite</button>
              <button onClick={() => { const name = prompt("Name", f.name); if (name) void send(path, "PATCH", { name }); }}>Rename</button>
              <button onClick={() => { const d = prompt("Description", f.description); if (d !== null) void send(path, "PATCH", { description: d }); }}>Describe</button>
              <a href={`${url}?download`}>Download</a>{" "}
              <button onClick={() => void send(path, "DELETE")}>Trash</button>
            </>}
          </div>
        </li>;
      })}</ul></section> : null;
    })}
  </div>;
}

export function Preview({ url, mime, name }: { url: string; mime: string; name: string }) {
  const style = { display: "block", maxWidth: "100%", maxHeight: 320 };
  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(mime)) return <a href={url} target="_blank"><img src={url} alt={name} loading="lazy" style={style} /></a>;
  if (mime.startsWith("audio/")) return <audio controls preload="none" src={url} style={{ display: "block" }} />;
  if (mime.startsWith("video/")) return <video controls preload="metadata" src={url} style={style} />;
  if (mime === "application/pdf" || /^text\/(plain|markdown)$/.test(mime)) return <a href={url} target="_blank" style={{ display: "block" }}>Preview</a>;
  return null;
}
