const PATHS = {
  bookmark: "M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z",
  note: "M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h4",
  folder: "M4 7a2 2 0 0 1 2-2h4l2 3h6a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z",
  book: "M12 7c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V6c-3-1-6-1-8 1zM12 7v13",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  theme: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 8h7M12 12h9M12 16h7",
  compact: "M5 15h14a3 3 0 0 1 0 6H5a3 3 0 0 1 0-6zM12 4v7M9 8l3 3 3-3",
  signOut: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  power: "M12 3v9M7 6.3a8 8 0 1 0 10 0",
  play: "M8 5v14l11-7z",
  dashboard: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  external: "M14 4h6v6M20 4l-9 9M18 13v6H5V6h6",
  refresh: "M20 11a8 8 0 1 0-2.3 6M20 4v7h-7",
  filter: "M4 6h16M7 12h10M10 18h4",
  alert: "M12 4 3 20h18zM12 10v4M12 17h.01",
  plus: "M12 5v14M5 12h14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  preview: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  check: "M5 13l4 4L19 7",
  edit: "M5 19l1-4L16 5a2.1 2.1 0 0 1 3 3L9 18zM14 7l3 3",
  download: "M12 4v11M7 11l5 5 5-5M5 20h14",
  copy: "M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h8a1 1 0 0 1 1 1",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  left: "M19 12H5M11 6l-6 6 6 6",
  right: "M5 12h14M13 6l6 6-6 6",
  home: "M3 11l9-7 9 7M5 10v10h14V10M12 13v5M9.5 15.5h5",
  homeOff: "M3 11l9-7 9 7M5 10v10h14V10M9.5 15.5h5",
  pin: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6",
  folderOut: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 13h6",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  heart: "M12 20s-8-4.6-8-11a4.5 4.5 0 0 1 8-2.8A4.500 4.500 0 0 1 20 9c0 6.400-8 11-8 11z",
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",
  italic: "M11 5h6M7 19h6M14 5l-4 14",
  bullets: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  numbers: "M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M4 15h2.5L4 19h2.5",
  checklist: "M4 4h16v16H4zM8 12l3 3 5-6",
  key: "M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12l8-8M16 7l3 3M14 9l2 2",
  quote: "M5 5v14M10 8h10M10 12h10M10 16h7",
  expand: "M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6",
  shrink: "M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6",
  archive: "M4 5h16v4H4zM5 9v10h14V9M10 13h4",
  highlight: "M9 11l-3 3v3h3l3-3M9 11l7-7 4 4-7 7M9 11l4 4M4 21h16",
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

/** Icon-only button; the label is read by screen readers and shown as a tooltip. */
export const IconButton = ({ icon, label, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) =>
  <button type="button" {...p} title={label} aria-label={label}><Icon name={icon} /></button>;

/** One button that switches between the grid and list layouts; it shows the layout it switches to. */
export const LayoutToggle = ({ view, onChange }: { view: string; onChange: (v: "tiles" | "rows") => void }) =>
  <IconButton className="tool-icon" icon={view === "tiles" ? "bullets" : "dashboard"} label={view === "tiles" ? "Show as list" : "Show as grid"} onClick={() => onChange(view === "tiles" ? "rows" : "tiles")} />;

/** The less common actions, listed by name behind a single button. */
export const More = ({ children }: { children: React.ReactNode }) => <details className="more"
  onClick={(e) => { if ((e.target as HTMLElement).closest(".menu button")) e.currentTarget.open = false; }}
  onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.open = false; }}
  onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
  <summary title="More actions" aria-label="More actions"><Icon name="more" /></summary>
  <div className="menu" onMouseDown={(e) => e.preventDefault()}>{children}</div>
</details>;
