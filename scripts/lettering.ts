/**
 * Draws the VELDRAH title: `npm run lettering` prints one path per letter.
 * Units are pixels of the 1920 px frame; capitals run from y = 0 to y = 285.
 */
const CAP = 285;
const STEM = 28;
const HAIR = 3.6;
const SERIF = 38;
const BRACKET = 34;

const n = (v: number): string => String(Math.round(v * 10) / 10);
const p = (...c: number[]): string => c.map(n).join(' ');

/** Upright with bracketed serifs. Each serif can be left out. */
function stem(x: number, w = STEM, tl = SERIF, tr = SERIF, bl = SERIF, br = SERIF): string {
  const b = BRACKET;
  const t = HAIR;
  const side = (s: number): number => (s > 0 ? s : 0);
  return `M${p(x - side(tl), 0)}H${n(x + w + side(tr))}V${n(t)}`
    + (tr > 0 ? `C${p(x + w + tr * 0.42, t + 2, x + w, t + b * 0.3, x + w, t + b)}` : '')
    + `L${p(x + w, CAP - t - b)}`
    + (br > 0 ? `C${p(x + w, CAP - t - b * 0.3, x + w + br * 0.42, CAP - t - 2, x + w + br, CAP - t)}` : `V${n(CAP - t)}`)
    + `V${n(CAP)}H${n(x - side(bl))}V${n(CAP - t)}`
    + (bl > 0 ? `C${p(x - bl * 0.42, CAP - t - 2, x, CAP - t - b * 0.3, x, CAP - t - b)}` : '')
    + `L${p(x, t + b)}`
    + (tl > 0 ? `C${p(x, t + b * 0.3, x - tl * 0.42, t + 2, x - tl, t)}` : '')
    + 'Z';
}

const bar = (x0: number, y: number, x1: number, h = HAIR): string =>
  `M${p(x0, y)}H${n(x1)}V${n(y + h)}H${n(x0)}Z`;

/** Hairline arm that ends in a wedge pointing up or down. */
function arm(x0: number, x1: number, y: number, drop: number, lean: number): string {
  if (drop > 0) {
    return `M${p(x0, y)}H${n(x1 - lean * 0.2)}L${p(x1, y + drop)}h-3`
      + `C${p(x1 - 9, y + drop * 0.42, x1 - 26, y + HAIR, x1 - 62, y + HAIR)}H${n(x0)}Z`;
  }
  // same turning direction as the stems, or the overlap would be cut out
  const foot = y + HAIR;
  return `M${p(x0, y)}H${n(x1 - 62)}C${p(x1 - 26, y, x1 - 9, foot + drop * 0.42, x1 - 3, foot + drop)}h3`
    + `L${p(x1 - lean * 0.2, foot)}H${n(x0)}Z`;
}

const V = (): string => {
  const w = 247;
  const foot = 126;
  return `M${p(0, 0)}H97V${n(HAIR)}C${p(78, HAIR + 1, 68, 9, 73, 24)}L${p(139, 232)}`
    + `L${p(205, 24)}C${p(210, 9, 196, HAIR + 1, 172, HAIR)}V0H${w}V${n(HAIR)}`
    + `C${p(228, HAIR + 1, 218, 8, 212, 24)}L${p(foot + 2, CAP + 1)}H${n(foot - 2)}`
    + `L${p(41, 28)}C${p(35, 11, 22, HAIR + 1, 0, HAIR)}Z`;
};

const E = (): string => {
  const x = 42;
  return stem(x, STEM, SERIF, 0, SERIF, 0)
    + arm(x + STEM - 1, 208, 0, 62, 22)
    + bar(x + STEM - 1, 142, 150)
    + `M${p(160, 103)}h3V185h-3C${p(158, 160, 148, 142 + HAIR, 118, 142 + HAIR)}V142C${p(148, 142, 158, 128, 160, 103)}Z`
    + arm(x + STEM - 1, 217, CAP - HAIR, -66, -26);
};

const L = (): string => {
  const x = 42;
  return stem(x, STEM, SERIF, SERIF, SERIF, 0) + arm(x + STEM - 1, 220, CAP - HAIR, -66, -26);
};

const D = (): string => {
  const x = 40;
  const r = 243;
  const i = x + STEM - 1;
  return stem(x, STEM, SERIF, 0, SERIF, 0)
    + `M${p(i, 0)}H100C${p(190, 0, r, 54, r, 142)}C${p(r, 230, 190, CAP, 100, CAP)}H${n(i)}V${n(CAP - HAIR)}H96`
    + `C${p(174, CAP - HAIR, 211, 236, 211, 142)}C${p(211, 48, 174, HAIR, 96, HAIR)}H${n(i)}Z`;
};

const R = (): string => {
  const x = 40;
  const i = x + STEM - 1;
  return stem(x, STEM, SERIF, 0, SERIF, SERIF)
    + `M${p(i, 0)}H112C${p(184, 0, 220, 30, 220, 84)}C${p(220, 136, 182, 167, 128, 170)}`
    + `C${p(178, 176, 217, 206, 217, 250)}C${p(217, 272, 226, CAP - HAIR - 1, 252, CAP - HAIR)}V${n(CAP)}H158V${n(CAP - HAIR)}`
    + `C${p(180, CAP - HAIR - 1, 190, 274, 190, 252)}C${p(190, 208, 156, 172, 104, 171.6)}H${n(i)}V168H104`
    + `C${p(158, 168, 190, 140, 190, 84)}C${p(190, 32, 160, HAIR, 106, HAIR)}H${n(i)}Z`;
};

const A = (): string => {
  const peak = 134;
  return `M${p(peak - 2, -1)}H${n(peak + 3)}L${p(228, 258)}C${p(234, 274, 246, CAP - HAIR - 1, 270, CAP - HAIR)}V${n(CAP)}H172V${n(CAP - HAIR)}`
    + `C${p(192, CAP - HAIR - 1, 201, 276, 196, 261)}L${p(122, 52)}L${p(41, 262)}`
    + `C${p(36, 276, 48, CAP - HAIR - 1, 74, CAP - HAIR)}V${n(CAP)}H0V${n(CAP - HAIR)}C${p(18, CAP - HAIR - 1, 28, 277, 34, 261)}Z`
    + bar(70, 176, 170);
};

const H = (): string => stem(40, STEM) + stem(196, STEM) + bar(67, 141, 197);

const LETTERS: [string, number, string][] = [
  ['V', 0, V()], ['E', 260, E()], ['L', 507, L()], ['D', 745, D()], ['R', 1011, R()], ['A', 1245, A()], ['H', 1535, H()],
];
for (const [name, x, d] of LETTERS) console.log(`${name}\t${x}\t${d}`);
