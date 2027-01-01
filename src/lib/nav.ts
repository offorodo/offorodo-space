export const NAV_GROUPS = [
  { label: "Home", items: [
    { href: "/dashboard", label: "Overview" },
  ] },
  { label: "Content", items: [
    { href: "/notes", label: "Notes" },
    { href: "/projects", label: "Projects" },
    { href: "/bookmarks", label: "Bookmarks" },
    { href: "/collections", label: "Collections" },
    { href: "/reading", label: "Reading" },
    { href: "/library", label: "Library" },
  ] },
  { label: "Publish", items: [
    { href: "/admin", label: "Admin" },
    { href: "/themes", label: "Themes" },
  ] },
  { label: "System", items: [
    { href: "/infrastructure", label: "Control Center" },
    { href: "/settings", label: "Settings" },
    { href: "/trash", label: "Trash" },
  ] },
] as const;

export const NAV = NAV_GROUPS.flatMap((group) => [...group.items]);

export const ICONS: Record<string, string> = {
  "/dashboard": "M3 11 12 4l9 7M5 10v10h14V10",
  "/reading": "M3 5c4-2 7-1 9 1 2-2 5-3 9-1v14c-4-2-7-1-9 1-2-2-5-3-9-1z",
  "/library": "M4 4h4v16H4zM10 4h4v16h-4zM16.5 5l3.5-.7L22.5 19 19 19.7z",
  "/notes": "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  "/projects": "M3 6h6l2 2h10v11H3z",
  "/bookmarks": "M6 3h12v18l-6-4-6 4z",
  "/collections": "M4 8h16v12H4zM7 4h10",
  "/admin": "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  "/infrastructure": "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
  "/trash": "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  "/settings": "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  "/themes": "M12 3a9 9 0 1 0 0 18c3 0 0-4 3-5s6 1 6-4a9 9 0 0 0-9-9zM8 9h.01M13 7h.01M7 14h.01",
};
