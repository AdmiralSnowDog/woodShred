// Chord data. Frets are listed low E to high e, like a chord chart; x = don't play that string.
import { KEYS, TOP_FRET, SCALES, tonics, tonicName, shapeAt, scaleShapes, pc } from './theory.js';

// 'x 7 6 4 5 4' -> { notes: [{s,f}] low string to high, mute: [strings] }
function parseFrets(text) {
  const notes = [], mute = [];
  text.split(' ').forEach((c, i) => c === 'x' ? mute.push(6 - i) : notes.push({ s: 6 - i, f: +c }));
  return { notes, mute };
}

// ---- CAGED chords ----------------------------------------------------------
// The chord inside each scale shape, written in E. The name is the first word of the shape's
// label ('D shape' -> D, 'Dm shape' -> Dm). Every note must be in that shape: majors fit both
// the major shapes and the major pentatonic boxes, minors the minor pentatonic and blues
// boxes. checkChords() looks for a place in every key.
export const CAGED = {
  D:  'x x 2 4 5 4',
  C:  'x 7 6 4 5 4',
  A:  'x 7 9 9 9 7',
  G:  '12 11 9 9 9 12',
  E:  '12 14 14 13 12 12',
  Dm: 'x x 2 4 5 3',
  Cm: 'x 7 5 4 5 x',
  Am: 'x 7 9 9 8 7',
  Gm: '12 10 9 9 x x',
  Em: '12 14 14 12 12 12',
};
// The chord on tonic `key` inside shape `id`: { notes, mute, name } or null if it doesn't fit.
export function chordInShape(id, key) {
  const sh = shapeAt(id), name = sh.label.split(' ')[0];
  if (!CAGED[name]) return null;
  const { notes, mute } = parseFrets(CAGED[name]);
  for (let off = key - KEYS.E - 24; off <= TOP_FRET; off += 12) {
    const moved = notes.map(n => ({ s: n.s, f: n.f + off }));
    if (moved.every(n => sh.f[n.s]?.includes(n.f))) return { notes: moved, mute, name };
  }
  return null;
}
// The shapes a key's CAGED chords are shown in, low to high. Natural minor plays the major
// shapes for scales, but its Dm-shape chord doesn't fit inside any of them, so its chords
// sit in the minor pentatonic boxes.
export const chordShapes = (key, scale) => scaleShapes(key, scale === 'minor' ? 'minpent' : scale).cycle;

// Chart text, low E to high e: 'x-x-2-4-5-4'.
export const chart = notes => [6, 5, 4, 3, 2, 1].map(s => notes.find(n => n.s === s)?.f ?? 'x').join('-');

const spells = (notes, root, ivs) => {
  const got = new Set(notes.map(n => (pc(n.s, n.f) - root + 12) % 12));
  return got.size === ivs.length && ivs.every(i => got.has(i));
};
// Self-check, run on load. Returns a list of problems (empty = all good).
export function checkChords() {
  const problems = [];
  for (const [sn, sc] of Object.entries(SCALES)) for (const key of Object.values(tonics(sn))) {
    const ids = chordShapes(key, sn), kn = `${tonicName(key, sn)} ${sc.name}`;
    if (ids.length !== 5) problems.push(`${kn}: ${ids.length} CAGED chords`);
    for (const id of ids) {
      const c = chordInShape(id, key), tag = `${kn} ${shapeAt(id).label} (${id})`;
      if (!c) problems.push(`${tag}: the chord doesn't fit inside the shape`);
      else if (!spells(c.notes, key, [0, sc.minor ? 3 : 4, 7])) problems.push(`${tag}: ${chart(c.notes)} is not the ${sc.minor ? 'minor' : 'major'} triad`);
    }
  }
  return problems;
}
