// Music theory helpers and shape data. Strings are numbered 1 (high E) to 6 (low E).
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

export const KEYS = {E: 4};

// CAGED shapes for E major. a..b is the fret window drawn as the shape's band.
// Each pitch appears once per shape so sequences never repeat a note.
export const SHAPES = {
  E:   {label:'E shape',       a:0,  b:4,  f:{6:[0,2,4],    5:[0,2,4],    4:[1,2,4],    3:[1,2],       2:[0,2,4],    1:[0,2,4]}},
  D:   {label:'D shape',       a:2,  b:7,  f:{6:[2,4,5],    5:[2,4,6],    4:[2,4,6],    3:[4,6],       2:[4,5,7],    1:[4,5,7]}},
  C:   {label:'C shape',       a:4,  b:8,  f:{6:[4,5,7],    5:[4,6,7],    4:[4,6,7],    3:[4,6,8],     2:[5,7],      1:[4,5,7]}},
  A:   {label:'A shape',       a:6,  b:10, f:{6:[7,9],      5:[6,7,9],    4:[6,7,9],    3:[6,8,9],     2:[7,9,10],   1:[7,9]}},
  G:   {label:'G shape',       a:9,  b:13, f:{6:[9,11,12],  5:[9,11,12],  4:[9,11,13],  3:[9,11],      2:[9,10,12],  1:[9,11,12]}},
  E12: {label:'E shape (12)',  a:12, b:16, f:{6:[12,14,16], 5:[12,14,16], 4:[13,14,16], 3:[13,14],     2:[12,14,16], 1:[12,14,16]}}
};
export const SHAPE_ORDER = ['E','D','C','A','G','E12'];

// Notes of a shape, low pitch to high.
export function shapeNotes(key) {
  const out = [];
  for (const s in SHAPES[key].f) for (const f of SHAPES[key].f[s]) out.push({s:+s, f});
  return out.sort((x, y) => midi(x.s, x.f) - midi(y.s, y.f));
}

// Every note of the key between two frets, for the dimmed background.
export function keyNotes(root, a = 0, b = 16) {
  const scale = new Set([0,2,4,5,7,9,11].map(i => (root + i) % 12));
  const out = [];
  for (let s = 1; s <= 6; s++) for (let f = a; f <= b; f++) if (scale.has(pc(s, f))) out.push({s, f});
  return out;
}
