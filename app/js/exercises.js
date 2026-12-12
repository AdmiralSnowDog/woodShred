// Exercises are data: a list of events. Each event = { notes:[{s,f}], units, root, shape?, label?, chord?, shift? }.
// Full chords (chords.js) add name ('E', 'C#m'), mute (strings not to play) and strum (a strummed
// chord: Listen doesn't score it, Step skips repeats of it). Open chords also carry chordNotes
// (the whole chord) and a `finger` on every note.
// `units` counts in the chosen note value (1 unit = one 8th note by default).
// Data is written in E major; exercisesFor(key, scale) slides it into any key. Natural minor
// plays its relative major's shapes (E minor = G major's) with the tonic as the root;
// `minor: true` on an event makes the b3 take the 3rd's colour. Pentatonic and blues play
// the five boxes (written in E minor pentatonic); `blue: true` colours the blues b5.
// To add homework, add an entry to exercisesFor() below or write a new generator.
import { SHAPES, KEYS, SCALES, TOP_FRET, tonics, shapeAt, shapeId, scaleShapes, scaleSet, shapeNotes, midi, spell, tonicName } from './theory.js';
import { chordShapes, chordInShape, chart, openChord, openDrills } from './chords.js';

const E = KEYS.E;
const ev = (notes, units, extra = {}) => ({ notes, units, root: E, ...extra });
// Semitones from E to the key, as a fret shift: 0..11, or that minus 12 to go down the neck.
const keyShift = key => (key - E + 12) % 12;

// ---- Scale patterns --------------------------------------------------------
function upDown(list) {
  return [...list, ...list.slice(0, -1).reverse()];
}
function rootToRoot(list, key = E) {
  const isRoot = n => midi(n.s, n.f) % 12 === key;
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

// Strumming menu for the open chord changes. Fewer strums = quicker changes.
export const STRUMS = {
  s4:   { label: '4 strums per chord', n: 4 },
  s2:   { label: '2 strums per chord', n: 2 },
  s1:   { label: '1 strum per chord',  n: 1 },
  pick: { label: 'Pick, then strum' }
};
// An exercise's `menu` names the setting its build() takes: the header's fourth select.
export const MENUS = { pattern: { label: 'Pattern', options: PATTERNS }, strum: { label: 'Strumming', options: STRUMS } };

function scaleEvents(id, pattern, key = E, minor = false, blue = false) {
  return PATTERNS[pattern].fn(shapeNotes(id), key).map(n => ev([n], 1, { shape: id, root: key, minor, ...(blue ? { blue } : {}) }));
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
        shifts: [{ s: 6, f: 2 }, { s: 6, f: 5 }, { s: 5, f: 7 }, { s: 4, f: 9 }, { s: 2, f: 12 }] },
  pent: { from: 40, to: 76,   // the five boxes, two strings in each (written in E minor pentatonic)
        shapes: ['Emopen', 'Dm', 'Cm', 'Am', 'Gm'],
        shifts: [{ s: 5, f: 2 }, { s: 4, f: 5 }, { s: 3, f: 7 }, { s: 2, f: 10 }] }
};
// The route for each shape family: which one, the ending of its table names ('Dmb'), and the
// scale its tables are written in (in E). Blues plays the pent route plus the blue notes.
const FAMILY_ROUTE = {
  major:   { route: 'e3',   end: '',  scale: 'major' },
  pent:    { route: 'pent', end: '',  scale: 'minpent' },
  blues:   { route: 'pent', end: 'b', scale: 'blues' },
  majpent: { route: 'pent', end: 'M', scale: 'minpent' }
};
function routeFor(scale) {
  const { route, end, scale: written } = FAMILY_ROUTE[SCALES[scale].family], r = ROUTES[route];
  return { ...r, shapes: r.shapes.map(t => t + end), pcs: scaleSet(E, written) };
}
const noteIn = (shape, m) => shapeNotes(shape).find(n => midi(n.s, n.f) === m);
// The route in another key: the whole route slides by one amount so the fingering and the
// shifts stay the same. If 3 octaves don't fit under TOP_FRET (B, C, Db, D, Eb), it slides
// down instead, drops what falls below fret 0 and keeps the root-to-root part that's left.
// `key` is the key whose shapes are played. Where that isn't the tonic's own (natural minor: the
// relative major; major pentatonic: the relative minor's boxes) the run goes tonic to tonic
// (2 octaves), slid whichever way keeps more of it.
function routeInKey(scale, tonic) {
  const r = routeFor(scale), key = (tonic + SCALES[scale].shapeAt) % 12, d = keyShift(key), walk = walkRoute(r);
  const fits = off => walk.every(x => x.n.f + off >= 0 && x.n.f + off <= TOP_FRET);
  const isRoot = x => midi(x.n.s, x.n.f) % 12 === tonic;
  const trim = off => {
    const up = walk.map(x => ({ ...x, n: { s: x.n.s, f: x.n.f + off } })).filter(x => x.n.f >= 0 && x.n.f <= TOP_FRET);
    return up.slice(up.findIndex(isRoot), up.length - [...up].reverse().findIndex(isRoot));
  };
  let off = fits(d) ? d : d - 12;
  if (tonic !== key && trim(d - 12).length > trim(d).length) off = d - 12; else if (tonic !== key) off = d;
  let up = trim(off);
  // A shift note at either end has nowhere to shift to: keep it in the shape that's played.
  if (up[0].lo !== up[0].hi) up[0] = { ...up[0], lo: up[0].hi };
  const z = up.length - 1; if (up[z].lo !== up[z].hi) up[z] = { ...up[z], hi: up[z].lo };
  return { up, ids: r.shapes.map(t => shapeId(t, off)), octaves: Math.round((midi(up[z].n.s, up[z].n.f) - midi(up[0].n.s, up[0].n.f)) / 12) };
}

// Walk the route upward: [{n, lo, hi}] where lo/hi are shape indexes (differ on a shift note).
function walkRoute(r, problems = []) {
  const out = [];
  let seg = 0;
  for (let m = r.from; m <= r.to; m++) {
    if (!r.pcs.has(m % 12)) continue;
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
  for (const [sn, sc] of Object.entries(SCALES)) {
    const p = []; walkRoute(routeFor(sn), p); problems.push(...p.map(x => `${sc.name}: ${x}`));
    if (p.length) continue;
    for (const [kn, tonic] of Object.entries(tonics(sn))) {
      const tag = `${kn} ${sc.name} route`, { up, octaves } = routeInKey(sn, tonic), pcs = scaleSet(tonic, sn), ms = up.map(x => midi(x.n.s, x.n.f));
      if (octaves < 2) problems.push(`${tag}: under 2 octaves`);
      if (ms[0] % 12 !== tonic || ms[ms.length - 1] % 12 !== tonic) problems.push(`${tag}: doesn't run root to root`);
      for (let m = ms[0]; m <= ms[ms.length - 1]; m++)
        if (ms.filter(x => x === m).length !== (pcs.has(m % 12) ? 1 : 0)) problems.push(`${tag}: ${spell(m % 12, tonic, sn)} (MIDI ${m}) is skipped, repeated or outside the scale`);
      for (const e of routeEvents(sn, tonic)) {
        const sh = shapeAt(e.shape), n = e.notes[0];
        if (Object.values(sh.f).flat().some(f => f < 0)) { problems.push(`${tag}: ${sh.label} (${e.shape}) runs off the neck`); break; }
        if (!shapeNotes(e.shape).some(x => x.s === n.s && x.f === n.f)) { problems.push(`${tag}: string ${n.s} fret ${n.f} is not in ${sh.label}`); break; }
      }
    }
  }
  return problems;
}
function routeEvents(scale, tonic) {
  const { up, ids } = routeInKey(scale, tonic), { minor, blue } = SCALES[scale];
  const base = { root: tonic, minor, ...(blue ? { blue } : {}) };
  const mk = (x, toward) => x.lo === x.hi
    ? ev([x.n], 1, { ...base, shape: ids[x.lo] })
    : ev([x.n], 1, { ...base, shape: ids[toward], shift: true, label: `Shift → ${shapeAt(ids[toward]).label}` });
  return [
    ...up.map(x => mk(x, x.hi)),                          // going up: shift into the higher shape
    ...up.slice(0, -1).reverse().map(x => mk(x, x.lo))    // coming down: shift into the lower shape
  ];
}
// Title: how many octaves fit and, for the boxes, how many of the five it goes through.
function routeTitle(scale, tonic) {
  const { up, octaves } = routeInKey(scale, tonic), n = up[up.length - 1].hi - up[0].lo + 1;
  return `Across the neck: ${octaves} octaves, ${SCALES[scale].family === 'major' ? 'all shapes' : n === 5 ? 'all boxes' : `${n} boxes`}`;
}

// ---- CAGED chords -----------------------------------------------------------
// The tonic chord inside each shape, with the shape behind it. 8 units = one bar of 8ths.
const BAR = 8;
function cagedChord(id, key, scale) {
  const minor = SCALES[scale].minor, c = chordInShape(id, key), name = spell(key, key, scale) + (minor ? 'm' : '');
  const extra = { shape: id, root: key, minor, name, mute: c.mute, label: `${name} chord · ${shapeAt(id).label} · ${chart(c.notes)}` };
  return { c, pick: () => c.notes.map(n => ev([n], 1, extra)), strum: units => ev(c.notes, units, { ...extra, chord: true, strum: true }) };
}
// One bar per shape: pick the chord low to high, then strum it for the rest of the bar.
// Low to high and back; the loop itself brings the first shape round again.
function fivePlaces(key, scale) {
  const ids = chordShapes(key, scale);
  return [...ids, ...ids.slice(1, -1).reverse()].flatMap(id => {
    const { c, pick, strum } = cagedChord(id, key, scale);
    return [...pick(), strum(BAR - c.notes.length)];
  });
}
// Strum, the shape root to root, strum again. The two strums fill the run up to whole bars.
function chordScaleChord(key, scale) {
  const sc = SCALES[scale];
  return chordShapes(key, scale).flatMap(id => {
    const { strum } = cagedChord(id, key, scale), run = scaleEvents(id, 'root', key, sc.minor, !!sc.blue);
    let hold = BAR - run.length % BAR;
    if (hold < 5) hold += BAR;
    const first = hold > 6 ? 4 : 2;
    return [strum(first), ...run, strum(hold - first)];
  });
}

// ---- Open chord changes -----------------------------------------------------
const NUMERALS = { major: { 0: 'I', 2: 'ii', 4: 'iii', 5: 'IV', 7: 'V', 9: 'vi' }, minor: { 0: 'i', 3: 'III', 5: 'iv', 7: 'v', 8: 'VI', 10: 'VII' } };
const numeral = (c, key, minor) => NUMERALS[minor ? 'minor' : 'major'][(c.root - key + 12) % 12] + (c.name === 'B7' ? '7' : '');
// Strums last a quarter note (2 units of 8ths). The sequence repeats until it fills whole
// bars, so the accented beat stays on beat 1 when it loops.
function openEvents(names, key, minor, how) {
  const st = STRUMS[how] || STRUMS.s4;
  const once = names.map(openChord).flatMap(c => {
    const extra = { root: c.root, minor: c.minor, name: c.name, mute: c.mute, chordNotes: c.notes, label: `${c.name} (${numeral(c, key, minor)}) · ${chart(c.notes)}` };
    const strum = units => ev(c.notes, units, { ...extra, chord: true, strum: true });
    return st.n ? Array.from({ length: st.n }, () => strum(2)) : [...c.notes.map(n => ev([n], 1, extra)), strum(BAR - c.notes.length)];
  });
  const units = once.reduce((a, e) => a + e.units, 0), out = [];
  do out.push(...once.map(e => ({ ...e }))); while (out.length / once.length * units % BAR);
  return out;
}
function openExercises(key, scale) {
  const minor = SCALES[scale].minor;
  return openDrills(key, scale).map(names => ({ id: 'open-' + names.join('-'), kind: 'chord', group: 'Open chord changes', menu: 'strum', fingers: true,
    title: names.length === 2 ? names.join(' ↔ ') : `${names.join(' – ')} (${names.map(n => numeral(openChord(n), key, minor)).join(' ')})`,
    build: how => openEvents(names, key, minor, how) }));
}

// ---- Triads ----------------------------------------------------------------
// Written in E. Frets listed low string to high string, on the given strings. The cycle's
// fourth step is the first one an octave up; other keys rebuild it from the three inversions.
const CYCLES = {
  top: { strings: [3,2,1], label: 'G-B-e', steps: [['1st inv',[1,0,0]],['2nd inv',[4,5,4]],['Root',[9,9,7]]] },
  mid: { strings: [4,3,2], label: 'D-G-B', steps: [['Root',[2,1,0]],['1st inv',[6,4,5]],['2nd inv',[9,9,9]]] }
};
// Slide frets by the key's shift, or 12 less, whichever is lowest and still on the neck.
function slide(frets, key) {
  let off = keyShift(key);
  while (Math.min(...frets) + off - 12 >= 0) off -= 12;
  return frets.map(f => f + off);
}
function triadBlock(strings, frets, root, label, minor = false) {
  const notes = strings.map((s, i) => ({ s, f: frets[i] }));
  return [
    ...notes.map(n => ev([n], 1, { root, label, minor })),  // arpeggio, low to high
    ev(notes, 3, { root, label, minor, chord: true })        // then the whole chord, held
  ];
}
// Minor triads: the E major data with the 3rd (G#) a fret lower, before sliding.
const flat3 = (strings, fr) => fr.map((f, i) => midi(strings[i], f) % 12 === (E + 4) % 12 ? f - 1 : f);
// The three inversions low to high from the first that fits, then the first an octave up.
function cycleSteps(ck, key, minor = false) {
  const c = CYCLES[ck];
  const steps = c.steps.map(([lab, fr]) => [lab, slide(minor ? flat3(c.strings, fr) : fr, key)]).sort((x, y) => Math.min(...x[1]) - Math.min(...y[1]));
  return [...steps, [steps[0][0], steps[0][1].map(f => f + 12)]];
}
function cycleEvents(ck, key = E, scale = 'major') {
  const c = CYCLES[ck], minor = SCALES[scale].minor, steps = cycleSteps(ck, key, minor), name = spell(key, key, scale) + (minor ? 'm' : '');
  const path = [...steps, ...steps.slice(0, -1).reverse()];
  return path.flatMap(([lab, fr]) => triadBlock(c.strings, fr, key, `${name} ${lab} · ${fr.join('-')}`, minor));
}

// I-IV-V on G-B-e: [numeral, semitones above the key, frets in E]. Each zone slides as a
// block, so the voice leading stays the same in every key.
const PROGS = {
  low:  [['I',0,[4,5,4]],['IV',5,[6,5,5]],['V',7,[4,4,2]],['I',0,[4,5,4]]],
  high: [['I',0,[9,9,7]],['IV',5,[9,10,9]],['V',7,[8,7,7]],['I',0,[9,9,7]]]
};
function progIn(pk, key) {
  const all = PROGS[pk].flatMap(x => x[2]), moved = slide(all, key), off = moved[0] - all[0];
  return PROGS[pk].map(([num, iv, fr]) => [num, (key + iv) % 12, fr.map(f => f + off)]);
}
function progEvents(pk, key = E) {
  return progIn(pk, key).flatMap(([num, root, fr]) => triadBlock([3,2,1], fr, root, `${spell(root, key)} (${num}) · ${fr.join('-')}`));
}
export function checkTriads() {
  const problems = [];
  for (const [kn, key] of Object.entries(KEYS)) {
    const blocks = [...Object.keys(CYCLES).flatMap(ck => cycleSteps(ck, key).map(([lab, fr]) => ({ tag: `${ck} ${lab}`, strings: CYCLES[ck].strings, fr, root: key }))),
      ...Object.keys(CYCLES).flatMap(ck => cycleSteps(ck, key, true).map(([lab, fr]) => ({ tag: `${ck} minor ${lab}`, strings: CYCLES[ck].strings, fr, root: key, minor: true }))),
      ...Object.keys(PROGS).flatMap(pk => progIn(pk, key).map(([num, root, fr]) => ({ tag: `${pk} ${num}`, strings: [3,2,1], fr, root })))];
    for (const b of blocks) {
      if (b.fr.some(f => f < 0 || f > TOP_FRET)) problems.push(`${kn} ${b.tag}: frets ${b.fr.join('-')} off the neck`);
      const pcs = new Set(b.strings.map((s, i) => midi(s, b.fr[i]) % 12));
      if (![0, b.minor ? 3 : 4, 7].every(i => pcs.has((b.root + i) % 12))) problems.push(`${kn} ${b.tag}: ${b.fr.join('-')} is not a ${spell(b.root, key)}${b.minor ? 'm' : ''} triad`);
    }
  }
  return problems;
}

// ---- Catalog ---------------------------------------------------------------
// Ids stay the same in every key and scale (saved settings keep working); titles follow them.
const fretsOf = id => `frets ${shapeAt(id).a}–${shapeAt(id).b}`;
const span = fr => `frets ${Math.min(...fr)}–${Math.max(...fr)}`;
export function exercisesFor(key = E, scale = 'major') {
  const sc = SCALES[scale] || SCALES.major, minor = sc.minor, boxes = sc.family !== 'major';
  const kn = tonicName(key, scale), group = `${kn} ${sc.label.toLowerCase()} scale`, { cycle, variants } = scaleShapes(key, scale);
  const ivs = [0, 5, 7, 0].map(i => spell((key + i) % 12, key)).join('-');
  // A box keeps its id across minor pentatonic, blues and major pentatonic ('Dmb', 'DmM' -> 'scale-Dm').
  const scaleEx = id => ({ id: 'scale-' + shapeAt(id).table.replace(/[bM]$/, ''), kind: 'scale', group, title: `${shapeAt(id).label} · ${fretsOf(id)}`,
    menu: 'pattern', build: p => scaleEvents(id, p, key, minor, !!sc.blue) });
  const progs = Object.keys(PROGS).map(pk => ({ pk, fr: progIn(pk, key).flatMap(x => x[2]) })).sort((x, y) => Math.min(...x.fr) - Math.min(...y.fr));
  return [
    ...cycle.map(scaleEx),
    { id: 'scale-all', kind: 'scale', group, title: `All five ${boxes ? 'boxes' : 'shapes'}, in order`, menu: 'pattern', wholeNeck: true,
      build: p => cycle.flatMap(id => scaleEvents(id, p, key, minor, !!sc.blue)) },
    // One id for every scale's route, so changing scale stays on it.
    { id: 'neck-e3', kind: 'scale', group, title: routeTitle(scale, key), wholeNeck: true, build: () => routeEvents(scale, key) },
    // Optional variants (e.g. the open-string E shape): own exercise, not in the cycle above.
    ...variants.map(scaleEx),
    { id: 'caged-five', kind: 'chord', group: 'CAGED chords', title: `${spell(key, key, scale)}${minor ? 'm' : ''} chord in five places`, build: () => fivePlaces(key, scale) },
    // Natural minor's chords sit in the pentatonic boxes, not in its scale shapes: no chord-scale drill.
    ...(scale === 'minor' ? [] : [{ id: 'caged-scale', kind: 'chord', group: 'CAGED chords', title: 'Chord, scale, chord in each shape', build: () => chordScaleChord(key, scale) }]),
    ...openExercises(key, scale),
    ...Object.entries(CYCLES).map(([ck, c]) => ({ id: 'tri-' + ck, kind: 'triad', group: 'Triads',
      title: `${spell(key, key, scale)}${minor ? ' minor' : ''} triad cycle on ${c.label}`, build: () => cycleEvents(ck, key, scale) })),
    // I-IV-V: major keys only (major scale and major pentatonic).
    ...(minor ? [] : progs.map(({ pk, fr }) => ({ id: 'prog-' + pk, kind: 'triad', group: 'I-IV-V', title: `${ivs}, ${span(fr)}`,
      build: () => progEvents(pk, key) })))
  ];
}
