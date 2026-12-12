// Chord data. Frets are listed low E to high e, like a chord chart; x = don't play that string.
import { KEYS, TOP_FRET, SCALES, tonics, tonicName, shapeAt, scaleShapes, scaleSet, pc } from './theory.js';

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

// ---- Open chords ------------------------------------------------------------
// `fingers`: 1 index, 2 middle, 3 ring, 4 pinky, o = open string. The teacher's fingering wins
// over these usual ones; the stay / slide hints below follow whatever is written here.
// ivs: the chord's notes in semitones above its root.
const MAJ = [0, 4, 7], MIN = [0, 3, 7];
export const OPEN = {
  C:     { root: 0,  ivs: MAJ, frets: 'x 3 2 0 1 0', fingers: 'x 3 2 o 1 o' },
  A:     { root: 9,  ivs: MAJ, frets: 'x 0 2 2 2 0', fingers: 'x o 1 2 3 o' },
  G:     { root: 7,  ivs: MAJ, frets: '3 2 0 0 0 3', fingers: '3 2 o o o 4' },
  E:     { root: 4,  ivs: MAJ, frets: '0 2 2 1 0 0', fingers: 'o 2 3 1 o o' },
  D:     { root: 2,  ivs: MAJ, frets: 'x x 0 2 3 2', fingers: 'x x o 1 3 2' },
  Am:    { root: 9,  ivs: MIN, frets: 'x 0 2 2 1 0', fingers: 'x o 2 3 1 o' },
  Em:    { root: 4,  ivs: MIN, frets: '0 2 2 0 0 0', fingers: 'o 2 3 o o o' },
  Dm:    { root: 2,  ivs: MIN, frets: 'x x 0 2 3 1', fingers: 'x x o 2 3 1' },
  Fmaj7: { root: 5,  ivs: [0, 4, 7, 11], frets: 'x x 3 2 1 0', fingers: 'x x 3 2 1 o' },
  B7:    { root: 11, ivs: [0, 4, 7, 10], frets: 'x 2 1 2 0 2', fingers: 'x 2 1 3 o 4' },
};
// { name, root, minor, notes: [{s, f, finger}], mute }
export function openChord(name) {
  const c = OPEN[name], fingers = c.fingers.split(' '), { notes, mute } = parseFrets(c.frets);
  return { name, root: c.root, minor: c.ivs[1] === 3, notes: notes.map(n => ({ ...n, finger: fingers[6 - n.s] })), mute };
}
// Drills per tonic: two chords = a change, more = a progression. Open chords can't slide up
// the neck, so a key without enough of them has no entry.
export const OPEN_DRILLS = {
  major: {
    0: ['C Am', 'C G', 'C Fmaj7', 'Am Fmaj7', 'C G Am Fmaj7', 'C Am Dm G'],
    7: ['G C', 'G D', 'G Em', 'Em C', 'G C D', 'G D Em C'],
    2: ['D A', 'D G', 'D Em', 'D G A', 'D A Em G'],
    9: ['A D', 'A E', 'D E', 'A D E'],
    4: ['E A', 'E B7', 'A B7', 'E A B7'],
  },
  minor: {
    9: ['Am Dm', 'Am Em', 'Am C', 'Am G', 'Am Dm Em', 'Am Fmaj7 C G'],
    4: ['Em C', 'Em D', 'Em G', 'Em Am', 'Em C G D', 'Em Am D G'],
    2: ['Dm Am', 'Dm C', 'Dm C Am'],
  },
};
export const openDrills = (key, scale) => (OPEN_DRILLS[SCALES[scale].minor ? 'minor' : 'major'][key] || []).map(t => t.split(' '));

// ---- What the fingers do between two chords ----
const fretting = notes => notes.filter(n => n.finger && n.finger !== 'o');
// For a note of the next chord: 'stay' (same finger, string and fret), 'slide' (same finger
// and string, another fret) or ''.
export function fingerMove(from, n) {
  const was = n.finger !== 'o' && from.find(x => x.finger === n.finger && x.s === n.s);
  return !was ? '' : was.f === n.f ? 'stay' : 'slide';
}
const FINGER = { 1: 'index', 2: 'middle', 3: 'ring', 4: 'pinky' };
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const COUNT = ['', 'one string', 'two strings'];   // further than that isn't felt as one move
const STRING = ['', 'high e', 'B', 'G', 'D', 'A', 'low E'];
// The change in words: "middle and ring move together, one string toward high e".
export function describeChange(from, to) {
  const a = fretting(from), stay = [], groups = {}, parts = [];
  for (const n of fretting(to).sort((x, y) => x.finger - y.finger)) {
    const was = a.find(x => x.finger === n.finger), move = fingerMove(from, n);
    if (move === 'stay') stay.push(FINGER[n.finger]);
    else if (move === 'slide') parts.push(`${FINGER[n.finger]} slides on the ${STRING[n.s]} string, fret ${was.f} to ${n.f}`);
    else if (was && was.f === n.f) (groups[n.s - was.s] ||= []).push(FINGER[n.finger]);
  }
  if (stay.length) parts.unshift(`${list(stay)} stay${stay.length > 1 ? '' : 's'} down`);
  for (const [ds, f] of Object.entries(groups)) if (f.length > 1 && COUNT[Math.abs(ds)])
    parts.push(`${list(f)} move together, ${COUNT[Math.abs(ds)]} toward ${ds < 0 ? 'high e' : 'low E'}`);
  return parts.join(' · ') || 'every finger moves';
}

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
  for (const [name, d] of Object.entries(OPEN)) {
    const c = openChord(name), f = d.fingers.split(' '), used = f.filter(x => x !== 'x' && x !== 'o');
    if (!spells(c.notes, c.root, d.ivs)) problems.push(`open ${name}: ${d.frets} has the wrong notes`);
    if (f.length !== 6 || c.mute.some(s => f[6 - s] !== 'x') || c.notes.some(n => (n.f === 0) !== (n.finger === 'o') || !/^[1-4o]$/.test(n.finger)))
      problems.push(`open ${name}: fingers ${d.fingers} don't match frets ${d.frets}`);
    if (new Set(used).size !== used.length) problems.push(`open ${name}: a finger is used twice`);
  }
  for (const [sn, keys] of Object.entries(OPEN_DRILLS)) for (const key of Object.keys(keys)) for (const names of openDrills(+key, sn)) {
    const scale = scaleSet(+key, sn), bad = names.filter(n => !OPEN[n] || openChord(n).notes.some(x => !scale.has(pc(x.s, x.f))));
    if (bad.length) problems.push(`${names.join(' ')} in ${tonicName(+key, sn)} ${sn}: ${bad.join(', ')} not in the key`);
  }
  return problems;
}
