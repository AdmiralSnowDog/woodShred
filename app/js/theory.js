// Music theory helpers and shape data. Strings are numbered 1 (high e) to 6 (low E).
export const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const OPEN_PC = {1:4, 2:11, 3:7, 4:2, 5:9, 6:4};
export const OPEN_MIDI = {1:64, 2:59, 3:55, 4:50, 5:45, 6:40};

export const pc = (s, f) => (OPEN_PC[s] + f) % 12;
export const midi = (s, f) => OPEN_MIDI[s] + f;
export const freq = m => 440 * 2 ** ((m - 69) / 12);

const DEG = {0:'1', 2:'2', 4:'3', 5:'4', 7:'5', 9:'6', 11:'7'};
export const degree = (p, root) => DEG[(p - root + 12) % 12] ?? '?';

// Role of a pitch class within a major triad built on `root`.
export const chordRole = (p, root) => ({0:'r', 4:'t', 7:'f'})[(p - root + 12) % 12] || 'o';
export const ROLE_LABEL = {r:'R', t:'3', f:'5', o:''};

// Keys available, as root pitch classes. The current key is the `key` setting in main.js.
// Note names are sharps only: right for E, but flat keys (F, Bb...) will need their own spelling.
export const KEYS = {E: 4};

// Pitch classes of the major scale on `root`.
export const scaleSet = root => new Set([0, 2, 4, 5, 7, 9, 11].map(i => (root + i) % 12));
// Degree of any pitch class relative to a major key: 1-7 in the key, b2 b3 #4 b6 b7 outside it.
const KEY_DEG = {0:'1', 1:'b2', 2:'2', 3:'b3', 4:'3', 5:'4', 6:'#4', 7:'5', 8:'b6', 9:'6', 10:'b7', 11:'7'};
export const keyDegree = (p, root) => KEY_DEG[(p - root + 12) % 12];

// ============================================================================
// SCALE SHAPES (E major)
// ----------------------------------------------------------------------------
// One table per shape. Edit the fret numbers to match the book.
//   frets   one row per string, written top to bottom like tab: high e first,
//           low E last. Numbers are frets, low to high.
//   a, b    the fret window drawn as the shape's band on the neck.
//   source  where the fingering came from; shown next to the shape name.
//   variant true = optional: gets its own exercise but stays out of the
//           default cycle and the "all shapes" run.
// RULE: each pitch appears once per shape. Where two strings can play the
// same note (e.g. G fret 4 and B open are both B), keep only one, or the
// sequence plays that note twice. checkShapes() warns in the console on load
// about repeats, notes outside the key, skipped scale notes, and frets outside
// the window.
// ============================================================================
const SHAPE_TABLES = {

  // D shape: the teacher's position 1. One finger per fret, frets 1-5, no open strings.
  // Roots (E) on D fret 2 and B fret 5.
  D: { label: 'D shape', source: "Teacher's book, position 1", a: 1, b: 5, frets: {
    e: [2, 4, 5],
    B: [2, 4, 5],
    G: [1, 2, 4],
    D: [1, 2, 4],
    A: [2, 4],
    E: [2, 4, 5],
  }},

  // C shape. Roots on A fret 7 and B fret 5.
  C: { label: 'C shape', source: 'Standard CAGED', a: 4, b: 8, frets: {
    e: [4, 5, 7],
    B: [5, 7],
    G: [4, 6, 8],
    D: [4, 6, 7],
    A: [4, 6, 7],
    E: [4, 5, 7],
  }},

  // A shape. Roots on A fret 7 and G fret 9.
  A: { label: 'A shape', source: 'Standard CAGED', a: 6, b: 10, frets: {
    e: [7, 9],
    B: [7, 9, 10],
    G: [6, 8, 9],
    D: [6, 7, 9],
    A: [6, 7, 9],
    E: [7, 9],
  }},

  // G shape. Roots on low E fret 12, G fret 9 and high e fret 12.
  G: { label: 'G shape', source: 'Standard CAGED', a: 9, b: 13, frets: {
    e: [9, 11, 12],
    B: [9, 10, 12],
    G: [9, 11],
    D: [9, 11, 13],
    A: [9, 11, 12],
    E: [9, 11, 12],
  }},

  // E shape at fret 12: the open E shape 12 frets up, so the "open strings"
  // become a barre at fret 12. Roots on low E 12, D 14 and high e 12.
  E12: { label: 'E shape (12)', source: 'Standard CAGED', a: 12, b: 16, frets: {
    e: [12, 14, 16],
    B: [12, 14, 16],
    G: [13, 14],
    D: [13, 14, 16],
    A: [12, 14, 16],
    E: [12, 14, 16],
  }},

  // E shape with open strings. Optional; not in the default cycle.
  // Roots on low E open, D fret 2 and high e open.
  Eopen: { label: 'E shape (open)', source: 'Standard CAGED', variant: true, a: 0, b: 4, frets: {
    e: [0, 2, 4],
    B: [0, 2, 4],
    G: [1, 2],
    D: [1, 2, 4],
    A: [0, 2, 4],
    E: [0, 2, 4],
  }},
};

// Tab-order string names -> string numbers (1 = high e .. 6 = low E).
const STRING_NO = { e: 1, B: 2, G: 3, D: 4, A: 5, E: 6 };

// Each shape also gets `f: {stringNo: [frets]}`, the form the rest of the code reads.
export const SHAPES = Object.fromEntries(Object.entries(SHAPE_TABLES).map(([k, t]) => [k, {
  ...t, f: Object.fromEntries(Object.entries(t.frets).map(([n, fr]) => [STRING_NO[n], fr]))
}]));

// Default cycle, low on the neck to high. Variants are left out.
export const SHAPE_ORDER = ['D', 'C', 'A', 'G', 'E12'];
export const SHAPE_VARIANTS = Object.keys(SHAPES).filter(k => SHAPES[k].variant);

// Notes of a shape, low pitch to high.
export function shapeNotes(key) {
  const out = [];
  for (const s in SHAPES[key].f) for (const f of SHAPES[key].f[s]) out.push({s:+s, f});
  return out.sort((x, y) => midi(x.s, x.f) - midi(y.s, y.f));
}

// Self-check for the shape tables. Returns a list of problems (empty = all good).
export function checkShapes(root = KEYS.E) {
  const steps = [0, 2, 4, 5, 7, 9, 11], scale = new Set(steps.map(i => (root + i) % 12));
  const problems = [];
  for (const [k, sh] of Object.entries(SHAPES)) {
    const where = n => `${Object.keys(STRING_NO)[n.s - 1]} fret ${n.f}`;
    for (const name in sh.frets) if (!STRING_NO[name]) problems.push(`${sh.label}: unknown string "${name}" (use e B G D A E)`);
    const notes = shapeNotes(k), seen = new Map();
    for (const n of notes) {
      const m = midi(n.s, n.f), name = NAMES[m % 12];
      if (seen.has(m)) problems.push(`${sh.label}: ${name} is played twice (${where(seen.get(m))} and ${where(n)})`);
      else seen.set(m, n);
      if (!scale.has(m % 12)) problems.push(`${sh.label}: ${name} at ${where(n)} is not in the key`);
      if (n.f < sh.a || n.f > sh.b) problems.push(`${sh.label}: ${where(n)} is outside the window ${sh.a}-${sh.b}`);
    }
    const ms = [...seen.keys()];
    for (let m = Math.min(...ms) + 1; m < Math.max(...ms); m++)
      if (scale.has(m % 12) && !seen.has(m)) problems.push(`${sh.label}: skips ${NAMES[m % 12]} (MIDI ${m})`);
  }
  return problems;
}
