// Exercises are data: a list of events. Each event = { notes:[{s,f}], units, root, shape?, label?, chord?, shift? }.
// `units` counts in the chosen note value (1 unit = one 8th note by default).
// To add homework, add an entry to EXERCISES below or write a new generator.
import { SHAPES, SHAPE_ORDER, SHAPE_VARIANTS, shapeNotes, midi, KEYS } from './theory.js';

const E = KEYS.E;
const ev = (notes, units, extra = {}) => ({ notes, units, root: E, ...extra });

// ---- Scale patterns --------------------------------------------------------
function upDown(list) {
  return [...list, ...list.slice(0, -1).reverse()];
}
function rootToRoot(list) {
  const isRoot = n => (midi(n.s, n.f) - 40) % 12 === 0; // E = MIDI 40, 52, 64...
  const first = list.findIndex(isRoot);
  let last = -1; list.forEach((n, i) => { if (isRoot(n)) last = i; });
  const seg = list.slice(first, last + 1);
  return upDown(seg);
}
function thirds(list) {
  const up = [], down = [];
  for (let i = 0; i + 2 < list.length; i++) up.push(list[i], list[i + 2]);
  for (let i = list.length - 1; i - 2 >= 0; i--) down.push(list[i], list[i - 2]);
  return [...up, ...down];
}
export const PATTERNS = {
  updown: { label: 'Up and down (whole shape)', fn: upDown },
  root:   { label: 'Root to root',              fn: rootToRoot },
  thirds: { label: 'In 3rds',                   fn: thirds }
};

function scaleEvents(shapeKey, pattern) {
  return PATTERNS[pattern].fn(shapeNotes(shapeKey)).map(n => ev([n], 1, { shape: shapeKey }));
}

// ---- Across the neck ------------------------------------------------------
// A route climbs the scale from `from` to `to` (MIDI), moving through `shapes`
// in order. shifts[i] is the string/fret where you move from shapes[i] to
// shapes[i+1]; it must be a note both shapes contain. Every note is looked up in
// the shape tables, so editing a shape updates the route. Down = the same route
// reversed. Shift notes carry `shift: true` and a "Shift → ..." label.
export const ROUTES = {
  e3: { from: 40, to: 76,   // low open E up to E at high e fret 12: 3 octaves
        shapes: ['Eopen', 'D', 'C', 'A', 'G', 'E12'],
        shifts: [{ s: 6, f: 2 }, { s: 6, f: 5 }, { s: 5, f: 7 }, { s: 4, f: 9 }, { s: 2, f: 12 }] }
};
const inKey = m => [0, 2, 4, 5, 7, 9, 11].includes((m - E + 120) % 12);
const noteIn = (shape, m) => shapeNotes(shape).find(n => midi(n.s, n.f) === m);

// Walk the route upward: [{n, lo, hi}] where lo/hi are shape indexes (differ on a shift note).
function walkRoute(r, problems = []) {
  const out = [];
  let seg = 0;
  for (let m = r.from; m <= r.to; m++) {
    if (!inKey(m)) continue;
    const n = noteIn(r.shapes[seg], m);
    if (!n) { problems.push(`${SHAPES[r.shapes[seg]].label} has no ${m} (MIDI) for the route`); continue; }
    const sh = r.shifts[seg];
    if (sh && n.s === sh.s && n.f === sh.f) {
      const next = noteIn(r.shapes[seg + 1], m);
      if (!next || next.s !== n.s || next.f !== n.f)
        problems.push(`shift note string ${sh.s} fret ${sh.f} is not in ${SHAPES[r.shapes[seg + 1]].label}`);
      out.push({ n, lo: seg, hi: seg + 1 }); seg++;
    } else out.push({ n, lo: seg, hi: seg });
  }
  if (seg !== r.shifts.length) problems.push(`route never reached shift ${seg + 1} (string ${r.shifts[seg].s} fret ${r.shifts[seg].f})`);
  return out;
}
export function checkRoutes() {
  const problems = [];
  for (const [k, r] of Object.entries(ROUTES)) { const p = []; walkRoute(r, p); problems.push(...p.map(x => `${k}: ${x}`)); }
  return problems;
}
function routeEvents(key) {
  const r = ROUTES[key], up = walkRoute(r);
  const mk = (x, toward) => x.lo === x.hi
    ? ev([x.n], 1, { shape: r.shapes[x.lo] })
    : ev([x.n], 1, { shape: r.shapes[toward], shift: true, label: `Shift → ${SHAPES[r.shapes[toward]].label}` });
  return [
    ...up.map(x => mk(x, x.hi)),                          // going up: shift into the higher shape
    ...up.slice(0, -1).reverse().map(x => mk(x, x.lo))    // coming down: shift into the lower shape
  ];
}

// ---- Triads ----------------------------------------------------------------
// Frets listed low string to high string, on the given strings.
const CYCLES = {
  top: { strings: [3,2,1], label: 'G-B-e', steps: [['1st inv',[1,0,0]],['2nd inv',[4,5,4]],['Root',[9,9,7]],['1st inv',[13,12,12]]] },
  mid: { strings: [4,3,2], label: 'D-G-B', steps: [['Root',[2,1,0]],['1st inv',[6,4,5]],['2nd inv',[9,9,9]],['Root',[14,13,12]]] }
};
function triadBlock(strings, frets, root, label) {
  const notes = strings.map((s, i) => ({ s, f: frets[i] }));
  return [
    ...notes.map(n => ev([n], 1, { root, label })),  // arpeggio, low to high
    ev(notes, 3, { root, label, chord: true })        // then the whole chord, held
  ];
}
function cycleEvents(key) {
  const c = CYCLES[key];
  const path = [...c.steps, ...c.steps.slice(0, -1).reverse()];
  return path.flatMap(([lab, fr]) => triadBlock(c.strings, fr, E, `E ${lab} · ${fr.join('-')}`));
}

const PROGS = {
  low:  [['E (I)',4,[4,5,4]],['A (IV)',9,[6,5,5]],['B (V)',11,[4,4,2]],['E (I)',4,[4,5,4]]],
  high: [['E (I)',4,[9,9,7]],['A (IV)',9,[9,10,9]],['B (V)',11,[8,7,7]],['E (I)',4,[9,9,7]]]
};
function progEvents(key) {
  return PROGS[key].flatMap(([lab, root, fr]) => triadBlock([3,2,1], fr, root, `${lab} · ${fr.join('-')}`));
}

// ---- Catalog ---------------------------------------------------------------
export const EXERCISES = [
  ...SHAPE_ORDER.map(k => ({
    id: 'scale-' + k, group: 'E major scale', title: SHAPES[k].label, usesPattern: true,
    build: p => scaleEvents(k, p)
  })),
  { id: 'scale-all', group: 'E major scale', title: 'All five shapes, in order', usesPattern: true,
    build: p => SHAPE_ORDER.flatMap(k => scaleEvents(k, p)) },
  { id: 'neck-e3', group: 'E major scale', title: 'Across the neck: 3 octaves, all shapes',
    build: () => routeEvents('e3') },
  // Optional variants (e.g. the open-string E shape): own exercise, not in the cycle above.
  ...SHAPE_VARIANTS.map(k => ({
    id: 'scale-' + k, group: 'E major scale', title: SHAPES[k].label, usesPattern: true,
    build: p => scaleEvents(k, p)
  })),
  { id: 'tri-top', group: 'Triads', title: 'E triad cycle on G-B-e', build: () => cycleEvents('top') },
  { id: 'tri-mid', group: 'Triads', title: 'E triad cycle on D-G-B', build: () => cycleEvents('mid') },
  { id: 'prog-low',  group: 'I-IV-V', title: 'E-A-B-E, low zone (fret 4)',  build: () => progEvents('low') },
  { id: 'prog-high', group: 'I-IV-V', title: 'E-A-B-E, high zone (fret 9)', build: () => progEvents('high') }
];
