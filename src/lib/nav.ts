export const NAV_GROUPS = [
  { label: "Library", items: [
    { href: "/dashboard", label: "Overview" },
    { href: "/projects", label: "Projects" },
    { href: "/notes", label: "Notes" },
    { href: "/library", label: "Library" },
    { href: "/bookmarks", label: "Bookmarks" },
    { href: "/collections", label: "Collections" },
  ] },
  { label: "Manage", items: [
    { href: "/admin", label: "Admin" },
    { href: "/themes", label: "Themes" },
    { href: "/infrastructure", label: "Control Center" },
    { href: "/trash", label: "Trash" },
    { href: "/settings", label: "Settings" },
  ] },
] as const;

export const NAV = NAV_GROUPS.flatMap((group) => [...group.items]);
