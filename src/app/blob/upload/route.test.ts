import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({ del: vi.fn(), issue: vi.fn(async (_options: Record<string, unknown>) => ({})), list: vi.fn() }));
vi.mock("@vercel/blob", () => ({ del: blob.del, issueSignedToken: blob.issue, list: blob.list }));
vi.mock("@vercel/blob/client", () => ({
  handleUploadPresigned: async ({ body, getSignedToken }: any) => getSignedToken(body.pathname, body.csrf),
}));
import { DELETE, POST } from "./route";

const NEW = "library/00000000-0000-4000-8000-000000000000/file.png";
const signedIn = (role: string, sections?: string[]) => vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json({ data: String(url).endsWith("auth/session")
  ? { user: { role }, csrf_token: "c", session: { expires_at: new Date(Date.now() + 3600_000).toISOString() }, ...(sections ? { guest: { sections } } : {}) }
  : { deleted_at: "2026-01-01", pathname: "library/x" } })));
const upload = async (pathname: string) => (await POST(new Request("https://app.test/blob/upload", { method: "POST", body: JSON.stringify({ pathname, csrf: "c" }) }))).status;
const remove = async () => (await DELETE(new Request("https://app.test/blob/upload?id=f1", { method: "DELETE", headers: { "x-csrf-token": "c" } }))).status;

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("guest uploads and deletes", () => {
  it("never deletes a stored file for a guest", async () => {
    signedIn("guest", ["library"]);
    expect(await remove()).toBe(403);
    expect(blob.del).not.toHaveBeenCalled();
  });
  it("uploads only with library access, only to a new path, and briefly", async () => {
    signedIn("guest", ["notes"]);
    expect(await upload(NEW)).toBe(400);
    signedIn("guest", ["library"]);
    expect(await upload(NEW.replace("file.png", "file-AbC123.png"))).toBe(400);
    expect(blob.issue).not.toHaveBeenCalled();
    expect(await upload(NEW)).toBe(200);
    expect(Number(blob.issue.mock.calls[0]![0].validUntil)).toBeLessThanOrEqual(Date.now() + 15 * 60_000);
  });
  it("leaves the owner as before", async () => {
    signedIn("owner");
    expect(await upload(NEW)).toBe(200);
    expect(await remove()).toBe(200);
    expect(blob.del).toHaveBeenCalledWith("library/x");
  });
});
