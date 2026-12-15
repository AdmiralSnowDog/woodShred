// UI wiring: settings, transport, keyboard, and the animation loop.
import { KEYS, SCALES, MINOR_KEYS, tonics, tonicName, pc, midi, chordRole, roleLabel, shapeAt, shapeNotes, checkShapes, scaleSet, keyDegree, spell, plainName } from './theory.js';
import { exercisesFor, MENUS, checkRoutes, checkTriads } from './exercises.js';
import { checkChords, fingerMove, describeChange } from './chords.js';
import { Engine } from './audio.js';
import { Fretboard, ROLE_COLOR, NECK_FRETS } from './fretboard.js';
import { TabStrip } from './tabstrip.js';
import { parseQuery, checkQueries } from './query.js';
import { Listener, checkListen } from './listen.js';
import { quizSpots, nextQuestion, record, weakness, loadStats, saveStats, noteFromText, checkQuiz, DEGREE_ANSWERS } from './quiz.js';

const $ = id => document.getElementById(id);
const DEFAULTS = { ex: 'scale-D', pattern: 'updown', strum: 's4', fingers: false, bpm: 70, nv: '8', click: true, tone: false, countIn: true,
  loop: true, labels: 'n', mode: 'play', volume: 0.7, ladder: false, ladStep: 4, ladEvery: 2, ladMax: 120,
  view: 'full', rangeFrom: 10, rangeTo: 17, key: 'E', scale: 'major', noteMap: 'off',
  theme: 'auto', palette: 'rosewood', ahead: '2', tabStrip: true, color: 'tones', rest: 'medium', band: true, inlays: true, sideDots: true, swapMarks: false,
  quizType: 'name', quizNotes: 'nat', quizString: 0, quizHeat: false,
  listenOctave: false, listenSens: 0.6, listenDevice: '', outDevice: '' };
let S = { ...DEFAULTS };
try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('ft-settings') || '{}') }; } catch (e) {}
const save = () => { try { localStorage.setItem('ft-settings', JSON.stringify(S)); } catch (e) {} };

// Shape data self-check: edit mistakes in theory.js show up here.
for (const p of checkShapes()) console.warn('[shapes]', p);
for (const p of checkRoutes()) console.warn('[routes]', p);
for (const p of checkTriads()) console.warn('[triads]', p);
for (const p of checkChords()) console.warn('[chords]', p);
for (const p of checkQueries()) console.warn('[query]', p);
for (const p of checkQuiz()) console.warn('[quiz]', p);
for (const p of checkListen()) console.warn('[listen]', p);

const eng = new Engine(), fb = new Fretboard($('neck')), tab = new TabStrip($('tab'));
let ex, events = [], running = false, stepIdx = 0, shownIdx = null, shownBg = null, shownMap = null, loops = 0, stepPos = 0;
// Key = the tonic (a picker name: 'E', 'Bb', and for minor 'C#', 'D#'...); scale = major | minor.
if (!(S.scale in SCALES)) S.scale = 'major';
if (!(S.key in tonics(S.scale))) S.key = tonicName(KEYS[S.key] ?? MINOR_KEYS[S.key] ?? KEYS.E, S.scale);
const keyRoot = () => tonics(S.scale)[S.key];   // the current tonic, a pitch class
const keyTitle = () => `${S.key} ${SCALES[S.scale].name}`;   // "E major", "C# minor", "A blues"
const nm = p => spell(p, keyRoot(), S.scale);   // a note name spelled for the key
let EXS = exercisesFor(keyRoot(), S.scale);   // the catalog in the current key and scale

const ROLE_NAME = { r: 'Root', t: '3rd', f: '5th', b: 'Blue note' };
const roleName = (r, minor) => r === 't' && minor ? 'Minor 3rd' : ROLE_NAME[r];
const roleOf = (e, n) => chordRole(pc(n.s, n.f), e.root, e.minor, e.blue);
const isChordEx = () => ex.kind !== 'scale';
// Fingers (a third dot label) only exists where the exercise has a fingering: open chords.
const showFingers = () => S.fingers && !!ex.fingers;
function labelOf(e, n) {
  const p = pc(n.s, n.f);
  if (n.finger && showFingers()) return n.finger === 'o' ? '○' : n.finger;
  if (S.labels === 'n') return nm(p);
  return isChordEx() ? (roleLabel(chordRole(p, e.root, e.minor, e.blue), e.minor) || keyDegree(p, e.root, S.scale)) : keyDegree(p, keyRoot(), S.scale);
}
// Where a chord's muted strings get their x: one fret below its lowest note (at the nut for open chords).
function muteSpots(e) {
  if (!e.mute) return [];
  const block = events.filter(x => x.label === e.label).flatMap(x => x.notes.map(n => n.f));
  return e.mute.map(s => ({ s, f: Math.max(0, Math.min(...block) - 1) }));
}
// Display > Color: with "Root only" the 3rd, 5th and blue note are drawn like any other note.
const tone = r => S.color === 'root' && r !== 'r' ? 'o' : r;
const decorate = (e, n) => ({ ...n, role: tone(roleOf(e, n)), label: labelOf(e, n), shift: !!e.shift });

// ---- Build exercise ----
function build() {
  ex = EXS.find(x => x.id === S.ex) || EXS[0];
  S.ex = ex.id; // a saved id that no longer exists falls back to the first exercise
  events = ex.build(S[ex.menu]);
  eng.unitBeats = S.nv === '4' ? 1 : 0.5;
  eng.load(events);
  stepIdx = 0; stepPos = 0; shownIdx = null; shownBg = null; shownMap = null;
  fillMenu();
  syncLabels();
  syncMap();
}
// The header's fourth select: the scale patterns, the strumming for open chords, or hidden.
function fillMenu() {
  const m = MENUS[ex.menu], sel = $('pattern');
  $('patternWrap').hidden = !m;
  if (!m) return;
  if (sel.dataset.menu !== ex.menu) {
    sel.dataset.menu = ex.menu;
    $('patternLbl').textContent = m.label;
    sel.innerHTML = Object.entries(m.options).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('');
  }
  sel.value = S[ex.menu];
}
function syncLabels() {
  const fing = showFingers() && S.mode !== 'quiz', press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
  $('lblF').hidden = !ex.fingers || S.mode === 'quiz';
  press('lblF', fing); press('lblN', !fing && S.labels === 'n'); press('lblD', !fing && S.labels === 'd');
}
// The first event of the next different chord after event i (open chord changes).
function nextChord(i) {
  for (let k = 1; k < events.length; k++) { const x = events[(i + k) % events.length]; if (x.name !== events[i].name) return x; }
  return events[i];
}

function backgroundFor(i) {
  const e = events[Math.max(0, i)];
  if (e.shape) {
    const key = e.shape;
    return { key: 'shape-' + key + S.labels, band: shapeAt(key), notes: shapeNotes(key).map(n => decorate(e, n)) };
  }
  // Open chords: the current chord only, since the next one shows as ghost rings.
  if (e.chordNotes) return { key: ['chord', e.name, S.key, S.scale, S.labels, showFingers()].join('-'), band: null, notes: e.chordNotes.map(n => decorate(e, n)) };
  // Triads/progressions: show every position the exercise visits, dimmed.
  const seen = new Map();
  events.forEach(ev => ev.notes.forEach(n => { const k = n.s + ':' + n.f; if (!seen.has(k)) seen.set(k, decorate(ev, n)); }));
  return { key: 'all-' + ex.id + S.key + S.scale + S.labels, band: null, notes: [...seen.values()] };
}

// ---- Neck view ----
// Which frets the neck should show for event i: null = full neck.
// Follow: the current shape (or chord block) plus the next two events when they
// are close, a fret of margin each side, at least 5 frets wide.
function viewWindow(i) {
  if (S.view === 'full') return null;
  if (S.view === 'range') return { a: S.rangeFrom, b: S.rangeTo, shade: true };
  const e = events[i];
  let fs;
  if (e.shape) fs = [shapeAt(e.shape).a, shapeAt(e.shape).b];
  else {  // triads/progressions: every note of the current chord block (same label)
    let lo = i, hi = i;
    while (lo > 0 && !events[lo - 1].shape && events[lo - 1].label === e.label) lo--;
    while (hi < events.length - 1 && !events[hi + 1].shape && events[hi + 1].label === e.label) hi++;
    fs = events.slice(lo, hi + 1).flatMap(ev => ev.notes.map(n => n.f));
  }
  let a = Math.min(...fs), b = Math.max(...fs);
  for (const k of [1, 2]) {
    const nx = events[(i + k) % events.length].notes.map(n => n.f);
    const na = Math.min(a, ...nx), nb = Math.max(b, ...nx);
    if (nb - na > 9) break;   // a big jump (e.g. loop back to the start): pan when it happens
    a = na; b = nb;
  }
  a -= 1; b += 1;
  while (b - a < 4) { a--; b++; }
  return { a: Math.max(0, a), b: Math.min(NECK_FRETS, b) };
}

// ---- Note map ----
// The toolbar's Notes switch: This shape (off) | Whole scale (scale) | All 12 (all).
// mapMode() is the map in use. Exercises that run the whole neck (wholeNeck) always show the key's
// notes everywhere, so for them off counts as scale and its button is hidden; the setting is kept.
const mapMode = () => S.noteMap === 'off' && ex.wholeNeck ? 'scale' : S.noteMap;
function syncMap() {
  const m = mapMode(), press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
  $('mapOff').hidden = !!ex.wholeNeck;
  $('restRow').hidden = m === 'off';   // nothing outside the shape to set
  press('mapOff', m === 'off'); press('mapScale', m === 'scale'); press('mapAll', m === 'all');
}
// Every fret on every string (Scale notes: only the key). Roles follow the event's
// root (the chord in I-IV-V); key membership and out-of-key labels follow the key.
// Spots the shape/background layer already draws are left out.
function mapNotes(e, taken) {
  const key = keyRoot(), scale = scaleSet(key, S.scale), out = [];
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= NECK_FRETS; f++) {
    if (taken.has(s + ':' + f)) continue;
    const p = pc(s, f), inKey = scale.has(p), n = { s, f };
    if (!inKey && mapMode() !== 'all') continue;
    // Blues: the map shows the blue note violet even under a triad exercise.
    out.push(inKey ? { ...decorate(SCALES[S.scale].blue ? { ...e, blue: true } : e, n), inKey }
      : { s, f, inKey, role: 'o', label: S.labels === 'n' ? nm(p) : keyDegree(p, key, S.scale) });
  }
  return out;
}

// ---- Find on neck ----
// The current query (not saved between visits). Highlights every matching fret.
let query = null;
let findOpen = false;   // the Find bar opens from the toolbar; closing it clears the highlights
function setFind(open) {
  findOpen = open;
  if (!open) { $('find').value = ''; runQuery(''); }
  syncUI();
  if (open) $('find').focus();
}
function renderQuery() {
  const out = $('findOut');
  if (!query) { fb.setQuery([]); out.textContent = ''; out.classList.remove('err'); return; }
  if (query.error) { fb.setQuery([]); out.textContent = query.error; out.classList.add('err'); return; }
  const notes = [], where = {};
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= NECK_FRETS; f++) {
    const p = pc(s, f);
    if (!query.pcs.has(p) || (query.strings && !query.strings.has(s)) || f < query.fmin || f > query.fmax) continue;
    const role = chordRole(p, query.roleRoot, query.minor, query.blue);
    const label = S.labels === 'n' ? query.name(p) : query.chord ? (roleLabel(role, query.minor) || query.degreeLabel(p)) : query.degreeLabel(p);
    notes.push({ s, f, role, label });
    (where[s] = where[s] || []).push(f);
  }
  fb.setQuery(notes);
  const STR = ['', 'e', 'B', 'G', 'D', 'A', 'E'];
  const list = [6, 5, 4, 3, 2, 1].filter(s => where[s]).map(s => `${STR[s]} ${where[s].join(', ')}`).join(' · ');
  out.classList.remove('err');
  out.textContent = notes.length ? `${query.describe}: ${notes.length} place${notes.length > 1 ? 's' : ''} · ${list}` : `${query.describe}: none in that range.`;
}
function runQuery(text) {
  text = text.trim();
  query = text ? parseQuery(text, keyRoot(), S.scale) : null;
  renderQuery();
}

function show(i) {
  if (i === shownIdx) return;
  shownIdx = i;
  const idx = Math.max(0, i), e = events[idx];
  const bg = backgroundFor(idx);
  if (bg.key !== shownBg) {
    shownBg = bg.key;
    fb.setBackground(bg.notes, mapMode() !== 'off');
    if (bg.band) fb.setBand(bg.band.a, bg.band.b, bg.band.label); else fb.setBand(null);
  }
  const mutes = muteSpots(e);
  fb.setMutes(mutes);
  const mapKey = [mapMode(), S.labels, S.key, S.scale, e.root, bg.key, e.mute ? e.label : ''].join('|');
  if (mapKey !== shownMap) {
    shownMap = mapKey;
    fb.setMap(mapMode() === 'off' ? [] : mapNotes(e, new Set([...bg.notes, ...mutes].map(n => n.s + ':' + n.f))), S.rest);
  }
  const live = i < 0 ? [] : e.notes.map(n => decorate(e, n));
  // Display > Upcoming notes: how many ghosts. The count-in always marks the note to start on.
  const ahead = +S.ahead, after = i < 0 ? [0, 1].slice(0, Math.max(1, ahead)) : [1, 2].slice(0, ahead);
  let ghosts = after.map(k => events[(idx + k) % events.length]).filter(Boolean).map(ev => ev.notes.map(n => decorate(ev, n)));
  // Strumming an open chord: the ghost is the whole next chord, with the fingers that stay or
  // slide tagged. Strings open in both chords need no ring.
  const to = e.chordNotes && nextChord(idx);
  if (to && i < 0) ghosts = [e.chordNotes.map(n => ({ ...decorate(e, n), tag: '' }))];
  else if (to && e.strum) ghosts = !ahead ? [] : [to.chordNotes.map(n => ({ ...decorate(to, n), tag: fingerMove(e.chordNotes, n) }))
    .filter(n => n.f || !e.chordNotes.some(x => x.s === n.s && !x.f))];
  fb.setLive(live, i);
  fb.setGhosts(ghosts);
  fb.setWindow(viewWindow(idx));
  // Now-playing panel
  const shownEv = i < 0 ? events[0] : e;
  const names = shownEv.notes.map(n => nm(pc(n.s, n.f)));
  $('nowNote').textContent = i < 0 ? 'Ready' : (shownEv.strum ? shownEv.name : shownEv.chord ? names.join(' ') : names[0]);
  const r = shownEv.notes.length === 1 ? roleOf(shownEv, shownEv.notes[0]) : 'chord';
  const roleEl = $('nowRole');
  roleEl.dataset.r = tone(r);
  roleEl.textContent = i < 0 ? '' : r === 'chord' ? 'Chord' :
    (roleName(r, shownEv.minor) || (isChordEx() && !shownEv.shape ? '' : 'Degree ' + keyDegree(pc(shownEv.notes[0].s, shownEv.notes[0].f), keyRoot(), S.scale)));
  const sh = shownEv.shape && shapeAt(shownEv.shape);
  $('nowLabel').textContent = shownEv.label || (sh ? `${sh.label} · frets ${sh.a}–${sh.b}` : ex.title);
  // Minor plays its relative major's shapes (pentatonic: the twin pentatonic's boxes): say
  // which, so the two keys bind together.
  const twin = sh && SCALES[S.scale === 'minor' && sh.family === 'pent' ? 'minpent' : S.scale].twin, tk = twin && (keyRoot() + twin[1]) % 12;
  const relNote = twin ? `Same shapes as ${tonicName(tk, twin[0])} ${SCALES[twin[0]].name}` : '';
  $('nowSource').textContent = sh ? [relNote, sh.source].filter(Boolean).join(' · ') : to ? `To ${to.name}: ${describeChange(e.chordNotes, to.chordNotes)}` : '';
  const after1 = events[(idx + 1) % events.length];
  const nx = to && e.strum ? to.name : after1.strum ? after1.name + ' chord' : after1.notes.map(n => nm(pc(n.s, n.f))).join(' ');
  $('nowNext').textContent = i < 0 ? (shownEv.strum ? shownEv.name : names.join(' ')) : nx;
}

function currentIndex(pos) {
  if (pos < 0) return -1;
  let lo = 0, hi = events.length - 1, ans = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (events[m].start <= pos) { ans = m; lo = m + 1; } else hi = m - 1; }
  return pos >= eng.total ? events.length - 1 : ans;
}

// ---- Transport ----
function start() {
  if (S.mode !== 'play') return;
  build(); applyEngine();
  hitMarks.clear(); hitIter = 0; lastFinal = -1;
  loops = 0; $('loops').textContent = '0';
  eng.start(events);
  running = true;
  $('play').textContent = 'Stop'; $('play').setAttribute('aria-pressed', 'true');
}
function stop() {
  eng.stop(); running = false;
  $('play').textContent = 'Play'; $('play').setAttribute('aria-pressed', 'false');
  shownIdx = null;
}
function applyEngine() {
  Object.assign(eng, { bpm: S.bpm, click: S.click, tone: S.tone, countIn: S.countIn, loop: S.loop });
  eng.setVolume(S.volume);
}
function step(d) {
  if (S.mode !== 'step') return;
  const from = events[stepIdx];
  do stepIdx = (stepIdx + d + events.length) % events.length;
  while (from.strum && events[stepIdx].strum && events[stepIdx].label === from.label && events[stepIdx] !== from);   // one step per strummed chord
  stepArmedAt = performance.now();   // listening: the next note needs a new pluck
  if (S.tone) { eng.ensure(); eng.unitBeats = S.nv === '4' ? 1 : 0.5; eng.playEvent(events[stepIdx], eng.now + 0.01); }
}
function setBpm(v) {
  S.bpm = Math.max(30, Math.min(200, Math.round(v)));
  eng.bpm = S.bpm; $('bpm').value = S.bpm; $('bpmVal').textContent = S.bpm; save();
}
function restartIfRunning() { if (running) { stop(); start(); } else build(); }

// ---- Listening ----
// The guitar through the interface. While listening, every place the held note sits is
// marked on the neck (that exact pitch: teal disc; other octaves: faint ring), green when
// it's the note asked for. Step mode moves on when you play the right note (a new pluck).
// Timed mode marks each note hit or miss on the tab. Not saved: press Listen each visit.
const ear = new Listener();
const LAG = 0.06;   // s from pluck to a stable reading (analysis block + 3-frame hold)
let listening = false, heardKey = '', lastFreshAt = 0, lastFreshPos = -Infinity, stepArmedAt = 0, quietUntil = 0;
let hitMarks = new Map(), hitIter = 0, lastFinal = -1;
const esc = s => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
// Does heard note m count for event e? Any note of a chord counts (one note at a time).
const matches = (m, e) => m != null && !!e && e.notes.some(n => { const x = midi(n.s, n.f); return S.listenOctave ? (x - m) % 12 === 0 : x === m; });

async function setListen(on) {
  ear.stop(); listening = false; heardKey = ''; fb.setHeard([]); $('heard').hidden = true;
  if (on) {
    eng.ensure();
    $('listenMsg').textContent = 'Starting…';
    try {
      await ear.start(eng.ctx, S.listenDevice);
      listening = true;
      $('listenMsg').textContent = `Listening to ${ear.label || 'the default input'}. Play a note: every place it sits lights up.`;
      fillDevices();
    } catch (err) {
      $('listenMsg').textContent = err.name === 'NotAllowedError' ? "The browser blocked the input. Allow the microphone for this page in the browser's site settings, then press Listen again."
        : err.name === 'NotFoundError' || err.name === 'OverconstrainedError' ? 'No input found. Plug in the interface (or pick another input) and press Listen again.'
        : `Couldn't start listening: ${err.message}`;
      document.querySelector('.listenOpts').open = true;
    }
  }
  hitMarks.clear(); syncUI();
}
// Inputs and outputs. The browser only names devices once the page may use the input
// (after Listen has been allowed), so before that the menus show just the defaults.
async function fillDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.deviceId && d.deviceId !== 'default');
  const opts = (kind, def) => `<option value="">${def}</option>` + all.filter(d => d.kind === kind)
    .map(d => `<option value="${esc(d.deviceId)}">${esc(d.label || (kind === 'audioinput' ? 'Input' : 'Output'))}</option>`).join('');
  const ins = all.filter(d => d.kind === 'audioinput'), outs = all.filter(d => d.kind === 'audiooutput');
  $('inDevice').innerHTML = opts('audioinput', 'Default input');
  $('inDevice').value = ins.some(d => d.deviceId === S.listenDevice) ? S.listenDevice : '';
  $('outDevice').innerHTML = opts('audiooutput', 'System default');
  $('outDevice').value = outs.some(d => d.deviceId === S.outDevice) ? S.outDevice : '';
  $('outRow').hidden = !Engine.canPickOutput;
  $('outNote').textContent = !Engine.canPickOutput ? "This browser plays through the Mac's Sound output (System Settings › Sound)."
    : !outs.length || !outs[0].label ? 'Press Listen once to name the outputs.' : '';
}
const outName = () => S.outDevice ? $('outDevice').selectedOptions[0]?.textContent || 'the chosen output' : 'the system default output';
function drawHeard(r, e) {
  const m = r.stable, match = matches(m, e), lbl = p => S.labels === 'n' ? nm(p) : keyDegree(p, keyRoot(), S.scale);
  const key = [m, match, S.key, S.labels].join('|');
  if (key === heardKey) return;
  heardKey = key;
  const chip = $('heard');
  chip.hidden = m == null;
  if (m == null) { fb.setHeard([]); return; }
  chip.classList.toggle('match', match);
  chip.innerHTML = `${nm(m % 12)}${Math.floor(m / 12) - 1}<small>${r.cents > 0 ? '+' : ''}${r.cents}¢</small>`;
  const spots = [];
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= NECK_FRETS; f++) {
    const x = midi(s, f);
    if ((x - m) % 12 === 0) spots.push({ s, f, exact: x === m, label: lbl(m % 12) });
  }
  fb.setHeard(spots, match);
}
// Timed mode: a note is a hit when its pitch is held during the note and was plucked no
// more than ~250 ms early; a note nobody hit by its end is a miss.
function scoreFrame(r) {
  const p = eng.position();
  if (!p) return;
  const posL = p.pos - LAG / eng.unitSec, early = Math.min(0.5, 0.25 / eng.unitSec);
  if (p.iter !== hitIter) {   // new loop: close out the last one, forget older ones
    for (let i = lastFinal + 1; i < events.length; i++) if (!events[i].strum && !hitMarks.has(`${hitIter}:${i}`)) hitMarks.set(`${hitIter}:${i}`, 'miss');
    for (const k of [...hitMarks.keys()]) if (+k.split(':')[0] < p.iter - 1) hitMarks.delete(k);
    hitIter = p.iter; lastFinal = -1;
  }
  if (posL < 0) return;
  for (let i = lastFinal + 1; i < events.length && events[i].start + events[i].units <= posL; i++) {
    if (!events[i].strum && !hitMarks.has(`${hitIter}:${i}`)) hitMarks.set(`${hitIter}:${i}`, 'miss');
    lastFinal = i;
  }
  if (r.stable == null) return;
  const iL = currentIndex(posL);
  for (const i of [iL, iL + 1]) {
    const e = events[i], k = `${hitIter}:${i}`;
    if (!e || e.strum || hitMarks.get(k) === 'hit') continue;   // strums: several notes at once, not scored
    const inWin = x => x >= e.start - early && x < e.start + e.units;
    if (inWin(posL) && inWin(lastFreshPos) && matches(r.stable, e)) { hitMarks.set(k, 'hit'); break; }
  }
}
function hitScore() {
  let hit = 0, done = 0;
  for (let i = 0; i < events.length; i++) { const v = hitMarks.get(`${hitIter}:${i}`); if (v) { done++; if (v === 'hit') hit++; } }
  return done ? ` · ${hit}/${done} hit` : '';
}
function listenFrame(idx) {
  const r = ear.read(S.listenSens);
  if (!r) return;
  const now = performance.now();
  $('listen').style.setProperty('--lvl', Math.min(1, r.level * 10).toFixed(2));
  if (r.fresh) {
    lastFreshAt = now;
    const p = running && eng.position();
    lastFreshPos = p ? p.pos - LAG / eng.unitSec : -Infinity;
  }
  drawHeard(r, events[Math.max(0, idx)]);
  if (now < quietUntil) return;
  if (S.mode === 'step' && r.stable != null && lastFreshAt > stepArmedAt && matches(r.stable, events[stepIdx])) {
    step(1);
    if (S.tone) quietUntil = performance.now() + 700;   // don't hear the reference tone through a mic as your note
  } else if (S.mode === 'play' && running) scoreFrame(r);
}

// ---- Animation loop ----
const beatEls = [...document.querySelectorAll('.beats i')];
// Canvas can't parse light-dark(), so resolve each variable through a hidden element's computed color.
const probe = document.createElement('i');
probe.style.display = 'none';
document.body.append(probe);
function css(name) { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; }
let colors = {}, ink = '', muted = '', line = '';
function readColors() {
  const ROLE_VAR = { r: '--root', t: '--third', f: '--fifth', b: '--blue', o: '--pearl' };
  colors = {};
  for (const [k, v] of Object.entries(ROLE_VAR)) { colors[k] = css(v); colors[k + 'Ink'] = css(v + '-ink'); }
  ink = css('--ink'); muted = css('--mut'); line = css('--line');
}
// Theme: data-theme (auto | light | dark) and data-palette on <html> pick the CSS variables
// (styles.css); js/theme.js sets them before the first paint.
function applyTheme() {
  const d = document.documentElement;
  if (d.dataset.theme === S.theme && d.dataset.palette === S.palette && ink) return;
  d.dataset.theme = S.theme; d.dataset.palette = S.palette;
  readColors();
}
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);

// ---- Quiz ----
// Third mode next to Timed/Step. The exercise pauses and the neck is cleared (no shape,
// ghosts or note map, which would give answers away). Scope: View Range = those frets,
// otherwise the whole neck; String = all or one. Answer timing uses performance.now():
// there's no musical timing in the quiz, so it doesn't need the audio clock.
let quizStats = loadStats(), q = null, qStart = 0, qLast = 0, qLock = false, qTimer = 0, pending = null, pendingTimer = 0;
const session = { right: 0, total: 0, streak: 0, best: 0, ms: 0 };
const STR_NAME = ['', 'high e', 'B', 'G', 'D', 'A', 'low E'];
const quizKind = () => S.labels === 'n' ? 'n' : 'd';
const quizScope = () => S.view === 'range' ? [S.rangeFrom, S.rangeTo] : [0, NECK_FRETS];
// Quiz note names: spelled for the key when the quiz is In key, otherwise the key's plain sharps or flats.
const quizName = p => S.quizNotes === 'key' ? nm(p) : plainName(p, keyRoot(), S.scale);
const askLabel = p => S.labels === 'n' ? quizName(p) : keyDegree(p, keyRoot(), S.scale);
const heatColor = w => w < 0.2 ? '#3a9a5b' : w < 0.45 ? '#9bb04a' : w < 0.7 ? '#e0a526' : '#d9412b';

function enterQuiz() {
  fb.setBand(null); fb.setMutes([]); fb.setBackground([]); fb.setGhosts([]); fb.setLive([]); fb.setMap([]); fb.setQuery([]);
  newQuestion();
}
function exitQuiz() {
  clearTimeout(qTimer); clearTimeout(pendingTimer); q = null; pending = null;
  fb.setQuiz([]); $('neck').classList.remove('picking');
  shownIdx = null; shownBg = null; shownMap = null;
  renderQuery();
}
function newQuestion() {
  clearTimeout(qTimer); clearTimeout(pendingTimer); qLock = false; pending = null;
  const [fmin, fmax] = quizScope();
  const pool = quizSpots({ string: S.quizString, fmin, fmax, notes: S.quizNotes, key: keyRoot(), scale: S.scale });
  q = nextQuestion({ type: S.quizType, pool, stats: quizStats, kind: quizKind(), last: q && q.key });
  qStart = qLast = performance.now();
  drawQuiz();
}
function quizWindow() {
  if (S.view === 'range') return { a: S.rangeFrom, b: S.rangeTo, shade: true };
  if (S.view === 'follow' && q && q.type === 'name') return { a: Math.max(0, q.f - 3), b: Math.min(NECK_FRETS, q.f + 3) };
  return null;
}
function score(ok, ms) {
  session.total++; session.ms += ms;
  if (ok) { session.right++; session.streak++; session.best = Math.max(session.best, session.streak); } else session.streak = 0;
}
function drawQuiz() {
  const marks = [];
  if (S.quizHeat) {
    const [fmin, fmax] = quizScope();
    for (let s = 1; s <= 6; s++) for (let f = fmin; f <= fmax; f++) {
      if (q && q.type === 'name' && q.s === s && q.f === f) continue;
      const w = weakness(quizStats, quizKind(), s, f);
      marks.push({ s, f, state: 'heat', color: w == null ? null : heatColor(w) });
    }
  }
  let big = '?', prompt = '', hint = '';
  if (!q) { big = '–'; prompt = 'No notes in this range'; hint = 'Widen the Range, pick another string, or change Notes.'; }
  else if (q.type === 'name') {
    marks.push(q.result ? { s: q.s, f: q.f, state: q.result, label: askLabel(q.p) } : { s: q.s, f: q.f, state: 'ask' });
    prompt = S.labels === 'n' ? 'What note is this?' : `What degree of ${keyTitle()} is this?`;
    if (q.result === 'right') { big = askLabel(q.p); hint = `Right · ${(q.ms / 1000).toFixed(1)} s`; }
    else if (q.result === 'wrong') { big = askLabel(q.p); hint = `It's ${askLabel(q.p)}, you said ${q.said}. Space for the next one.`; }
    else if (pending) { big = pending.text + '…'; hint = 'Add # or b, or wait'; }
    else hint = S.labels === 'n' ? 'Type the letter (then # or b) or click a button' : 'Type the degree (b3, #4, 5…) or click a button';
  } else {
    q.targets.forEach(t => {
      if (q.found.has(t.s + ':' + t.f)) marks.push({ ...t, state: 'right', label: askLabel(q.p) });
      else if (q.done) marks.push({ ...t, state: 'missed', label: askLabel(q.p) });
    });
    q.wrong.forEach(w => marks.push({ ...w, state: 'wrong', label: askLabel(pc(w.s, w.f)) }));
    big = askLabel(q.p);
    prompt = `Find every ${askLabel(q.p)} on the ${STR_NAME[q.s]} string`;
    hint = q.done ? (q.revealed ? `Here they are: ${q.targets.length}. Space for the next one.` : q.wrong.length ? `All found, ${q.wrong.length} wrong click${q.wrong.length > 1 ? 's' : ''}.` : 'All found!')
      : `${q.found.size} of ${q.targets.length} found · click the frets` + (S.view === 'full' ? ' (Range or Follow view gives bigger targets)' : '');
  }
  fb.setQuiz(marks, q && q.type === 'find' ? q.s : null);
  fb.setWindow(quizWindow());
  $('neck').classList.toggle('picking', !!q && q.type === 'find' && !q.done);
  $('nowNote').textContent = big;
  $('nowRole').textContent = '';
  $('nowLabel').textContent = prompt;
  $('nowSource').textContent = hint;
  const acc = session.total ? Math.round(100 * session.right / session.total) + '%' : '–';
  $('beatTag').textContent = `Streak ${session.streak} (best ${session.best}) · ${session.right}/${session.total} · ${acc}` +
    (session.total ? ` · ${(session.ms / session.total / 1000).toFixed(1)} s` : '');
  $('qShow').hidden = !q || q.type !== 'find';
  $('qShow').disabled = !q || q.type !== 'find' || !!q.done;
  $('qButtons').hidden = !q || q.type !== 'name';
}
// Name the note: val is a pitch class (Note names) or semitones above the key (Degrees).
function answerName(val, at = performance.now()) {
  if (!q || q.type !== 'name' || qLock) return;
  clearTimeout(pendingTimer); pending = null;
  const ms = at - qStart;
  const want = S.labels === 'n' ? q.p : (q.p - keyRoot() + 12) % 12;
  const ok = val === want;
  record(quizStats, quizKind(), q.s, q.f, ok, ms); saveStats(quizStats);
  score(ok, ms);
  Object.assign(q, { result: ok ? 'right' : 'wrong', ms, said: S.labels === 'n' ? quizName(val) : DEGREE_ANSWERS[val] });
  qLock = true; drawQuiz();
  if (ok) qTimer = setTimeout(newQuestion, 900);
}
function finishFind(revealed) {
  q.done = true; q.revealed = revealed; qLock = true;
  q.targets.forEach(t => { if (!q.found.has(t.s + ':' + t.f)) record(quizStats, quizKind(), t.s, t.f, false, 8000); });
  saveStats(quizStats);
  const ok = !revealed && !q.wrong.length;
  score(ok, performance.now() - qStart);
  drawQuiz();
  if (ok) qTimer = setTimeout(newQuestion, 1200);
}
function quizClick(e) {
  if (S.mode !== 'quiz' || !q || q.type !== 'find' || qLock) return;
  const hit = fb.fretAt(e.clientX, e.clientY);
  if (!hit) return;
  const k = hit.s + ':' + hit.f, now = performance.now();
  if (q.found.has(k) || q.wrong.some(w => w.s === hit.s && w.f === hit.f)) return;
  if (q.targets.some(t => t.s === hit.s && t.f === hit.f)) { q.found.add(k); record(quizStats, quizKind(), hit.s, hit.f, true, now - qLast); qLast = now; }
  else { q.wrong.push(hit); record(quizStats, quizKind(), hit.s, hit.f, false, now - qLast); }
  saveStats(quizStats);
  if (q.found.size === q.targets.length) finishFind(false); else drawQuiz();
}
function submitPending() {
  if (!pending) return;
  const v = noteFromText(pending.text), at = pending.at; pending = null; clearTimeout(pendingTimer);
  if (v != null) answerName(v, at); else drawQuiz();
}
// Keys in Quiz mode. Returns true if handled.
function quizKey(e) {
  const k = e.key;
  if (k === ' ' || k === 'Enter') { e.preventDefault(); if (pending) submitPending(); else if (qLock || !q) newQuestion(); return true; }
  if (!q || q.type !== 'name' || qLock) return false;
  if (S.labels === 'n') {
    if (pending && (k === '#' || (k === 'b' && pending.text.length === 1))) { pending.text += k; submitPending(); return true; }
    if (/^[a-g]$/i.test(k)) {
      clearTimeout(pendingTimer);
      pending = { text: k.toUpperCase(), at: performance.now() };   // time the keypress, not the wait
      pendingTimer = setTimeout(submitPending, 700);
      drawQuiz(); return true;
    }
  } else {
    if (k === 'b' || k === '#') { pending = { mod: k, text: k }; drawQuiz(); return true; }
    if (/^[1-7]$/.test(k)) {
      const label = (pending && pending.mod ? pending.mod : '') + k; pending = null;
      const v = DEGREE_ANSWERS.indexOf(label);
      if (v >= 0) answerName(v); else { $('nowSource').textContent = `There's no ${label} here: use b2 b3 #4 b6 b7`; }
      return true;
    }
  }
  return false;
}
function fillAnswers() {
  const labels = S.labels === 'n' ? [...Array(12).keys()].map(quizName) : DEGREE_ANSWERS;
  $('qButtons').innerHTML = labels.map((l, i) => `<button data-v="${i}">${l}</button>`).join('');
}

let lastFrame = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, ts - (lastFrame || ts)); lastFrame = ts;
  if (S.mode === 'quiz') { fb.tick(dt); return; }
  let pos = 0, idx = 0;
  if (running) {
    for (const m of eng.takeMarks()) {
      loops = m.iter; $('loops').textContent = loops;
      if (S.ladder && loops % S.ladEvery === 0 && S.bpm < S.ladMax) setBpm(Math.min(S.ladMax, S.bpm + S.ladStep));
    }
    if (!eng.playing && eng.now > (eng.endTime ?? 0) + 0.3) stop();
    const p = eng.position();
    pos = p ? p.pos : (S.countIn ? -4 * eng.upb : 0);
    idx = currentIndex(pos);
  } else {
    const target = events[stepIdx].start;
    stepPos += (target - stepPos) * 0.25;
    if (Math.abs(target - stepPos) > eng.total / 2) stepPos = target; // wrap jump
    pos = stepPos; idx = stepIdx;
  }
  show(idx);
  if (listening) listenFrame(idx);
  fb.tick(dt);
  // beat lights
  const upb = eng.upb, b = Math.floor(pos / upb), beat = ((b % 4) + 4) % 4;
  beatEls.forEach((el, k) => { el.classList.toggle('on', running && k === beat); el.classList.toggle('one', k === 0); });
  $('beatTag').textContent = !running ? (S.mode === 'step' ? (listening ? 'Step mode · play the note' : 'Step mode') : 'Ready')
    : pos < 0 ? 'Count-in' : 'Bar ' + (Math.floor(b / 4) + 1) + (listening ? hitScore() : '');
  tab.draw({ events, pos, loopTicks: S.loop || !running ? eng.loopTicks : 0, upb, roleOf: (e, n) => tone(roleOf(e, n)), colors, ink, muted, line, current: idx,
    marks: listening && running ? hitMarks : null, iter: hitIter });
}

// ---- Controls ----
function fillSelects() {
  $('scale').innerHTML = Object.entries(SCALES).map(([k, sc]) => `<option value="${k}">${sc.label}</option>`).join('');
  $('key').innerHTML = Object.keys(tonics(S.scale)).map(k => `<option value="${k}">${k}</option>`).join('');
  const groups = [...new Set(EXS.map(x => x.group))];
  $('exercise').innerHTML = groups.map(g => `<optgroup label="${g}">` +
    EXS.filter(x => x.group === g).map(x => `<option value="${x.id}">${x.title}</option>`).join('') + '</optgroup>').join('');
}
const CHECKS = ['click', 'tone', 'countIn', 'loop', 'ladder', 'tabStrip', 'band', 'inlays', 'sideDots', 'swapMarks'];   // checkbox id = setting
function syncUI() {
  $('key').value = S.key; $('scale').value = S.scale; $('exercise').value = S.ex;
  setBpm(S.bpm);
  CHECKS.forEach(k => $(k).checked = S[k]);
  fb.setMarkers({ inlays: S.inlays, side: S.sideDots, band: S.band, swap: S.swapMarks });
  applyTheme();
  document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(S[b.dataset.set] === b.dataset.v)));
  $('tab').hidden = !S.tabStrip;
  if (query && !query.error && S.mode !== 'quiz') renderQuery();   // labels follow Note names / Degrees
  $('volume').value = S.volume;
  $('ladStep').value = S.ladStep; $('ladEvery').value = S.ladEvery; $('ladMax').value = S.ladMax;
  const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
  press('nv8', S.nv === '8'); press('nv4', S.nv === '4');
  syncLabels();
  press('modePlay', S.mode === 'play'); press('modeStep', S.mode === 'step'); press('modeQuiz', S.mode === 'quiz');
  const quiz = S.mode === 'quiz';
  document.querySelector('.stage').classList.toggle('quiz', quiz);
  $('quizBar').hidden = $('quizAnswers').hidden = !quiz;
  press('qtName', S.quizType === 'name'); press('qtFind', S.quizType === 'find');
  document.querySelectorAll('[data-qn]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.qn === S.quizNotes)));
  document.querySelectorAll('[data-qs]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.qs === S.quizString)));
  $('quizHeat').checked = S.quizHeat;
  $('listen').setAttribute('aria-pressed', String(listening));
  $('anyOct').checked = S.listenOctave; $('sens').value = S.listenSens;
  fillAnswers();
  press('viewFull', S.view === 'full'); press('viewFollow', S.view === 'follow'); press('viewRange', S.view === 'range');
  $('rangeFrom').value = S.rangeFrom; $('rangeTo').value = S.rangeTo;
  $('rangeWrap').hidden = S.view !== 'range';
  syncMap();
  // Each mode shows only the controls it uses: Play in Timed, the step arrows in Step, quiz controls in Quiz.
  $('transport').hidden = quiz;
  $('play').hidden = S.mode !== 'play';
  $('prev').hidden = $('next').hidden = S.mode !== 'step';
  $('loopsWrap').hidden = !S.loop;
  $('findToggle').setAttribute('aria-expanded', String(findOpen));
  $('findBar').hidden = !findOpen;
}
const set = (k, v, rebuild) => {
  S[k] = v; save(); syncUI(); if (rebuild) restartIfRunning(); else applyEngine(); shownIdx = null; shownBg = null; shownMap = null;
  if (S.mode === 'quiz' && k !== 'mode') ['inlays', 'sideDots', 'swapMarks', 'quizHeat', 'theme', 'palette'].includes(k) ? drawQuiz() : newQuestion();
};
function setMode(m) {
  if (m === S.mode) return;
  const wasQuiz = S.mode === 'quiz';
  if (running) stop();
  if (m === 'quiz' && listening) setListen(false);   // listening isn't part of the quiz yet
  set('mode', m);
  if (m === 'quiz') enterQuiz();
  else if (wasQuiz) exitQuiz();
  if (m === 'step') stepPos = events[stepIdx].start;
}

// An exercise the new key or scale doesn't have: the first in the same group (open chords), or the
// first of all. The whole-neck ones keep their ids in every key and scale.
const keepExercise = () => { if (!EXS.some(x => x.id === S.ex)) S.ex = (EXS.find(x => x.group === ex.group) || EXS[0]).id; };
// Key / scale: rebuild the catalog (same exercise ids), re-run any Find query against it.
// Changing the scale keeps the tonic: E major -> E minor.
$('key').addEventListener('change', e => {
  S.key = e.target.value; EXS = exercisesFor(keyRoot(), S.scale); fillSelects(); keepExercise();
  set('key', S.key, true);
  if (query) runQuery($('find').value);
});
$('scale').addEventListener('change', e => {
  const tonic = keyRoot();
  S.scale = e.target.value; S.key = tonicName(tonic, S.scale); EXS = exercisesFor(tonic, S.scale); fillSelects();
  keepExercise();   // e.g. a major shape -> the first box
  set('scale', S.scale, true);
  if (query) runQuery($('find').value);
});
$('exercise').addEventListener('change', e => set('ex', e.target.value, true));
$('pattern').addEventListener('change', e => set(ex.menu, e.target.value, true));
$('play').addEventListener('click', () => running ? stop() : start());
$('modePlay').addEventListener('click', () => setMode('play'));
$('modeStep').addEventListener('click', () => setMode('step'));
$('modeQuiz').addEventListener('click', () => setMode('quiz'));
$('qtName').addEventListener('click', () => set('quizType', 'name'));
$('qtFind').addEventListener('click', () => set('quizType', 'find'));
document.querySelectorAll('[data-qn]').forEach(b => b.addEventListener('click', () => set('quizNotes', b.dataset.qn)));
document.querySelectorAll('[data-qs]').forEach(b => b.addEventListener('click', () => set('quizString', +b.dataset.qs)));
$('quizHeat').addEventListener('change', e => set('quizHeat', e.target.checked));
$('quizReset').addEventListener('click', () => {
  if (!confirm('Reset all quiz stats? Your weak-spot history will be cleared.')) return;
  quizStats = {}; saveStats(quizStats); Object.assign(session, { right: 0, total: 0, streak: 0, best: 0, ms: 0 }); drawQuiz();
});
$('qButtons').addEventListener('click', e => { const b = e.target.closest('button'); if (b) answerName(+b.dataset.v); });
$('qShow').addEventListener('click', () => { if (q && q.type === 'find' && !q.done) finishFind(true); });
$('qNext').addEventListener('click', () => newQuestion());
fb.svg.addEventListener('click', quizClick);
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('bpm').addEventListener('input', e => setBpm(+e.target.value));
$('slower').addEventListener('click', () => setBpm(S.bpm - 2));
$('faster').addEventListener('click', () => setBpm(S.bpm + 2));
$('nv8').addEventListener('click', () => set('nv', '8', true));
$('nv4').addEventListener('click', () => set('nv', '4', true));
// Names / Degrees / Fingers. Fingers stays remembered while an exercise without fingerings is on.
const setLabels = l => { if (ex.fingers) S.fingers = false; set('labels', l); };
$('lblN').addEventListener('click', () => setLabels('n'));
$('lblF').addEventListener('click', () => set('fingers', true));
$('viewFull').addEventListener('click', () => set('view', 'full'));
$('viewFollow').addEventListener('click', () => set('view', 'follow'));
$('viewRange').addEventListener('click', () => set('view', 'range'));
$('mapOff').addEventListener('click', () => set('noteMap', 'off'));
$('mapScale').addEventListener('click', () => set('noteMap', 'scale'));
$('mapAll').addEventListener('click', () => set('noteMap', 'all'));
// Range: at least 4 frets, kept on the neck.
['rangeFrom', 'rangeTo'].forEach(k => $(k).addEventListener('change', () => {
  let a = parseInt($('rangeFrom').value, 10), b = parseInt($('rangeTo').value, 10);
  if (isNaN(a) || isNaN(b)) return syncUI();
  a = Math.max(0, Math.min(NECK_FRETS - 3, a));
  b = Math.max(0, Math.min(NECK_FRETS, b));
  if (b - a < 3) { if (k === 'rangeFrom') b = Math.min(NECK_FRETS, a + 3); else a = Math.max(0, b - 3); b = Math.max(b, a + 3); }
  S.rangeFrom = a; S.rangeTo = b; save(); syncUI(); shownIdx = null;
  if (S.mode === 'quiz') newQuestion();
}));
$('lblD').addEventListener('click', () => setLabels('d'));
CHECKS.forEach(k => $(k).addEventListener('change', e => set(k, e.target.checked)));
document.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => set(b.dataset.set, b.dataset.v)));   // Display menu choices
$('volume').addEventListener('input', e => { S.volume = +e.target.value; eng.setVolume(S.volume); save(); });
['ladStep', 'ladEvery', 'ladMax'].forEach(k => $(k).addEventListener('change', e => {
  const v = parseInt(e.target.value, 10); if (v > 0) { S[k] = v; save(); } else syncUI();
}));

document.addEventListener('keydown', e => {
  const t = e.target, tag = t.tagName;
  if (tag === 'SELECT' || (tag === 'INPUT' && t.type !== 'checkbox' && t.type !== 'range')) return;
  if (S.mode === 'quiz') { quizKey(e); return; }
  if (e.key === ' ') { e.preventDefault(); S.mode === 'step' ? step(1) : (running ? stop() : start()); }
  else if (e.key === 'ArrowRight' && tag !== 'INPUT') { e.preventDefault(); step(1); }
  else if (e.key === 'ArrowLeft' && tag !== 'INPUT') { e.preventDefault(); step(-1); }
  else if (e.key === 'ArrowUp' && tag !== 'INPUT') { e.preventDefault(); setBpm(S.bpm + 2); }
  else if (e.key === 'ArrowDown' && tag !== 'INPUT') { e.preventDefault(); setBpm(S.bpm - 2); }
  else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey) set('click', !S.click);   // metronome on/off
});

$('findGo').addEventListener('click', () => runQuery($('find').value));
$('findClear').addEventListener('click', () => { $('find').value = ''; runQuery(''); });
$('find').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); runQuery($('find').value); }
  else if (e.key === 'Escape') { if ($('find').value) { $('find').value = ''; runQuery(''); } else { setFind(false); $('findToggle').focus(); } }
});
$('findToggle').addEventListener('click', () => setFind(!findOpen));
$('listen').addEventListener('click', () => setListen(!listening));
$('inDevice').addEventListener('change', e => { S.listenDevice = e.target.value; save(); if (listening) setListen(true); });
$('sens').addEventListener('input', e => { S.listenSens = +e.target.value; save(); });
$('outDevice').addEventListener('change', async e => {
  S.outDevice = e.target.value; save();
  try { await eng.setSink(S.outDevice); $('listenMsg').textContent = `Sound goes to ${outName()}.`; }
  catch (err) { S.outDevice = ''; save(); await eng.setSink('').catch(() => {}); fillDevices(); $('listenMsg').textContent = "That output isn't available, so sound goes to the system default."; }
});
$('testSound').addEventListener('click', () => { eng.testSound(); $('listenMsg').textContent = `Test sound: a click, then an E, through ${outName()} at volume ${Math.round(S.volume * 100)}%.`; });
navigator.mediaDevices?.addEventListener?.('devicechange', fillDevices);
$('anyOct').addEventListener('change', e => { S.listenOctave = e.target.checked; save(); heardKey = ''; });
// Popovers (Display, keyboard help): close on a click elsewhere or Escape.
const pops = [...document.querySelectorAll('details.pop')];
document.addEventListener('click', e => pops.forEach(p => { if (p.open && !p.contains(e.target)) p.open = false; }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') pops.forEach(p => { if (p.open) { p.open = false; p.querySelector('summary').focus(); } }); });
document.querySelectorAll('.chips button').forEach(b => b.addEventListener('click', () => { $('find').value = b.dataset.q; runQuery(b.dataset.q); }));

fillSelects();
eng.sinkId = S.outDevice;   // applied when the audio starts (first Play / Test sound)
fillDevices();
$('rangeFrom').max = $('rangeTo').max = NECK_FRETS;
build();
syncUI();
if (S.mode === 'quiz') enterQuiz();
requestAnimationFrame(frame);
