// "Find on neck" query box: turns a short phrase into notes to highlight.
// A small fixed grammar, no AI: string/fret limits are cut out first, then a
// chord, then a key ("in A major", "A minor", "E blues"), then the remaining words must all be note
// names, degree words or filler. Anything else is an error with suggestions,
// so the box never guesses. Add phrasings by extending the tables below.
import { SCALES, tonicName, scaleSet, scaleNames, keyDegree, spell, triadSpelling } from './theory.js';

const LETTER = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

// Degree words -> semitones above the key root, as in a major key. In a minor key the plain
// numbers count in the minor scale ("thirds" in E minor = G; pentatonic and blues count in
// their parent major/minor scale); b3, #4 etc. stay as written. "blue notes" = the b5.
const DEGREE_WORDS = {};
[[0, 'root roots tonic tonics 1 1st first firsts one ones'],
 [2, '2 2nd 2nds second seconds two twos'],
 [4, '3 3rd 3rds third thirds three threes'],
 [5, '4 4th 4ths fourth fourths four fours'],
 [7, '5 5th 5ths fifth fifths five fives'],
 [9, '6 6th 6ths sixth sixths six sixes'],
 [11, '7 7th 7ths seventh sevenths seven sevens'],
 [1, 'b2'], [3, 'b3'], [6, '#4 b5 blue'], [8, 'b6 #5'], [10, 'b7']
].forEach(([semi, words]) => words.split(' ').forEach(w => DEGREE_WORDS[w] = semi));
const MAJOR_IVS = [0, 2, 4, 5, 7, 9, 11];
const DEGREE_NAME = { 0: 'root', 1: 'b2', 2: '2nd', 3: 'b3', 4: '3rd', 5: '4th', 6: '#4', 7: '5th', 8: 'b6', 9: '6th', 10: 'b7', 11: '7th' };
const FLAT_SHARP_NUM = { second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };

// Words that carry no meaning here.
const FILLER = new Set(('show me all the every each where are is find notes note neck on of in and please ' +
  'highlight light up positions places a an display see what whats can you i want to its it').split(' '));

export const EXAMPLES = ["all the A's", 'thirds', 'b7', 'A chord', 'naturals on the A string', 'C# on the G string', 'roots above fret 12', 'E major scale'];

const pcOf = (letter, acc) => (LETTER[letter.toLowerCase()] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12) % 12;
const STRING_NAME = ['', 'high e', 'B', 'G', 'D', 'A', 'low E'];

// Returns {pcs, roleRoot, keyRoot, chord, minor, strings, fmin, fmax, describe, name, degreeLabel} or {error}.
export function parseQuery(input, defaultKey, defaultScale = 'major') {
  let t = ' ' + input.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[?!.]/g, ' ').replace(/’/g, "'") + ' ';
  let strings = null, fmin = 0, fmax = Infinity;
  const cut = (re, fn) => { t = t.replace(re, (...m) => { fn(...m); return ' '; }); };

  // Spelled accidentals: "c sharp" -> "c#", "flat 7" -> "b7".
  t = t.replace(/\b([a-g])\s+(sharp|flat)\b/gi, (m, l, a) => l + (a.toLowerCase() === 'sharp' ? '#' : 'b'));
  t = t.replace(/\b(flat|sharp)\s+(\d|second|third|fourth|fifth|sixth|seventh|two|three|four|five|six|seven)(?:st|nd|rd|th)?\b/gi,
    (m, a, n) => (a.toLowerCase() === 'flat' ? 'b' : '#') + (FLAT_SHARP_NUM[n.toLowerCase()] ?? n));

  // "Em blues", "in Em" -> "E minor blues", "in E minor" (a lone "Em" stays unknown: chord or scale?).
  t = t.replace(/\b([a-gA-G][#b]?)m\s+(?=[pP]ent|[bB]lues|[sS]cale)/g, '$1 minor ')
    .replace(/\b([iI]n|[oO]f)\s+([a-gA-G][#b]?)m(?![\w#])/g, '$1 $2 minor');

  // Strings. Case matters only for "e string" (high) vs "E string" (low).
  const addStrings = (...ss) => { strings = strings || new Set(); ss.forEach(s => strings.add(s)); };
  cut(/\b(?:on\s+)?(?:the\s+)?(high|low)\s+(e)(?:\s+string)?\b/gi, (m, hl) => addStrings(hl.toLowerCase() === 'high' ? 1 : 6));
  cut(/\b(?:on\s+)?(?:the\s+)?([a-g])\s+string\b/gi, (m, l) =>
    addStrings(l === 'e' ? 1 : l === 'E' ? 6 : { b: 2, g: 3, d: 4, a: 5 }[l.toLowerCase()]));
  cut(/\b(?:on\s+)?(?:the\s+)?strings?\s+([1-6])(?:\s*(?:-|to|through|and)\s*([1-6]))?\b/gi, (m, a, b) => {
    const lo = Math.min(+a, +(b || a)), hi = Math.max(+a, +(b || a));
    for (let s = lo; s <= hi; s++) addStrings(s);
  });

  // Frets.
  const ord = '(?:st|nd|rd|th)?';
  cut(new RegExp(`\\bbetween\\s+(?:frets?\\s+)?(\\d+)${ord}\\s+and\\s+(\\d+)${ord}(?:\\s+frets?)?\\b`, 'gi'),
    (m, a, b) => { fmin = Math.min(+a, +b); fmax = Math.max(+a, +b); });
  cut(new RegExp(`\\b(?:on\\s+)?frets?\\s+(\\d+)${ord}\\s*(?:-|to|through)\\s*(\\d+)${ord}\\b`, 'gi'),
    (m, a, b) => { fmin = Math.min(+a, +b); fmax = Math.max(+a, +b); });
  cut(new RegExp(`\\b(above|over|past|below|under|from|starting at|up to)\\s+(?:the\\s+)?(?:fret\\s+)?(\\d+)${ord}(?:\\s+fret)?\\b`, 'gi'),
    (m, w, n) => {
      w = w.toLowerCase(); n = +n;
      if (w === 'from' || w === 'starting at') fmin = n; else if (w === 'up to') fmax = n;
      else if (w === 'below' || w === 'under') fmax = n - 1; else fmin = n + 1;
    });
  cut(new RegExp(`\\b(?:at\\s+)?(?:the\\s+)?(?:fret\\s+(\\d+)|(\\d+)${ord}\\s+fret)\\b`, 'gi'),
    (m, a, b) => { fmin = fmax = +(a || b); });

  // Chords: "A chord", "B major triad", "Am chord", "C# minor triad", "chord tones of A minor".
  let chord = null, chordName = null, chordMinor = false;
  const setChord = (l, a, q) => { chord = pcOf(l, a); chordName = l.toUpperCase() + (a || ''); chordMinor = !!q && /^m(in|$)/i.test(q.trim()); };
  cut(/\bchord\s+tones\s+(?:of|in)\s+(?:an?\s+)?([a-g])([#b])?(m\b|\s+major|\s+minor)?(?:\s+chord)?\b/gi, (m, l, a, q) => setChord(l, a, q));
  cut(/\b([a-g])([#b])?(m\s+|\s+major\s+|\s+minor\s+|\s+)(?:chord|triad)s?\b/gi, (m, l, a, q) => setChord(l, a, q));

  // Natural notes (A B C D E F G, no sharps or flats). "Whole notes" is accepted too,
  // though strictly that's a note length.
  let naturals = false;
  cut(/\b(?:natural|whole)\s+notes?\b|\bnaturals\b/gi, () => naturals = true);

  // Key and scale, in either order: "in A major", "A major scale", "key of A", "E minor blues",
  // "blues scale in E", "minor pentatonic in A"; without a key ("blues scale") the current one.
  // "A pentatonic" = minor pentatonic, "minor blues" = blues.
  let keyRoot = defaultKey, keyScale = SCALES[defaultScale] ? defaultScale : 'major', wholeScale = false, keyNamed = false, majorBlues = false;
  const PENT = '(?:(?:major|minor)\\s+)?(?:pent(?:atonic)?|blues)', SCALE = `${PENT}|major|(?:natural\\s+)?minor`;
  const IN_KEY = '\\s+(?:in|of)\\s+(?:the\\s+)?(?:key\\s+of\\s+)?([a-g])([#b])?(?![\\w#])';
  const setScale = (q, sc) => {
    q = q.toLowerCase();
    const major = /major/.test(q);
    keyScale = /blues/.test(q) ? 'blues' : /pent/.test(q) ? (major ? 'majpent' : 'minpent') : /minor/.test(q) ? 'minor' : 'major';
    if (major && keyScale === 'blues') majorBlues = true;
    // A pentatonic or blues name on its own means the whole scale ("A minor pentatonic").
    if (sc || SCALES[keyScale].family !== 'major') wholeScale = true;
  };
  const setKey = (l, a) => { keyRoot = pcOf(l, a); keyNamed = true; };
  const two = t.match(new RegExp(`\\b([a-g][#b]?)\\s+(?:${SCALE})(?:\\s+scale)?${IN_KEY}`, 'i'));
  if (two && two[1] !== 'a') return { error: 'Name one key at a time, e.g. "E blues scale" or "blues scale in E".' };
  // "blues scale in E" (and "in E minor": the same scale)
  cut(new RegExp(`\\b(?:a\\s+)?(${PENT})(\\s+scale)?${IN_KEY}(\\s+(?:major|minor)\\b)?`, 'gi'), (m, q, sc, l, a, q2) => { setKey(l, a); setScale(/major|minor/i.test(q) ? q : q + (q2 || ''), sc); });
  cut(new RegExp(`\\b(?:a\\s+)?(major|(?:natural\\s+)?minor)(\\s+scale)?${IN_KEY}(?!\\s+(?:major|minor)\\b)`, 'gi'), (m, q, sc, l, a) => { setKey(l, a); setScale(q, sc); });
  cut(new RegExp(`\\b(?:in\\s+|of\\s+)?(?:the\\s+)?(?:key\\s+of\\s+)?([a-g])([#b])?\\s+(${SCALE})(\\s+scale)?\\b`, 'gi'), (m, l, a, q, sc) => { setKey(l, a); setScale(q, sc); });
  cut(/\b(?:in\s+|of\s+)?(?:the\s+)?key\s+of\s+([a-g])([#b])?(?![\w#])/gi, (m, l, a) => { setKey(l, a); keyScale = 'major'; });
  // No key named. Plain "major"/"minor" needs the word "scale" ("minor seconds" isn't a scale).
  if (!keyNamed) cut(new RegExp(`\\b(?:(${PENT})(\\s+scale)?|(major|(?:natural\\s+)?minor)\\s+scale)\\b`, 'gi'), (m, q, sc, q2) => setScale(q || q2, true));
  if (majorBlues) return { error: 'Major blues is a different scale, and it isn\'t here yet. Try "E blues" or "E major pentatonic".' };
  cut(/\b(?:the\s+)?(?:scale|key)(?:\s+notes?)?\b/gi, () => wholeScale = true);

  // What's left: note names, degree words, filler.
  const pcs = new Set(), unknown = [], degrees = [], notes = [];
  const words = t.split(/[\s,;/&+]+/).filter(Boolean);
  words.forEach(raw => {
    const w = raw.replace(/'s$/i, '').replace(/^(\d+)s$/, '$1');
    const lw = w.toLowerCase();
    if (lw in DEGREE_WORDS) {
      const maj = DEGREE_WORDS[lw], n = MAJOR_IVS.indexOf(maj), d = /^[#b]/.test(lw) || n < 0 ? maj : SCALES[SCALES[keyScale].parent].ivs[n];
      pcs.add((keyRoot + d) % 12); degrees.push(d); return;
    }
    const nm = w.match(/^([a-gA-G])([#b])?(s)?$/);
    // A lone lowercase "a" is an article unless it's the whole query or says "a's".
    if (nm && !(w === 'a' && !/'s$/i.test(raw) && words.length > 1)) { const p = pcOf(nm[1], nm[2]); pcs.add(p); notes.push(p); return; }
    if (FILLER.has(lw)) return;
    unknown.push(raw);
  });

  if (unknown.length) return { error: `I don't know "${unknown.join(' ')}". Try: ${EXAMPLES.slice(0, 5).join(' · ')}` };
  let roleRoot = keyRoot, describe;
  const keyName = `${tonicName(keyRoot, keyScale)} ${SCALES[keyScale].name}`, nm = p => spell(p, keyRoot, keyScale);   // names spelled for the key
  const degName = d => d === 6 && SCALES[keyScale].blue ? 'b5 (blue note)' : DEGREE_NAME[d];
  if (naturals) {
    if (pcs.size || chord != null) return { error: 'Ask for natural notes on their own, e.g. "naturals on the A string".' };
    [0, 2, 4, 5, 7, 9, 11].forEach(p => pcs.add(p));
    describe = 'Natural notes (A B C D E F G)';
  } else if (chord != null) {
    if (pcs.size) return { error: 'Ask for a chord or for notes, not both.' };
    [0, chordMinor ? 3 : 4, 7].forEach(i => pcs.add((chord + i) % 12));
    roleRoot = chord;
    const tones = triadSpelling(chordName, chordMinor);
    describe = `${tones[0]}${chordMinor ? 'm' : ''} chord (${tones.join(' ')})`;
  } else if (!pcs.size && (wholeScale || keyNamed)) {   // a key on its own ("E minor") shows its scale
    scaleSet(keyRoot, keyScale).forEach(p => pcs.add(p));
    describe = `${keyName} scale (${scaleNames(keyRoot, keyScale).join(' ')})`;
  } else if (!pcs.size) {
    return { error: `Say which notes. Try: ${EXAMPLES.slice(0, 5).join(' · ')}` };
  } else if (degrees.length && !notes.length) {
    describe = degrees.map(d => `${nm((keyRoot + d) % 12)}, the ${degName(d)} of ${keyName}`).join(' · ');
  } else {
    describe = [...pcs].map(p => `${nm(p)} (${degName((p - keyRoot + 12) % 12)} of ${keyName})`).join(' · ');
  }
  const limits = [];
  if (strings) limits.push('on ' + [...strings].sort().map(s => STRING_NAME[s]).join(', ') + (strings.size > 1 ? ' strings' : ' string'));
  if (fmin > 0 || fmax < Infinity) limits.push(fmax === Infinity ? `frets ${fmin}+` : fmin === fmax ? `fret ${fmin}` : `frets ${fmin}-${fmax}`);
  if (limits.length) describe += ', ' + limits.join(', ');
  const minor = chord != null ? chordMinor : SCALES[keyScale].minor;
  const blue = chord == null && !!SCALES[keyScale].blue;
  return { pcs, roleRoot, keyRoot, chord: chord != null, minor, blue, strings, fmin, fmax, describe, name: nm, degreeLabel: p => keyDegree(p, keyRoot, keyScale) };
}

// Self-check: example queries and the pitch classes they must find (key of E).
const CASES = [
  ["all the A's", [9]], ['A', [9]], ['a', [9]], ['show me C#', [1]], ['Bb', [10]], ['c sharp', [1]],
  ['A and C#', [1, 9]], ['E, G# and B', [4, 8, 11]],
  ['thirds', [8]], ['3rd', [8]], ['roots', [4]], ['the 6th', [1]], ['fifths', [11]],
  ['b7', [2]], ['flat 7', [2]], ['#4', [10]], ['show me a b7', [2]],
  ['E major scale', [1, 3, 4, 6, 8, 9, 11]], ['scale notes', [1, 3, 4, 6, 8, 9, 11]],
  ['A chord', [1, 4, 9]], ['B major triad', [3, 6, 11]], ['chord tones of A', [1, 4, 9]],
  ['thirds in A major', [1]], ['all the thirds in E major scale', [8]],
  ['A on the G string', [9], { strings: [3] }], ['roots above fret 12', [4], { fmin: 13 }],
  ['C# on the high e', [1], { strings: [1] }], ['roots between frets 5 and 9', [4], { fmin: 5, fmax: 9 }],
  ['naturals', [0, 2, 4, 5, 7, 9, 11]], ['natural notes on the A string', [0, 2, 4, 5, 7, 9, 11], { strings: [5] }],
  ['whole notes on low E', [0, 2, 4, 5, 7, 9, 11], { strings: [6] }],
  ['thirds in A minor', [0]], ['A minor scale', [0, 2, 4, 5, 7, 9, 11]], ['E natural minor scale', [0, 2, 4, 6, 7, 9, 11]],
  ['sixths in C# minor', [9]], ['b3 in A minor', [0]], ['Am chord', [0, 4, 9]], ['C# minor triad', [1, 4, 8]],
  ['chord tones of A minor', [0, 4, 9]], ['A minor chord on the B string', [0, 4, 9], { strings: [2] }],
  ['thirds', [7], { scale: 'minor' }], ['scale notes', [0, 2, 4, 6, 7, 9, 11], { scale: 'minor' }], ['thirds in A major', [1], { scale: 'minor' }],
  ['A minor pentatonic', [0, 2, 4, 7, 9]], ['G major pent scale', [2, 4, 7, 9, 11]], ['E blues scale', [2, 4, 7, 9, 10, 11]],
  ['A pentatonic', [0, 2, 4, 7, 9]], ['blue notes in E blues', [10]], ['b5', [10], { scale: 'blues' }],
  ['thirds', [7], { scale: 'minpent' }], ['thirds', [8], { scale: 'majpent' }], ['scale notes', [2, 4, 7, 9, 10, 11], { scale: 'blues' }],
  ['e minor blues scale', [2, 4, 7, 9, 10, 11]], ['E minor blues', [2, 4, 7, 9, 10, 11]], ['Em blues', [2, 4, 7, 9, 10, 11]],
  ['blues scale in e', [2, 4, 7, 9, 10, 11]], ['blues scale in E minor', [2, 4, 7, 9, 10, 11]], ['minor pentatonic in A', [0, 2, 4, 7, 9]],
  ['major pentatonic scale in G', [2, 4, 7, 9, 11]], ['show me a major scale in G', [0, 2, 4, 6, 7, 9, 11]], ['C# minor blues', [1, 4, 6, 7, 8, 11]],
  ['blues scale in C# above fret 5', [1, 4, 6, 7, 8, 11], { fmin: 6 }], ['blues scale', [2, 4, 7, 9, 10, 11]], ['minor scale', [0, 2, 4, 6, 7, 9, 11]],
  ['E minor', [0, 2, 4, 6, 7, 9, 11]], ['Am scale', [0, 2, 4, 5, 7, 9, 11]], ['thirds in Em', [7]], ['key of C#', [0, 1, 3, 5, 6, 8, 10]],
  ['blue notes in the blues scale in E', [10]], ['a blues scale in E', [2, 4, 7, 9, 10, 11]], ['a major scale in G', [0, 2, 4, 6, 7, 9, 11]], ['E major blues', null], ['E major scale in A', null], ['minor seconds', null], ['banana', null]
];
export function checkQueries(key = 4) {
  const problems = [];
  for (const [q, want, lim = {}] of CASES) {
    const r = parseQuery(q, key, lim.scale);
    if (!want) { if (!r.error) problems.push(`"${q}" should be an error`); continue; }
    if (r.error) { problems.push(`"${q}": ${r.error}`); continue; }
    const got = [...r.pcs].sort((a, b) => a - b).join(',');
    if (got !== want.join(',')) problems.push(`"${q}" found [${got}], expected [${want}]`);
    if (lim.strings && [...(r.strings || [])].sort().join(',') !== lim.strings.join(',')) problems.push(`"${q}" strings wrong`);
    if (lim.fmin != null && r.fmin !== lim.fmin) problems.push(`"${q}" fmin ${r.fmin}, expected ${lim.fmin}`);
    if (lim.fmax != null && r.fmax !== lim.fmax) problems.push(`"${q}" fmax ${r.fmax}, expected ${lim.fmax}`);
  }
  return problems;
}
