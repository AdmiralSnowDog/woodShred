// Music theory helpers and shape data. Strings are numbered 1 (high e) to 6 (low E).
export const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const OPEN_PC = {1:4, 2:11, 3:7, 4:2, 5:9, 6:4};
export const OPEN_MIDI = {1:64, 2:59, 3:55, 4:50, 5:45, 6:40};

export const pc = (s, f) => (OPEN_PC[s] + f) % 12;
export const midi = (s, f) => OPEN_MIDI[s] + f;
export const freq = m => 440 * 2 ** ((m - 69) / 12);

const DEG = {0:'1', 2:'2', 4:'3', 5:'4', 7:'5', 9:'6', 11:'7'};
export const degree = (p, root) => DEG[(p - root + 12) % 12] ?? '?';

// Role of a pitch class within the triad built on `root` (major, or minor: the b3 is the 3rd).
export const chordRole = (p, root, minor = false) => ({0:'r', [minor ? 3 : 4]:'t', 7:'f'})[(p - root + 12) % 12] || 'o';
export const ROLE_LABEL = {r:'R', t:'3', f:'5', o:''};
export const roleLabel = (r, minor = false) => r === 't' && minor ? 'b3' : ROLE_LABEL[r];

// The 12 major keys, as root pitch classes, in picker order. The current key is the
// `key` setting in main.js. F# rather than Gb and Db rather than C#: the usual guitar spellings.
export const KEYS = {C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11};
export const KEY_NAME = Object.fromEntries(Object.entries(KEYS).map(([n, p]) => [p, n]));
export const TOP_FRET = 22;

// Scales. ivs = semitones above the tonic. rel = semitones from the tonic to the major key
// whose shapes the scale plays (natural minor uses its relative major's: E minor = G major).
// minor = the tonic triad is minor (the b3 takes the 3rd's colour).
export const SCALES = {
  major: { label: 'Major',         short: 'major', ivs: [0, 2, 4, 5, 7, 9, 11], rel: 0, minor: false },
  minor: { label: 'Natural minor', short: 'minor', ivs: [0, 2, 3, 5, 7, 8, 10], rel: 3, minor: true },
};
// Minor tonics as guitarists usually spell them: C#m G#m D#m (F# major's relative), Bbm.
export const MINOR_KEYS = {C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, Bb: 10, B: 11};
const TONICS = { major: KEYS, minor: MINOR_KEYS };
export const tonics = scale => TONICS[scale] || KEYS;   // picker names -> pitch class, in picker order
export const tonicName = (p, scale = 'major') => Object.keys(tonics(scale)).find(n => tonics(scale)[n] === p);
   // highest fret on the neck (fretboard.js NECK_FRETS)

// ---- Spelling ----
// In-key notes are spelled with each letter once (F# major has E#, F major has Bb).
// Notes outside the key are spelled by their degree (b3 of E = G, of F = Ab), falling
// back to the key's plain sharp/flat name when that would need B#, Cb, E#, Fb or a double.
const LETTERS = 'CDEFGAB', LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
export const FLATS = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const FLAT_KEYS = new Set([1, 3, 5, 8, 10]);   // Db Eb F Ab Bb
const DEG_STEP = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];   // semitones above the key -> letter steps (b2=1, #4=3, b6=5...)
const ACC = { 0: '', 1: '#', 11: 'b' };
// Minor keys take their relative major's sharps or flats (C minor: flats, like Eb major).
export const plainName = (p, key = 4, scale = 'major') => (FLAT_KEYS.has((key + (SCALES[scale]?.rel || 0)) % 12) ? FLATS : NAMES)[p];
export function spell(p, key = 4, scale = 'major') {
  const i = (p - key + 12) % 12, letter = (LETTERS.indexOf(tonicName(key, scale)[0]) + DEG_STEP[i]) % 7;
  const acc = ACC[(p - LETTER_PC[letter] + 12) % 12];
  if (acc == null) return plainName(p, key, scale);
  const name = LETTERS[letter] + acc;
  return scaleSet(key, scale).has(p) || !['B#', 'Cb', 'E#', 'Fb'].includes(name) ? name : plainName(p, key, scale);
}

// A triad spelled from its root name, letters a 3rd apart: 'C#' -> C# E# G#, 'Bb' -> Bb D F,
// minor: 'C#' -> C# E G#.
export function triadSpelling(root, minor = false) {
  const L = LETTERS.indexOf(root[0].toUpperCase()), p0 = (LETTER_PC[L] + (root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0) + 12) % 12;
  return [0, minor ? 3 : 4, 7].map((iv, k) => {
    const l = (L + 2 * k) % 7, d = (p0 + iv - LETTER_PC[l] + 24) % 12;
    return LETTERS[l] + ({ 0: '', 1: '#', 2: '##', 11: 'b', 10: 'bb' })[d];
  });
}

// Pitch classes of a scale (major by default) on `root`.
export const scaleSet = (root, scale = 'major') => new Set(SCALES[scale].ivs.map(i => (root + i) % 12));
// The scale's notes, tonic first, spelled.
export const scaleNames = (root, scale = 'major') => SCALES[scale].ivs.map(i => spell((root + i) % 12, root, scale));
// Degree of any pitch class counted from the tonic: 1 2 3 4 5 6 7, b2 b3 #4 b6 b7 (minor: 1 2 b3 4 5 b6 b7).
const KEY_DEG = {0:'1', 1:'b2', 2:'2', 3:'b3', 4:'3', 5:'4', 6:'#4', 7:'5', 8:'b6', 9:'6', 10:'b7', 11:'7'};
export const keyDegree = (p, root) => KEY_DEG[(p - root + 12) % 12];

// ============================================================================
// SCALE SHAPES (written in E major; other keys slide them along the neck)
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

// ---- Shapes in other keys ----
// A shape id is a table key plus a fret offset: 'D' (as written, E major), 'D+3' (G major),
// 'E12-9'. The fingering never changes; the whole shape slides along the neck.
const shapeCache = {};
export const shapeId = (t, off) => off ? `${t}${off > 0 ? '+' : ''}${off}` : t;
export function shapeAt(id) {
  if (shapeCache[id]) return shapeCache[id];
  const [, t, o] = id.match(/^([A-Za-z]+\d*?)([+-]\d+)?$/), off = +(o || 0), base = SHAPES[t];
  if (!base) return null;
  const f = Object.fromEntries(Object.entries(base.f).map(([s, fr]) => [s, fr.map(x => x + off)]));
  // "(open)" only while the shape really uses open strings; "(12)" is dropped, the frets say where.
  const open = Object.values(f).flat().includes(0);
  return shapeCache[id] = { ...base, id, table: t, off, a: base.a + off, b: base.b + off, f,
    label: base.label.replace(/ \((12|open)\)$/, '') + (open ? ' (open)' : '') };
}
// The five shapes for a key, low on the neck to high. Each goes to the lowest place
// with no open strings (window starting at fret 1 or above), which in E gives D C A G E(12).
// Variants (the open E shape) appear only where they don't repeat a cycle shape.
export function shapesForKey(key = 4) {
  const d = (key - 4 + 12) % 12;
  const place = (t, min) => { let off = d; while (SHAPES[t].a + off < min) off += 12; while (SHAPES[t].a + off - 12 >= min) off -= 12; return shapeId(t, off); };
  const cycle = SHAPE_ORDER.map(t => place(t, 1)).sort((x, y) => shapeAt(x).a - shapeAt(y).a);
  const sig = id => JSON.stringify(shapeNotes(id));
  const taken = new Set(cycle.map(sig));
  const variants = SHAPE_VARIANTS.map(t => place(t, 0)).filter(id => !taken.has(sig(id)));
  return { cycle, variants };
}

// Notes of a shape (id), low pitch to high.
export function shapeNotes(id) {
  const sh = shapeAt(id), out = [];
  for (const s in sh.f) for (const f of sh.f[s]) out.push({s:+s, f});
  return out.sort((x, y) => midi(x.s, x.f) - midi(y.s, y.f));
}

// Self-check for the shape tables, in every key. Returns a list of problems (empty = all good).
export function checkShapes() {
  const problems = [];
  const where = n => `${Object.keys(STRING_NO)[n.s - 1]} fret ${n.f}`;
  for (const sh of Object.values(SHAPES))
    for (const name in sh.frets) if (!STRING_NO[name]) problems.push(`${sh.label}: unknown string "${name}" (use e B G D A E)`);
  for (const [kn, key] of Object.entries(KEYS)) {
    const scale = scaleSet(key), { cycle, variants } = shapesForKey(key);
    if (cycle.length !== SHAPE_ORDER.length) problems.push(`${kn}: ${cycle.length} shapes in the cycle`);
    for (const id of [...cycle, ...variants]) {
      const sh = shapeAt(id), tag = `${kn} ${sh.label} (${id})`, seen = new Map();
      for (const n of shapeNotes(id)) {
        const m = midi(n.s, n.f), name = spell(m % 12, key);
        if (seen.has(m)) problems.push(`${tag}: ${name} is played twice (${where(seen.get(m))} and ${where(n)})`);
        else seen.set(m, n);
        if (!scale.has(m % 12)) problems.push(`${tag}: ${name} at ${where(n)} is not in the key`);
        if (n.f < sh.a || n.f > sh.b) problems.push(`${tag}: ${where(n)} is outside the window ${sh.a}-${sh.b}`);
        if (n.f < 0 || n.f > TOP_FRET) problems.push(`${tag}: ${where(n)} is off the neck`);
      }
      const ms = [...seen.keys()];
      for (let m = Math.min(...ms) + 1; m < Math.max(...ms); m++)
        if (scale.has(m % 12) && !seen.has(m)) problems.push(`${tag}: skips ${spell(m % 12, key)} (MIDI ${m})`);
    }
    // Spelling: the scale uses each letter once.
    const letters = [0, 2, 4, 5, 7, 9, 11].map(i => spell((key + i) % 12, key)[0]);
    if (new Set(letters).size !== 7) problems.push(`${kn} major spelled ${[0, 2, 4, 5, 7, 9, 11].map(i => spell((key + i) % 12, key)).join(' ')}`);
  }
  for (const [p, key, want] of [[5, 6, 'E#'], [10, 5, 'Bb'], [7, 4, 'G'], [8, 5, 'Ab'], [0, 6, 'C'], [6, 1, 'Gb'], [3, 4, 'D#']])
    if (spell(p, key) !== want) problems.push(`spell(${p}, ${KEY_NAME[key]}) = ${spell(p, key)}, expected ${want}`);
  for (const [kn, key] of Object.entries(MINOR_KEYS)) {
    const names = scaleNames(key, 'minor');
    if (new Set(names.map(n => n[0])).size !== 7) problems.push(`${kn} minor spelled ${names.join(' ')}`);
    if (shapesForKey((key + 3) % 12).cycle.length !== SHAPE_ORDER.length) problems.push(`${kn} minor: no shape cycle`);
  }
  for (const [p, key, want] of [[8, 4, 'G#'], [3, 4, 'D#'], [3, 0, 'Eb'], [5, 3, 'E#'], [1, 10, 'Db'], [10, 4, 'A#']])
    if (spell(p, key, 'minor') !== want) problems.push(`spell(${p}, ${tonicName(key, 'minor')} minor) = ${spell(p, key, 'minor')}, expected ${want}`);
  return problems;
}
