const n = (k: number) => Array.from({ length: k }, (_, i) => i);

export function Art() {
  return (
    <svg className="art" viewBox="0 0 600 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="430" cy="110" r="58" fill="#e8a47c" />
      {n(5).map((i) => <path key={i} d={`M340 ${86 + i * 14}q45 -7 90 0t90 0`} fill="none" stroke="var(--paper)" strokeWidth={2 + i / 2} />)}
      <path d="M0 220Q150 110 310 215T600 175V360H0Z" fill="#5f8f7a" />
      {n(9).map((i) => <path key={i} d={`M0 ${232 + i * 9}Q150 ${126 + i * 14} 310 ${226 + i * 9}T600 ${188 + i * 11}`} fill="none" stroke="#14130f" strokeWidth="2.5" />)}
      <path d="M0 290Q190 215 380 295T600 270V360H0Z" fill="#14130f" />
      <path d="M150 262C158 225 150 195 142 170M149 215l30-30M147 200l-28-22" fill="none" stroke="#14130f" strokeWidth="9" strokeLinecap="round" />
      {[[142, 140, 44], [105, 170, 30], [184, 172, 32], [170, 128, 28], [112, 128, 26]].map(([x, y, r]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r={r} fill="#14130f" />
          {n(3).map((i) => <path key={i} d={`M${x - r * 0.6} ${y + i * 9 - 8}q${r * 0.6} -14 ${r * 1.2} 0`} fill="none" stroke="#5f8f7a" strokeWidth="2" />)}
        </g>
      ))}
      {n(34).map((i) => {
        const x = i * 18 + 4, h = 26 + ((i * 37) % 44);
        return <path key={i} d={`M${x} 360q${(i % 3) * 7 - 7} -${h / 2} ${(i % 5) * 4 - 8} -${h}`} fill="none" stroke={i % 4 ? "#5f8f7a" : "#e8a47c"} strokeWidth="3" strokeLinecap="round" />;
      })}
    </svg>
  );
}
