/**
 * The last data seen on the owner's device, so pages can show it while fresh data loads.
 * Nothing is kept for guests, and signing out clears it.
 */
const OWNER = "cache:owner";
const PREFIX = "cache:data:";

export const isOwnerDevice = () => { try { return localStorage.getItem(OWNER) === "1"; } catch { return false; } };
export const rememberOwner = () => { try { localStorage.setItem(OWNER, "1"); } catch { /* storage blocked */ } };

export function clearCache() {
  try {
    for (const key of Object.keys(localStorage)) if (key === OWNER || key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch { /* storage blocked */ }
}

export function readCache<T>(key: string): T | undefined {
  if (!isOwnerDevice()) return undefined;
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? undefined : JSON.parse(text) as T;
  } catch { return undefined; }
}

export function writeCache(key: string, value: unknown) {
  if (!isOwnerDevice()) return;
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}
