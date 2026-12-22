export const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} KB`);

export const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const SPECIAL: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in attempt",
  "password.changed": "Password changed",
  "session.revoked": "Session signed out",
  "item.restored": "Item restored",
};

export function describeActivity(action: string) {
  if (SPECIAL[action]) return SPECIAL[action];
  const [area, verb] = action.split(".");
  const noun = area === "homepage" ? "Homepage" : area.charAt(0).toUpperCase() + area.slice(1, -1);
  return `${noun} ${verb ?? ""}`.trim();
}
