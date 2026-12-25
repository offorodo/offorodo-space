const n = (k: number) => Array.from({ length: k }, (_, i) => i);
const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round" as const };

/** Engraved plates drawn in code: 0 mountains and forest, 1 fern, 2 wild flower. */
export function Plate({ kind }: { kind: number }) {
  return (
    <svg className="plate" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {kind === 0 && <>
        <circle cx="292" cy="70" r="34" fill="var(--sun)" />
        <path d="M0 190L92 82l48 52 62-86 92 124 40-38 66 60v66H0z" fill="var(--hill)" />
        {n(8).map(i => <path key={i} {...line} opacity=".45" d={`M${202 - i * 7} ${62 + i * 13}l${10 + i * 6} ${16 + i * 4}`} />)}
        <path d="M0 208q100-42 200-6t200-14v72H0z" fill="var(--wood)" />
        {n(27).map(i => { const x = i * 15 + 6, h = 22 + (i * 17) % 34, y = 222 + (i * 7) % 24;
          return <path key={i} fill="var(--wood)" stroke="var(--paper)" strokeWidth=".6" d={`M${x} ${y - h}l9 ${h}h-18z`} />; })}
      </>}
      {kind === 1 && [[200, 1, 0], [110, .7, -24], [295, .75, 22]].map(([x, s, r]) => (
        <g key={x} transform={`translate(${x} 262) rotate(${r}) scale(${s})`}>
          <path {...line} d="M0 0Q10-120 0-236" />
          {n(12).map(i => { const y = -24 - i * 17, w = 66 - i * 4.6;
            return [-1, 1].map(d => <path key={`${i}${d}`} {...line} fill="var(--hill)" d={`M4 ${y}q${d * w * .5}-22 ${d * w}-16q${-d * w * .4} 24 ${-d * w} 16`} />); })}
        </g>
      ))}
      {kind === 2 && <>
        <path {...line} d="M200 262C190 200 212 160 200 108M197 214q-60-4-78-52 58 2 78 52M202 186q56-8 70-56-56 8-70 56" />
        {n(10).map(i => <path key={i} {...line} fill="var(--sun)" transform={`rotate(${i * 36} 200 92)`} d="M200 92q-20-34 0-66 20 32 0 66" />)}
        <circle cx="200" cy="92" r="15" fill="var(--wood)" />
        {[[82, 120], [322, 92]].map(([x, y]) => <g key={x}><path {...line} d={`M${x} 262Q${x + 14} 200 ${x} ${y}`} />
          {n(6).map(i => <circle key={i} {...line} fill="var(--hill)" cx={x + Math.cos(i) * 15} cy={y + Math.sin(i) * 15} r="8" />)}</g>)}
      </>}
    </svg>
  );
}
