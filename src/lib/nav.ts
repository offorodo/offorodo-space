export const NAV_GROUPS = [
  { label: "Library", items: [
    { href: "/dashboard", label: "Overview" },
    { href: "/projects", label: "Projects" },
    { href: "/notes", label: "Notes" },
    { href: "/bookmarks", label: "Bookmarks" },
    { href: "/collections", label: "Collections" },
  ] },
  { label: "Site", items: [
    { href: "/homepage", label: "Homepage" },
  ] },
  { label: "Manage", items: [
    { href: "/admin", label: "Admin" },
    { href: "/infrastructure", label: "Infrastructure" },
    { href: "/trash", label: "Trash" },
    { href: "/settings", label: "Settings" },
  ] },
] as const;

export const NAV = NAV_GROUPS.flatMap((group) => [...group.items]);
