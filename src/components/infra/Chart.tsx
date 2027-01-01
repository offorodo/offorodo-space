import { fmt } from "@/lib/infra/monitor";

/** Bars for totals, a line for levels. The axis always starts at zero. */
export function Chart({ rows, unit, bars, label }: { rows: { label: string; value: number }[]; unit: string; bars: boolean; label: string }) {
  if (!rows.length) return <p className="muted">No history for these dates.</p>;
  const max = Math.max(...rows.map((r) => r.value));
  const y = (v: number) => 100 - (max ? (v / max) * 96 : 0);
  const step = 600 / rows.length;
  return <figure className="mon-chart">
    <figcaption className="muted">Peak {fmt(max, unit)}</figcaption>
    <svg viewBox="0 0 600 100" preserveAspectRatio="none" role="img" aria-label={`${label}, ${rows.length} points, peak ${fmt(max, unit)}`}>
      <line x1="0" y1="100" x2="600" y2="100" />
      {!bars && rows.length > 1 && <polyline points={rows.map((r, i) => `${(i + 0.5) * step},${y(r.value)}`).join(" ")} />}
      {rows.map((r, i) => <rect key={r.label} className={bars || rows.length < 2 ? "" : "hit"} x={i * step + 1} width={Math.max(1, step - 2)}
        y={bars || rows.length < 2 ? y(r.value) : 0} height={bars || rows.length < 2 ? 100 - y(r.value) : 100}>
        <title>{`${r.label}: ${fmt(r.value, unit)}`}</title></rect>)}
    </svg>
    <div className="mon-axis muted"><span>{rows[0].label}</span>{rows.length > 1 && <span>{rows[rows.length - 1].label}</span>}</div>
  </figure>;
}
