export type Entry = { name: string; dir: boolean; size: number; modified: string | null; mime: string };
/** Above this the Worker refuses one request, so the file goes in parts. */
const SINGLE = 90e6, PART = 50 * 1024 * 1024, MAX_PARTS = 20;

export const csrf = async () => (await (await fetch("/api/v1/auth/session", { cache: "no-store" })).json()).data.csrf_token as string;
export const driveUrl = (path: string, download = false) => `/api/v1/drive/file?${new URLSearchParams({ path })}${download ? "&download" : ""}`;
/** Items in Trash carry the time they were thrown away, so two with one name can both sit there. */
export const trashName = (name: string, now = Date.now()) => `${now}~${name}`;
export const shownName = (name: string) => name.replace(/^\d{10,}~/, "");
export const validName = (name: string) => !!name && name !== "." && name !== ".." && name.length <= 200 && !/[\\/]/.test(name);
export const parts = (size: number) => size <= SINGLE ? 0 : Math.ceil(size / PART);

function send(url: string, token: string, body: Blob, onProgress: (sent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.setRequestHeader("X-CSRF-Token", token);
    x.setRequestHeader("Content-Type", "application/octet-stream");
    x.upload.onprogress = (e) => onProgress(e.loaded);
    x.onload = () => x.status < 300 ? resolve() : reject(new Error(x.status === 503 ? "Koofr is not set up." : `Error ${x.status}.`));
    x.onerror = () => reject(new Error("Check your connection."));
    x.send(body);
  });
}

export async function driveOp(action: "folder" | "move" | "share" | "assemble", body: object) {
  const res = await fetch(`/api/v1/drive/${action}`, { method: "POST", headers: { "X-CSRF-Token": await csrf() }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(res.status === 409 ? "Something with that name is already there." : `Error ${res.status}.`);
}

export async function uploadToDrive(folder: string, file: File, onProgress: (percent: number) => void = () => {}) {
  const token = await csrf(), path = `${folder}/${file.name}`, count = parts(file.size);
  const report = (before: number) => (sent: number) => onProgress(Math.round(((before + sent) / (file.size || 1)) * 100));
  if (!count) return send(`/api/v1/drive/file?${new URLSearchParams({ path })}`, token, file, report(0));
  if (count > MAX_PARTS) throw new Error("It is over 1 GB. Add it with a WebDAV app instead.");
  const upload = crypto.randomUUID();
  for (let i = 0; i < count; i++) await send(`/api/v1/drive/part?upload=${upload}&index=${i}`, token, file.slice(i * PART, (i + 1) * PART), report(i * PART));
  await driveOp("assemble", { upload, parts: count, size: file.size, path });
}
