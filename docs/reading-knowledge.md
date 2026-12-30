# Reading, highlights and export

- `/reading`: views, search, folders, tags, bulk actions, duplicates, highlights and export (runs in the browser).
- Reader: select text to highlight; notes are plain text. Painting needs the CSS Highlight API (current Chrome, Safari, Firefox).
- Papyra: import the exported `.md` file. No shared database or sign-in.
- API: `GET reading/library`, `GET reading/marks` (up to 5000 each); migration 0019 adds covers and highlight context.
- Not included: article body text in exports; covers for articles fetched before this release.
