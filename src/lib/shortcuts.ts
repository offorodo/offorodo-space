/** Every keyboard shortcut in the dashboard is defined here. */

/** How long a prefix waits for its second key. Space waits a little longer, so Space then a letter is easy to hit. */
export const SEQUENCE_MS = 350;
export const SPACE_MS = 450;

export type CreateId = "note" | "bookmark" | "project" | "collection" | "reading" | "library" | "capture";
export type Action = { go: string } | { create: CreateId } | { help: true };
export type Prefix = "c" | "p" | "s" | "space";
export type Entry = { key: string; label: string; action: Action };

const go = (key: string, label: string, href: string): Entry => ({ key, label, action: { go: href } });
const make = (key: string, label: string, create: CreateId): Entry => ({ key, label, action: { create } });

/** Second key of each sequence. */
export const SEQUENCES: Record<Prefix, { title: string; entries: Entry[] }> = {
  c: { title: "Content", entries: [go("n", "Notes", "/notes"), go("p", "Projects", "/projects"), go("b", "Bookmarks", "/bookmarks"), go("c", "Collections", "/collections"), go("r", "Reading", "/reading"), go("l", "Library", "/library")] },
  p: { title: "Publish", entries: [go("a", "Admin", "/admin"), go("t", "Themes", "/themes")] },
  s: { title: "System", entries: [go("c", "Control Center", "/infrastructure"), go("s", "Settings", "/settings")] },
  space: { title: "Create", entries: [make("n", "New note", "note"), make("b", "Add bookmark", "bookmark"), make("p", "New project", "project"), make("c", "New collection", "collection"), make("r", "Save to Reading", "reading"), make("l", "Add to Library", "library")] },
};

/** One-key navigation. A key that also starts a sequence waits for the timeout first. */
export const DIRECT: Entry[] = [
  go("n", "Notes", "/notes"), go("p", "Projects", "/projects"), go("b", "Bookmarks", "/bookmarks"), go("c", "Collections", "/collections"),
  go("r", "Reading", "/reading"), go("l", "Library", "/library"), go("a", "Admin", "/admin"), go("t", "Themes", "/themes"),
  go("s", "Settings", "/settings"), go("d", "Overview", "/dashboard"),
];

/** What Space alone creates, by page. Pages not listed (and open articles) have no default. */
export const DEFAULTS: Record<string, CreateId> = {
  "/dashboard": "capture", "/notes": "note", "/bookmarks": "bookmark", "/projects": "project",
  "/collections": "collection", "/reading": "reading", "/library": "library",
};

export const CREATE_HOME: Record<CreateId, string | null> = {
  note: "/notes", bookmark: "/bookmarks", project: "/projects", collection: "/collections", reading: "/reading", library: "/library", capture: null,
};

const isPrefix = (key: string): key is Prefix => key === "c" || key === "p" || key === "s" || key === "space";
const find = (entries: Entry[], key: string) => entries.find((e) => e.key === key)?.action;

export type Step = { handled: boolean; pending: Prefix | null; action?: Action };

/** What happens when `name` is pressed. `name` is "space", "?" or a lowercase letter. */
export function press(pending: Prefix | null, name: string, path: string): Step {
  if (pending) {
    if (pending === "space" && name === "space") return { handled: true, pending: null, action: timeout("space", path) };
    const action = find(SEQUENCES[pending].entries, name);
    if (action) return { handled: true, pending: null, action };
    // A miss after Space creates nothing. A miss after a letter starts again with the new key.
    if (pending === "space") return { handled: false, pending: null };
  }
  if (name === "?") return { handled: true, pending: null, action: { help: true } };
  if (isPrefix(name)) return { handled: true, pending: name };
  const action = find(DIRECT, name);
  return { handled: !!action, pending: null, action };
}

/** What a prefix does when no second key arrives. */
export function timeout(pending: Prefix, path: string): Action | undefined {
  if (pending !== "space") return find(DIRECT, pending);
  const create = DEFAULTS[path];
  return create && { create };
}

/** The keys that reach a page, for hints beside links. */
export function hintFor(href: string): string {
  for (const prefix of ["c", "p", "s"] as const) {
    const hit = SEQUENCES[prefix].entries.find((e) => "go" in e.action && e.action.go === href);
    if (hit) return `${prefix.toUpperCase()} ${hit.key.toUpperCase()}`;
  }
  return DIRECT.find((e) => "go" in e.action && e.action.go === href)?.key.toUpperCase() ?? "";
}
