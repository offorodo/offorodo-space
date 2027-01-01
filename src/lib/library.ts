export type LibraryFile = { id: string; pathname: string; name: string; mime: string; size: number; description: string; favorite: number; published: number; deleted_at: string | null; section?: "auto" | "photos" | "files"; show_from?: string | null };
export const isPicture = (mime: string) => /^image\/(png|jpeg|gif|webp|avif)$/.test(mime);
/** The homepage section a published file appears in. */
export const placeOf = (f: Pick<LibraryFile, "mime" | "section">) => f.section === "photos" && isPicture(f.mime) ? "photos" : f.section === "files" ? "files" : isPicture(f.mime) ? "photos" : "files";
export const category = (mime: string) => mime.startsWith("image/") ? "Photos" : mime.startsWith("audio/") ? "Audio" : mime.startsWith("video/") ? "Videos" : mime === "application/pdf" || mime.startsWith("text/") ? "Documents" : "Other";
/** Types safe to render on our own origin. SVG and HTML can run scripts, so they download. */
export const inline = (mime: string) => /^(image\/(png|jpeg|gif|webp|avif)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf|text\/(plain|markdown))$/.test(mime);
export const warning = (used: number, limit: number) => [100, 95, 85, 70].find((t) => (used / limit) * 100 >= t) ?? null;
/** Calls the Worker as the current visitor, so it makes every access decision. */
export const api = (request: Request, path: string, method = request.method) => {
  const headers = new Headers();
  for (const h of ["cookie", "origin", "x-csrf-token"]) { const v = request.headers.get(h); if (v) headers.set(h, v); }
  // Lets the API give this server, and nobody else, a file's storage path.
  if (process.env.FILE_KEY && /^(public\/)?library\//.test(path)) headers.set("x-file-key", process.env.FILE_KEY);
  return fetch(`${process.env.API_ORIGIN?.replace(/\/$/, "")}/api/v1/${path}`, { method, headers, cache: "no-store" });
};
