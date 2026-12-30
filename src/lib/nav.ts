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
