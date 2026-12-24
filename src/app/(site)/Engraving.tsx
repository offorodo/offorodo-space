/** One plate, cut in line: sun, mountains and water. Ink only, so it follows the theme. */
const n = (k: number) => Array.from({ length: k }, (_, i) => i);
const far = "M0 232L74 150l30 26 58-92 46 70 24-22 62 84 36-30 70 62v12H0z";
const near = "M0 258q58-48 112-30t86 2q52-58 104-34t98 8v56H0z";

export function Engraving() {
  return <svg className="n-plate" viewBox="0 0 400 340" aria-hidden="true">
    <defs>
      <clipPath id="n-far"><path d={far} /></clipPath>
      <clipPath id="n-near"><path d={near} /></clipPath>
      <mask id="n-sky"><rect width="400" height="340" fill="#fff" /><path d={far} fill="#000" /><circle cx="286" cy="76" r="44" fill="#000" /></mask>
    </defs>
    <g stroke="currentColor" fill="none">
      <g mask="url(#n-sky)">{n(44).map(i => <path key={i} d={`M0 ${4 + i * 5}H400`} strokeWidth={Math.max(.25, 1.25 - i * .03)} />)}</g>
      {n(7).map(i => <circle key={i} cx="286" cy="76" r={5 + i * 5.5} strokeWidth=".8" />)}
      <g clipPath="url(#n-far)" strokeWidth=".9">{n(90).map(i => <path key={i} d={`M${i * 7 - 160} 70l120 200`} />)}</g>
      <path d={far} strokeWidth="1.6" />
      <path d={near} fill="var(--paper)" strokeWidth="1.6" />
      <g clipPath="url(#n-near)" strokeWidth="1.3">{n(110).map(i => <path key={i} d={`M${i * 5} 180l-70 130`} />)}</g>
      {n(9).map(i => <path key={i} d={`M${(i * 23) % 60} ${284 + i * 6}H${400 - (i * 37) % 70}`} strokeWidth={1.4 - i * .1} strokeDasharray={`${30 + i * 9} ${4 + i * 2}`} />)}
    </g>
  </svg>;
}
