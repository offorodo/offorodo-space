/** Which pages a temporary password can open. The API enforces the same rule; this only shapes the screen. */
export const GUEST_SECTIONS = ["notes", "bookmarks", "projects", "collections", "reading", "library"] as const;

/** `sections` is null for the owner, who can open everything. */
export function canOpen(path: string, sections: string[] | null): boolean {
  if (!sections) return true;
  // Reading activity counts as activity, which guests never see.
  if (path.startsWith("/reading/stats")) return false;
  const first = path.split("/")[1] ?? "";
  const section = first === "read" ? "reading" : first;
  return (GUEST_SECTIONS as readonly string[]).includes(section) && sections.includes(section);
}
