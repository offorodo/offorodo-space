"use client";
import { Fold } from "./Fold";
import { DOCK_MAX, inOrder, saveNav, useNavPrefs } from "@/lib/navPrefs";

/** Reorder the sections and choose which ones compact mode shows. */
export function NavSettings() {
  const { order, dock } = useNavPrefs();
  const move = (i: number, by: number) => {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    saveNav("order", next);
  };
  return <Fold title="Navigation" hint="Section order and compact mode">
    <p className="muted">Arrows change the order. Edit the phone tab bar from its More button. Tick up to {DOCK_MAX} for compact mode.</p>
    <ul className="nav-edit">
      {inOrder(order).map((n, i) => <li key={n.href}>
        <label><input type="checkbox" checked={dock.includes(n.href)} disabled={!dock.includes(n.href) && dock.length >= DOCK_MAX}
          onChange={(e) => saveNav("dock", e.target.checked ? [...dock, n.href] : dock.filter((href) => href !== n.href))} /> {n.label}</label>
        <button type="button" className="mini" aria-label={`Move ${n.label} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
        <button type="button" className="mini" aria-label={`Move ${n.label} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}>↓</button>
      </li>)}
    </ul>
    <div className="quick"><button type="button" className="button" onClick={() => { saveNav("order", null); saveNav("dock", null); saveNav("tabs", null); }}>Reset</button></div>
  </Fold>;
}
