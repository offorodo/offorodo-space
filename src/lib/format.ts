export const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} KB`);

export const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const SPECIAL: Record<string, string> = { "password.recovered": "Password reset with a recovery code", "password.recovery_codes_created": "Recovery codes created",
  "infrastructure.account_added": "Provider account connected",
  "infrastructure.account_updated": "Provider account changed",
  "infrastructure.account_removed": "Provider account removed",
  "infrastructure.request_denied": "Infrastructure request refused",
  "infrastructure.encryption_key_rotated": "Encryption key rotated",
  "infrastructure.operation_started": "Infrastructure operation started",
  "infrastructure.operation_succeeded": "Infrastructure operation succeeded",
  "infrastructure.operation_accepted": "Infrastructure operation accepted by the provider",
  "infrastructure.operation_failed": "Infrastructure operation failed",
  "infrastructure.operation_unknown": "Infrastructure operation outcome unknown",
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in attempt",
  "password.changed": "Password changed",
  "session.revoked": "Session signed out",
  "item.restored": "Item restored",
  "guest.added": "Added with a temporary password",
  "guest.signed_in": "Signed in with a temporary password",
  "guest.pass_created": "Temporary password created",
  "guest.pass_cancelled": "Temporary password cancelled",
};

export function describeActivity(action: string) {
  if (SPECIAL[action]) return SPECIAL[action];
  const [area, verb] = action.split(".");
  const noun = area === "homepage" ? "Homepage" : area.charAt(0).toUpperCase() + area.slice(1).replace(/s$/, "");
  return `${noun} ${verb ?? ""}`.trim();
}

/** Plain-text opening of a Markdown note, for its card. */
export const excerpt = (markdown: string) => markdown.slice(0, 600)
  .replace(/```[^\n]*/g, "")
  .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/[*`~]+/g, "")
  .replace(/\s+/g, " ").trim().slice(0, 240);
