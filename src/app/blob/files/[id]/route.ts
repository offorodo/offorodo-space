import { get } from "@vercel/blob";
import { api, inline } from "@/lib/library";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 404 });
  let found = await api(request, `public/library/${id}`);
  if (!found.ok) found = await api(request, `library/${id}`);
  if (!found.ok) return new Response(null, { status: 404 });
  const file = (await found.json()).data;
  const range = request.headers.get("range");
  const blob = await get(file.pathname, { access: "private", headers: range ? { range } : undefined });
  if (!blob?.stream) return new Response(null, { status: 404 });
  const show = inline(file.mime) && !new URL(request.url).searchParams.has("download");
  const headers = new Headers({
    "content-type": show ? file.mime : "application/octet-stream",
    "content-disposition": `${show ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    "cache-control": "private, no-store", "x-content-type-options": "nosniff",
  });
  for (const h of ["content-length", "content-range", "accept-ranges"]) { const v = blob.headers.get(h); if (v) headers.set(h, v); }
  return new Response(blob.stream, { status: headers.has("content-range") ? 206 : 200, headers });
}
