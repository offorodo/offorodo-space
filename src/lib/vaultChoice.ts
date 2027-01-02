/** The vault last used on this device. Never read or written for guests. */
const KEY = "notes:vault";

export function readVault() {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
export function saveVault(id: string) {
  try { localStorage.setItem(KEY, id); } catch { /* storage blocked */ }
}
/** The first wanted vault that still exists, otherwise the first vault. */
export function pickVault(vaults: { id: string }[], ...wanted: (string | undefined)[]) {
  return wanted.find((id) => vaults.some((v) => v.id === id)) ?? vaults[0]?.id ?? "";
}
