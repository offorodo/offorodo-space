import { get } from "@vercel/blob";
import { api, inline } from "@/lib/library";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 404 });
  let found = await api(request, `public/library/${id}`);
  if (!found.ok) found = await api(request, `library/${id}`);
  if (!found.ok) return new Response(null, { status: 404 });
  const file = (await found.json()).data;
  // No path means FILE_KEY differs between this app and the API.
  if (!file.pathname) return new Response(null, { status: 503 });
  // Koofr files are streamed by the API, which checks access again.
  if (file.pathname.startsWith("koofr/")) return new Response(null, { status: 307, headers: { location: `/api/v1/library/${id}/content${new URL(request.url).search}`, "cache-control": "private, no-cache" } });
  const range = request.headers.get("range");
  const blob = await get(file.pathname, { access: "private", headers: range ? { range } : undefined, ifNoneMatch: range ? undefined : request.headers.get("if-none-match") ?? undefined });
  // The access check above runs every time; an unchanged file is just not sent again.
  if (blob?.statusCode === 304) return new Response(null, { status: 304, headers: { etag: blob.blob.etag, "cache-control": "private, no-cache" } });
  if (!blob?.stream) return new Response(null, { status: 404 });
  const show = inline(file.mime) && !new URL(request.url).searchParams.has("download");
  const headers = new Headers({
    "content-type": show ? file.mime : "application/octet-stream",
    "content-disposition": `${show ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    "cache-control": "private, no-cache", etag: blob.blob.etag, "x-content-type-options": "nosniff",
  });
  for (const h of ["content-length", "content-range", "accept-ranges"]) { const v = blob.headers.get(h); if (v) headers.set(h, v); }
  return new Response(blob.stream, { status: headers.has("content-range") ? 206 : 200, headers });
}
