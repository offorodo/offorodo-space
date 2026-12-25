/* The paper-cut landscape. Original artwork, drawn in code so it stays sharp and light on every screen.
   Colours come from paper.css, so light and dark share one drawing. */

/** A lobed leaf with its veins, standing on (0,0) and about 200 tall. */
function Leaf({ x, y, s = 1, turn = 0, tone }: { x: number; y: number; s?: number; turn?: number; tone: string }) {
  return <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <g className="pc-sway">
      <path fill={`var(--${tone})`} d="M0 0C-8-20-10-30-6-40C-30-34-58-44-52-64C-48-76-30-70-20-74C-44-80-64-104-48-118C-36-128-22-112-14-112C-32-136-30-168-12-170C0-172-4-198 8-200C24-196 16-170 26-166C46-168 46-138 24-116C36-122 56-132 62-116C68-98 40-82 18-78C32-78 54-74 50-58C44-40 18-42 4-40C6-28 4-14 4 0Z" />
      <path className="pc-vein" d="M1 0C0-60 2-120 9-184M1-60L-34-64M2-66L32-60M1-102L-34-108M3-108L42-112M4-140L-10-158M5-146L24-158" />
    </g>
  </g>;
}

const BIRD = "M0 0q9-9 16 0q7-9 16 0q-9-3-16 6q-7-9-16-6Z";
const FLOCK = [[820, 130, 1.3], [868, 112, .9], [900, 150, 1.1], [944, 96, .8], [960, 134, 1], [1000, 76, .7], [1022, 118, .9], [1066, 90, .6], [884, 188, .7], [938, 176, .8], [990, 166, .6], [796, 180, .9], [1104, 68, .5]];

export function Scene() {
  return <svg className="pc-scene" viewBox="0 0 1200 560" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <pattern id="pc-dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2" fill="var(--dot)" /></pattern>
    </defs>

    <path fill="var(--mist)" d="M900 250C890 170 960 130 1020 160C1050 90 1150 90 1200 140V420H860Z" />
    <path fill="url(#pc-dots)" opacity=".35" d="M90 420C80 330 180 290 270 320C310 260 430 270 450 340C520 330 560 380 540 440H90Z" />
    <path fill="var(--sage)" d="M180 450C260 320 380 300 470 350C560 260 700 280 760 370C880 300 1030 330 1090 440V560H180Z" />

    {/* moon, ringed like the cut end of a log */}
    <circle cx="800" cy="300" r="150" fill="var(--moon)" />
    <g fill="none" stroke="var(--ring)" strokeWidth="1.5">{[126, 101, 74, 48].map((r, i) => <ellipse key={r} cx={800 + i * 5} cy={300 - i * 3} rx={r} ry={r * .97} />)}</g>

    <g fill="var(--char)">{FLOCK.map(([x, y, s]) => <path key={x} className="pc-bird" d={BIRD} transform={`translate(${x} ${y}) scale(${s})`} />)}</g>

    <path fill="var(--char)" d="M0 418C110 396 190 468 320 462C470 455 560 386 720 378C900 370 1000 470 1200 440V560H0Z" />
    <g fill="none" stroke="var(--line-on-char)">
      {[0, 22, 44, 66].map((d) => <path key={d} d={`M0 ${446 + d}C140 ${420 + d} 220 ${498 + d} 360 ${486 + d}C520 ${470 + d} 600 ${404 + d} 760 ${404 + d}C920 ${404 + d} 1040 ${496 + d} 1200 ${466 + d}`} />)}
    </g>

    {/* bare tree and one small bird */}
    <g fill="none" stroke="var(--char)" strokeLinecap="round">
      <path strokeWidth="24" d="M350 468C368 420 340 380 352 340" />
      <path strokeWidth="13" d="M352 355C318 320 290 322 252 298M350 340C356 300 388 282 398 236M354 372C392 340 428 344 462 318" />
      <path strokeWidth="6" d="M290 316C270 320 250 340 222 338M262 304C252 278 228 270 214 248M386 270C368 248 372 226 356 208M396 248C416 226 440 228 458 204M430 336C452 344 478 336 500 348M444 328C446 306 468 294 470 272" />
    </g>
    <path fill="var(--char)" d="M446 206q4-18 20-16l10-8-2 14q-6 16-22 12l-14 6Z" />
    <g fill="var(--char)">{[[150, 414, 1], [172, 420, .8], [130, 420, .7]].map(([x, y, s]) => <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-44L12-22H5L17 0H3V10H-3V0H-17L-5-22H-12Z" />)}</g>

    {/* someone listening beside a fire */}
    <g className="pc-fire">
      <path fill="var(--mustard)" d="M712 392C690 368 708 354 710 336C724 348 726 358 724 366C736 360 736 348 734 342C754 358 756 382 738 394Z" />
      <path fill="var(--moon)" d="M716 392C708 378 718 370 722 362C732 374 736 384 728 393Z" />
    </g>
    <path stroke="var(--char)" strokeWidth="9" strokeLinecap="round" d="M696 402L748 388M696 388L748 402" />
    <g fill="var(--char)">
      <circle cx="846" cy="300" r="15" />
      <path d="M789 254h7l4 136h-7z" />
      <ellipse cx="792" cy="246" rx="30" ry="13" transform="rotate(-14 792 246)" />
      <path d="M794 338l26 0 0 7-26 0zM838 316C858 312 872 328 874 348L880 376L900 380V390H854L850 372L836 390H808V381L828 376L838 354L814 338L796 342L794 334L818 325Z" />
    </g>

    <path fill="var(--mustard)" d="M640 560C700 470 860 430 960 452C1050 470 1130 420 1200 430V560Z" />
    <path fill="url(#pc-dots)" d="M640 560C700 470 860 430 960 452C1050 470 1130 420 1200 430V560Z" />
    <path fill="var(--mist)" d="M0 476C90 478 200 500 300 560H0Z" />
    <path fill="url(#pc-dots)" opacity=".4" d="M0 476C90 478 200 500 300 560H0Z" />
    <path fill="var(--card)" d="M210 532C330 496 420 540 560 524C700 508 800 470 940 500C1050 522 1130 514 1200 494V560H210Z" />
    <g fill="none" stroke="var(--mustard)" strokeWidth="1.4">{[0, 12, 24].map((d) => <path key={d} d={`M330 ${534 + d}C440 ${510 + d} 520 ${552 + d} 640 ${534 + d}C760 ${514 + d} 840 ${496 + d} 960 ${520 + d}C1060 ${540 + d} 1140 ${528 + d} 1200 ${516 + d}`} />)}</g>

    <Leaf x={120} y={520} s={.72} turn={-6} tone="mustard" />
    <Leaf x={1085} y={575} s={1.3} turn={4} tone="rose" />
    <Leaf x={930} y={585} s={.78} turn={-12} tone="mist" />
    <Leaf x={24} y={580} s={.9} turn={16} tone="rose" />
  </svg>;
}
