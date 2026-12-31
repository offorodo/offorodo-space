/** Note locks, kept in this browser like pins and colours: the API has no field for them.
 *  A lock hides a note on screen. It does not encrypt the note. */
const KEY = "notes:locks";
export type Locks = Record<string, { salt: string; hash: string }>;

export function readLocks(): Locks {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Locks; } catch { return {}; }
}
function write(locks: Locks) {
  localStorage.setItem(KEY, JSON.stringify(locks));
  return locks;
}
async function digest(pin: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256);
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function addLock(id: string, pin: string) {
  const salt = crypto.randomUUID();
  const hash = await digest(pin, salt);
  return write({ ...readLocks(), [id]: { salt, hash } });
}
export function removeLock(id: string) {
  const locks = readLocks();
  delete locks[id];
  return write(locks);
}
export async function matchesPin(id: string, pin: string) {
  const lock = readLocks()[id];
  return !!lock && (await digest(pin, lock.salt)) === lock.hash;
}
/** A note created offline gets a new id once the server has it; its lock moves with it. */
export function moveLock(from: string, to: string) {
  const locks = readLocks();
  if (!locks[from]) return locks;
  locks[to] = locks[from]!;
  delete locks[from];
  return write(locks);
}
