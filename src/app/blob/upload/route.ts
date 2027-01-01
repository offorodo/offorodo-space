import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { issueSignedToken, list, del } from "@vercel/blob";
import { api } from "@/lib/library";

const session = async (r: Request) => { const res = await api(r, "auth/session", "GET"); return res.ok ? (await res.json()).data : null; };

/** Exactly what the Library page asks for. A stored file has a random suffix, so this can never name one. */
const NEW_FILE = /^library\/[0-9a-f-]{36}\/file(\.[a-z0-9]{1,8})?$/;

export async function POST(request: Request) {
  try {
    return Response.json(await handleUploadPresigned({
      request, body: (await request.json()) as HandleUploadPresignedBody,
      // Signs one upload path, using the Vercel project's own credentials.
      getSignedToken: async (pathname, csrf) => {
        const user = await session(request);
        if (!user || csrf !== user.csrf_token || !pathname.startsWith("library/")) throw new Error("Not allowed");
        // Deny by default: the owner, or a guest with the Library uploading a new file.
        const guest = user.user?.role === "guest";
        if (user.user?.role !== "owner" && !(guest && user.guest?.sections?.includes("library") && NEW_FILE.test(pathname))) throw new Error("Not allowed");
        // A guest's permission to upload is short, so it does not long outlive a cancelled password.
        const limit = guest ? { validUntil: Math.min(Date.now() + 15 * 60_000, Date.parse(user.session.expires_at)) } : {};
        return { token: await issueSignedToken({ pathname, operations: ["put"], ...limit }), urlOptions: { addRandomSuffix: true } };
      },
    }));
  } catch { return Response.json({ error: "Upload not allowed" }, { status: 400 }); }
}

/** Real usage of the whole store. */
export async function GET(request: Request) {
  if ((await session(request))?.user?.role !== "owner") return new Response(null, { status: 401 });
  try {
    let used = 0, cursor: string | undefined;
    do { const page = await list({ cursor, limit: 1000 }); used += page.blobs.reduce((n, b) => n + b.size, 0); cursor = page.cursor; } while (cursor);
    return Response.json({ used, limit: Number(process.env.BLOB_STORAGE_LIMIT_BYTES) || null });
  } catch { return new Response(null, { status: 503 }); }
}

/** Permanent delete of a trashed file; the Worker checks the session and CSRF token. */
export async function DELETE(request: Request) {
  // Only the owner deletes stored files. Checked before anything is looked up.
  const user = await session(request);
  if (!user) return new Response(null, { status: 401 });
  if (user.user?.role !== "owner" || request.headers.get("x-csrf-token") !== user.csrf_token) return new Response(null, { status: 403 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 400 });
  const found = await api(request, `library/${id}`, "GET");
  if (!found.ok) return new Response(null, { status: found.status });
  const file = (await found.json()).data;
  if (!file.deleted_at) return new Response(null, { status: 409 });
  // The API removes Koofr files itself.
  if (!file.pathname.startsWith("koofr/")) await del(file.pathname);
  return new Response(null, { status: (await api(request, `library/${id}`)).status });
}
