/** The vault last used on this device. Never read or written for guests. */
const KEY = "notes:vault";

export function readVault(key = KEY) {
  try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
}
export function saveVault(id: string, key = KEY) {
  try { localStorage.setItem(key, id); } catch { /* storage blocked */ }
}
/** The first wanted vault that still exists, otherwise the first vault. */
export function pickVault(vaults: { id: string }[], ...wanted: (string | undefined)[]) {
  return wanted.find((id) => vaults.some((v) => v.id === id)) ?? vaults[0]?.id ?? "";
}
