"use client";
import { askConfirm } from "./ask";
import { useEffect, useState } from "react";
import { ApiError, getApi, type GuestPass } from "@/lib/api";
import { GUEST_SECTIONS } from "@/lib/access";
import { fmtWhen } from "@/lib/format";
import { Button, Field, Notice, Skeleton } from "./ui";
import { toast } from "./toast";
import { Fold } from "./Fold";

const title = (s: string) => s[0].toUpperCase() + s.slice(1);

export function GuestPasses({ onChange }: { onChange: () => void }) {
  const [passes, setPasses] = useState<GuestPass[] | null>(null);
  const [label, setLabel] = useState("");
  const [sections, setSections] = useState<string[]>([]);
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState<"hours" | "days">("days");
  const [own, setOwn] = useState(false);
  const [custom, setCustom] = useState("");
  const [current, setCurrent] = useState("");
  const [shown, setShown] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => getApi().getGuestPasses().then(setPasses, () => { setPasses([]); setError("Could not load temporary passwords."); });
  useEffect(() => { void load(); }, []);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!sections.length) { setError("Choose at least one section."); return; }
    setBusy(true);
    try {
      const made = await getApi().createGuestPass({ label: label.trim(), sections, duration_minutes: Number(amount) * (unit === "days" ? 1440 : 60), current_password: current, ...(own ? { password: custom } : {}) });
      setShown(made.password ?? "");
      if (!made.password) toast("Temporary password created");
      setLabel(""); setSections([]); setCustom(""); setCurrent("");
      await load(); onChange();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not create the temporary password."); }
    finally { setBusy(false); }
  }

  async function cancel(pass: GuestPass) {
    if (!(await askConfirm(`Cancel “${pass.label}”?`, { message: "Anyone signed in with it loses access now.", ok: "Cancel pass", danger: true }))) return;
    setError("");
    try { await getApi().cancelGuestPass(pass.id); toast("Temporary password cancelled"); await load(); onChange(); }
    catch { setError("Could not cancel that password. Try again."); }
  }

  return <Fold title="Temporary passwords" hint="Limited access for a guest">
    <p className="muted">A guest can view and add in the sections you choose, and nothing else.</p>
    {shown ? <>
      <p><strong>Copy this now. It is not shown again.</strong></p>
      <pre>{shown}</pre>
      <div className="quick"><Button primary onClick={() => void navigator.clipboard.writeText(shown).then(() => toast("Password copied"))}>Copy</Button><Button onClick={() => setShown("")}>I have saved it</Button></div>
    </> : <form onSubmit={create} className="narrow">
      <Field id="guest-label" label="Label" required maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
      <fieldset className="field">
        <legend>Allowed sections</legend>
        {GUEST_SECTIONS.map((s) => <label key={s}><input type="checkbox" checked={sections.includes(s)} onChange={(e) => setSections(e.target.checked ? [...sections, s] : sections.filter((x) => x !== s))} /> {title(s)} </label>)}
      </fieldset>
      <div className="field">
        <label htmlFor="guest-amount">Lasts for (1 hour to 30 days)</label>
        <input id="guest-amount" className="input" type="number" required min={1} max={unit === "days" ? 30 : 720} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="Duration unit" value={unit} onChange={(e) => setUnit(e.target.value as "hours" | "days")}><option value="hours">Hours</option><option value="days">Days</option></select>
      </div>
      <fieldset className="field">
        <legend>Do you want to choose the password yourself?</legend>
        <label><input type="radio" name="guest-kind" checked={!own} onChange={() => setOwn(false)} /> No, generate one </label>
        <label><input type="radio" name="guest-kind" checked={own} onChange={() => setOwn(true)} /> Yes, I’ll type my own</label>
      </fieldset>
      {own && <Field id="guest-custom" label="Temporary password (12 characters or more)" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={custom} onChange={(e) => setCustom(e.target.value)} />}
      <Field id="guest-current" label="Your current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Button primary type="submit" disabled={busy}>{busy ? "Creating…" : "Create temporary password"}</Button>
    </form>}
    {error && <Notice>{error}</Notice>}
    <h3>Active</h3>
    {!passes ? <Skeleton /> : !passes.length && <p className="muted">None right now.</p>}
    {passes?.map((p) => <div className="row" key={p.id}>
      <span>{p.label}<br /><small className="muted">{p.sections.map(title).join(", ")}. Expires {fmtWhen(p.expires_at)}</small></span>
      <Button onClick={() => void cancel(p)}>Cancel</Button>
    </div>)}
  </Fold>;
}
