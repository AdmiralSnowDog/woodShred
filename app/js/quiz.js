// Fretboard recall quiz: which spots to ask, picking the next question, scoring and
// stats. No DOM here (main.js draws it), so it can be self-checked like the shapes.
//
// Question types:
//   name  a fret is marked; answer with its note name (or degree, in Degrees mode)
//   find  "Find every C on the A string"; click all of them
// Stats are kept per spot (string:fret) and per kind ('n' = note names, 'd' = degrees)
// in localStorage key ft-quiz. Spots you miss or answer slowly are asked more often.
import { pc, scaleSet } from './theory.js';

export const QUIZ_TYPES = { name: 'Name the note', find: 'Find the note' };
export const NOTE_SETS = {
  nat: { label: 'Naturals', pcs: [0, 2, 4, 5, 7, 9, 11] },
  all: { label: 'All 12', pcs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  key: { label: 'In key', pcs: null }      // the current key's scale (major or minor)
};
// Degree answers, indexed by semitones above the key root.
export const DEGREE_ANSWERS = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

const LETTER = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
// "C", "c#", "Db" -> pitch class (null if not a note). Sharps and flats both accepted.
export function noteFromText(t) {
  const m = String(t).trim().match(/^([a-g])([#b])?$/i);
  return m ? (LETTER[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12 : null;
}

// Every spot in scope whose note is in the chosen set. string 0 = all strings.
export function quizSpots({ string = 0, fmin = 0, fmax = 12, notes = 'nat', key = 4, scale = 'major' }) {
  const set = new Set(notes === 'key' ? [...scaleSet(key, scale)] : NOTE_SETS[notes].pcs);
  const out = [];
  for (let s = 1; s <= 6; s++) if (!string || s === string)
    for (let f = fmin; f <= fmax; f++) if (set.has(pc(s, f))) out.push({ s, f });
  return out;
}

// ---- Stats ----
const STORE = 'ft-quiz';
export function loadStats() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } }
export function saveStats(st) { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch (e) {} }
const statKey = (kind, s, f) => `${kind}:${s}:${f}`;

// Record one answer for a spot. Counts are halved past 20 so recent answers matter most.
export function record(stats, kind, s, f, ok, ms) {
  const e = stats[statKey(kind, s, f)] || (stats[statKey(kind, s, f)] = { n: 0, miss: 0, ms: 0 });
  if (e.n >= 20) { e.n /= 2; e.miss /= 2; }
  e.ms = (e.ms * e.n + Math.min(ms, 15000)) / (e.n + 1);
  e.n++;
  if (!ok) e.miss++;
}
// How much a spot needs work: 0 = solid .. 1 = keeps tripping you up; null = never asked.
// Mostly the miss rate, plus a little for slow answers (over ~2.5 s).
export function weakness(stats, kind, s, f) {
  const e = stats[statKey(kind, s, f)];
  if (!e || !e.n) return null;
  const slow = Math.min(1, Math.max(0, (e.ms - 2500) / 5000));
  return Math.min(1, (e.miss / e.n) * 0.85 + slow * 0.35);
}
const weight = (stats, kind, sp) => { const w = weakness(stats, kind, sp.s, sp.f); return w == null ? 2.5 : 0.4 + 4 * w; };

// Weighted random choice; avoids repeating `avoid` (an item key) when there's a choice.
function pick(items, wfn, keyOf, avoid, rnd) {
  const pool = items.length > 1 ? items.filter(i => keyOf(i) !== avoid) : items;
  const ws = pool.map(wfn), total = ws.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

// Next question from a pool of spots, or null if the pool is empty.
export function nextQuestion({ type, pool, stats, kind, last = null, rnd = Math.random }) {
  if (!pool.length) return null;
  if (type === 'name') {
    const sp = pick(pool, sp => weight(stats, kind, sp), sp => sp.s + ':' + sp.f, last, rnd);
    return { type, s: sp.s, f: sp.f, p: pc(sp.s, sp.f), key: sp.s + ':' + sp.f };
  }
  // find: one note on one string; all its frets in scope are targets.
  const groups = new Map();
  for (const sp of pool) {
    const g = sp.s + ':' + pc(sp.s, sp.f);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(sp);
  }
  const items = [...groups].map(([g, sps]) => ({ g, sps }));
  const it = pick(items, i => i.sps.reduce((a, sp) => a + weight(stats, kind, sp), 0) / i.sps.length, i => i.g, last, rnd);
  return { type, s: it.sps[0].s, p: pc(it.sps[0].s, it.sps[0].f), targets: it.sps, found: new Set(), wrong: [], key: it.g };
}

// Self-check, run on load from main.js.
export function checkQuiz() {
  const problems = [];
  const n = quizSpots({ string: 5, fmin: 0, fmax: 12, notes: 'nat' }).length;
  if (n !== 8) problems.push(`naturals on the A string, frets 0-12: ${n} spots, expected 8`);
  const k = quizSpots({ string: 6, fmin: 0, fmax: 12, notes: 'key', key: 4 }).map(sp => sp.f).join(',');
  if (k !== '0,2,4,5,7,9,11,12') problems.push(`E major on low E: frets ${k}`);
  for (const [t, want] of [['C', 0], ['c#', 1], ['Db', 1], ['B', 11], ['Cb', 11], ['H', null]])
    if (noteFromText(t) !== want) problems.push(`noteFromText("${t}") = ${noteFromText(t)}, expected ${want}`);
  const st = {};
  record(st, 'n', 1, 1, false, 3000); record(st, 'n', 1, 1, false, 3000);
  for (let i = 0; i < 5; i++) record(st, 'n', 1, 3, true, 900);
  if (!(weakness(st, 'n', 1, 1) > 0.6)) problems.push('two misses should make a spot weak');
  if (!(weakness(st, 'n', 1, 3) < 0.1)) problems.push('five fast right answers should make a spot solid');
  // A weak spot should come up far more often than solid ones.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pool = [{ s: 1, f: 1 }, { s: 1, f: 3 }, { s: 1, f: 5 }];
  for (let i = 0; i < 5; i++) record(st, 'n', 1, 5, true, 900);
  let weak = 0;
  for (let i = 0; i < 400; i++) if (nextQuestion({ type: 'name', pool, stats: st, kind: 'n', rnd }).f === 1) weak++;
  if (weak < 240) problems.push(`weak spot picked ${weak}/400 times, expected most`);
  return problems;
}
