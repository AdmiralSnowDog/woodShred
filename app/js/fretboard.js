// SVG fretboard. Layers, bottom to top: shape band, neck, note map, background
// (shape) notes, query highlights, quiz marks, range shade, pinned string names,
// ghost rings (the next notes), live notes.
// Visibility ranking, most to least: live > ghosts > query highlights > shape notes >
// map key notes > map notes outside the key. Keep it that way when restyling.
// The whole neck is always drawn; the view (Full / Follow / Range) only moves the
// viewBox, so panning never redraws notes.
export const NECK_FRETS = 22;           // change to 24 for a 24-fret neck
const FRETS = NECK_FRETS, L = 70, W = 56, T = 44, G = 30, R = 16;
const WIDTH = L + FRETS * W + R, HEIGHT = T + 5 * G + 42;
const PIN = 30;                          // room kept clear for the pinned string names
export const ROLE_COLOR = { r: 'var(--root)', t: 'var(--third)', f: 'var(--fifth)', b: 'var(--blue)', o: 'var(--pearl)' };
// Text on each role colour, and the neck's own colours: CSS variables set per palette (styles.css).
const ROLE_TEXT = { r: 'var(--root-ink)', t: 'var(--third-ink)', f: 'var(--fifth-ink)', b: 'var(--blue-ink)', o: 'var(--pearl-ink)' };

const X = f => f === 0 ? L - 28 : L + (f - 0.5) * W;
const Y = s => T + (s - 1) * G;
const fretLeft = f => f <= 0 ? 0 : L + (f - 1) * W;   // left edge of fret f's space
// Side dots run along the top edge and fret numbers along the bottom; setMarkers can swap them.
// The shape band and its name mirror along, so the name stays next to the side dots.
const EDGE = { dots: [T - 18, T + 5 * G + 18], nums: [HEIGHT - 10, 20], band: [4, 22], name: [18, HEIGHT - 7] };
const fretRight = f => L + f * W;

// Plain marks: --on-wood on the wood, the page's ink at the open strings (which sit on the panel).
const onNeck = f => f === 0 ? 'currentColor' : 'var(--on-wood)';

// Note map strength: [other degrees, root/3rd/5th].
const MAP_LEVEL = { faint: [.32, .48], medium: [.42, .62], bright: [.54, .76] };

const DOTS = [3, 5, 7, 9, 15, 17, 19, 21].filter(f => f <= FRETS);
const DOUBLE = [12, 24].filter(f => f <= FRETS);
const BOLD = new Set([0, ...DOTS, ...DOUBLE]);

export class Fretboard {
  constructor(el) {
    this.el = el;
    let o = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" class="neck" role="img" aria-label="Guitar neck, frets 0 to ${FRETS}">`;
    o += `<g class="band"></g>`;
    o += `<rect x="${L}" y="${T - 12}" width="${FRETS * W}" height="${5 * G + 24}" rx="4" fill="var(--wood)"/>`;
    // Inlays: position dots on the face of the neck (toggle: setMarkers).
    o += `<g class="inlays">`;
    DOTS.forEach(f => o += `<circle cx="${X(f)}" cy="${T + 2 * G + G / 2}" r="6.5" fill="var(--inlay)" opacity=".55"/>`);
    DOUBLE.forEach(f => [1.5, 3.5].forEach(k => o += `<circle cx="${X(f)}" cy="${T + k * G}" r="6.5" fill="var(--inlay)" opacity=".55"/>`));
    o += `</g>`;
    // Side dots: small dots along the top edge, above the high e string. (A real guitar
    // has them on the edge facing the player, the low E side: the bottom here, as when swapped.)
    o += `<g class="sidedots">`;
    DOTS.forEach(f => o += `<circle cx="${X(f)}" cy="${T - 18}" r="2.6" fill="currentColor" opacity=".6"/>`);
    DOUBLE.forEach(f => [-5, 5].forEach(d => o += `<circle cx="${X(f) + d}" cy="${T - 18}" r="2.6" fill="currentColor" opacity=".6"/>`));
    o += `</g>`;
    for (let i = 0; i <= FRETS; i++) {
      const x = L + i * W;
      o += `<line x1="${x}" x2="${x}" y1="${T - 12}" y2="${T + 5 * G + 12}" stroke="${i ? 'var(--fret)' : 'var(--nut)'}" stroke-width="${i ? 2.4 : 7}"/>`;
    }
    for (let s = 1; s <= 6; s++)
      o += `<line x1="${L - 44}" x2="${L + FRETS * W}" y1="${Y(s)}" y2="${Y(s)}" stroke="var(--string)" stroke-width="${0.9 + s * 0.32}"/>`;
    for (let f = 0; f <= FRETS; f++)
      o += `<text class="fretNo" x="${X(f)}" y="${EDGE.nums[0]}" text-anchor="middle" font-size="12.5" fill="currentColor" opacity="${BOLD.has(f) ? .9 : .45}">${f}</text>`;
    o += `<g class="map"></g><g class="bg"></g><g class="query"></g><g class="quiz"></g><g class="mute"></g><g class="shade"></g>`;
    // String names stay on the left edge of the view while the neck pans under them.
    o += `<g class="pin"><rect x="0" y="${T - 16}" width="${PIN - 4}" height="${5 * G + 32}" fill="var(--panel)" opacity=".92"/>` +
      ['e', 'B', 'G', 'D', 'A', 'E'].map((n, i) => `<text x="10" y="${Y(i + 1) + 4}" font-size="12" fill="currentColor" opacity=".6">${n}</text>`).join('') + `</g>`;
    o += `<g class="ghost"></g><g class="heard"></g><g class="live"></g></svg>`;
    el.innerHTML = o;
    this.svg = el.querySelector('svg');
    for (const k of ['band', 'inlays', 'sidedots', 'map', 'bg', 'query', 'quiz', 'mute', 'shade', 'pin', 'ghost', 'heard', 'live']) this[k] = el.querySelector('.' + k);

    // View state: current and target viewBox x/width, in SVG units.
    this.swap = 0;   // 1 = fret numbers on top, side dots below (setMarkers)
    this.vx = 0; this.vw = WIDTH; this.win = null; this.snapNext = true;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.aspect = 0;
    new ResizeObserver(() => { const r = this.svg.getBoundingClientRect(); this.aspect = r.height ? r.width / r.height : 0; })
      .observe(this.svg);
  }

  // View: null = full neck. Otherwise {a, b, shade}: frets a..b must be visible.
  // Extra width (when the screen is wider than the window) shows neighbouring frets;
  // with shade, frets outside a..b are dimmed.
  setWindow(win, snap = false) {
    const zoom = !!win;
    if (zoom !== this.el.classList.contains('zoom')) { this.el.classList.toggle('zoom', zoom); snap = true; }
    this.win = win;
    if (snap) this.snapNext = true;
    this.shade.innerHTML = win && win.shade ?
      (win.a > 0 ? `<rect x="0" y="0" width="${fretLeft(win.a)}" height="${HEIGHT}" fill="var(--panel)" opacity=".7"/>` : '') +
      (win.b < FRETS ? `<rect x="${fretRight(win.b)}" y="0" width="${WIDTH - fretRight(win.b)}" height="${HEIGHT}" fill="var(--panel)" opacity=".7"/>` : '')
      : '';
  }

  target() {
    if (!this.win || !this.aspect) return [0, WIDTH];
    const x1 = this.win.a <= 0 ? 0 : fretLeft(this.win.a) - PIN, x2 = Math.min(WIDTH, fretRight(this.win.b) + 10);
    const w = Math.min(WIDTH, Math.max(x2 - x1, HEIGHT * this.aspect));
    const x = Math.max(0, Math.min(WIDTH - w, (x1 + x2) / 2 - w / 2));
    return [x, w];
  }

  // Called every animation frame. Glides the viewBox toward the target
  // (about a quarter second), or jumps there when reduced motion is on.
  tick(dt) {
    const [tx, tw] = this.target();
    const k = this.snapNext || this.reduced.matches ? 1 : 1 - Math.exp(-dt / 80);
    this.snapNext = false;
    let vx = this.vx + (tx - this.vx) * k, vw = this.vw + (tw - this.vw) * k;
    if (Math.abs(tx - vx) < 0.3 && Math.abs(tw - vw) < 0.3) { vx = tx; vw = tw; }
    if (vx === this.vx && vw === this.vw && this.drawn) return;
    this.vx = vx; this.vw = vw; this.drawn = true;
    this.svg.setAttribute('viewBox', `${vx.toFixed(2)} 0 ${vw.toFixed(2)} ${HEIGHT}`);
    this.pin.setAttribute('transform', `translate(${vx.toFixed(2)} 0)`);
  }

  // Show or hide the inlay dots on the neck face, the side dots and the shape band; swap puts
  // the fret numbers along the top edge and the side dots along the bottom.
  setMarkers({ inlays, side, band, swap }) {
    this.inlays.style.display = inlays ? '' : 'none';
    this.sidedots.style.display = side ? '' : 'none';
    this.band.style.display = band ? '' : 'none';
    const k = +!!swap;
    if (k === this.swap) return;
    this.swap = k;
    this.sidedots.querySelectorAll('circle').forEach(c => c.setAttribute('cy', EDGE.dots[k]));
    this.svg.querySelectorAll('.fretNo').forEach(t => t.setAttribute('y', EDGE.nums[k]));
  }

  setBand(a, b, text) {
    if (a == null) { this.band.innerHTML = ''; return; }
    const x1 = a === 0 ? L - 42 : L + (a - 1) * W, x2 = L + b * W;
    this.band.innerHTML =
      `<rect x="${x1}" y="${EDGE.band[this.swap]}" width="${x2 - x1}" height="${HEIGHT - 26}" rx="10" fill="var(--band)"/>` +
      `<text x="${(x1 + x2) / 2}" y="${EDGE.name[this.swap]}" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${text}</text>`;
  }

  // Shape (or exercise) notes: [{s,f,role,label}]. strong = the note map is on, so
  // draw them solid with an outline to stay above the map's key notes.
  setBackground(notes, strong = false) {
    this.bg.innerHTML = notes.map(n =>
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="10" fill="${ROLE_COLOR[n.role]}" opacity="${strong ? (n.role === 'o' ? .62 : .8) : n.role === 'o' ? .4 : .5}"` +
        (strong ? ` stroke="var(--rim)" stroke-width="1.2" stroke-opacity=".55"` : '') + `/>` +
      `<text x="${X(n.f)}" y="${Y(n.s) + 3.8}" text-anchor="middle" font-size="9.5" font-weight="${strong ? 700 : 600}" fill="${ROLE_TEXT[n.role]}" opacity="${strong ? .9 : .75}">${n.label}</text>`
    ).join('');
  }

  // Strings a chord leaves out: an x just below the chord's lowest fret, as on a chord chart.
  setMutes(spots) {
    this.mute.innerHTML = spots.map(n => {
      const x = X(n.f), y = Y(n.s), r = 5.5;
      return `<path d="M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}" stroke="${onNeck(n.f)}" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>`;
    }).join('');
  }

  // Note map: [{s,f,role,label,inKey}]. Key notes: smaller and softer than shape notes,
  // role-coloured (neutral pearl for other degrees). Outside the key: faint ring, small label.
  // rest = how strong key notes are: faint | medium | bright (all stay below the shape notes).
  setMap(notes, rest = 'medium') {
    const [plain, tone] = MAP_LEVEL[rest] || MAP_LEVEL.medium;
    this.map.innerHTML = notes.map(n => n.inKey
      ? `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="8.5" fill="${ROLE_COLOR[n.role]}" opacity="${n.role === 'o' ? plain : tone}"/>` +
        (n.role === 'o' && !n.f ? `<circle cx="${X(0)}" cy="${Y(n.s)}" r="8.5" fill="none" stroke="currentColor" stroke-opacity=".35"/>` : '') +
        `<text x="${X(n.f)}" y="${Y(n.s) + 3.2}" text-anchor="middle" font-size="8.5" font-weight="600" fill="${n.role === 'o' ? onNeck(n.f) : ROLE_TEXT[n.role]}" opacity=".9">${n.label}</text>`
      : `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="7.5" fill="none" stroke="${onNeck(n.f)}" stroke-opacity=".22"/>` +
        `<text x="${X(n.f)}" y="${Y(n.s) + 3}" text-anchor="middle" font-size="8" fill="${onNeck(n.f)}" opacity=".5">${n.label}</text>`
    ).join('');
  }

  // Query highlights ("Find on neck"): [{s,f,role,label}]. A solid role-coloured dot
  // inside a ring of the same colour: clearly marked, but no white rim or halo,
  // which stay reserved for the live note.
  setQuery(notes) {
    this.query.innerHTML = notes.map(n =>
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="13.5" fill="none" stroke="${ROLE_COLOR[n.role]}" stroke-width="2.6"/>` +
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="10" fill="${ROLE_COLOR[n.role]}"/>` +
      `<text x="${X(n.f)}" y="${Y(n.s) + 3.8}" text-anchor="middle" font-size="${n.label.length > 1 ? 9 : 10.5}" font-weight="700" fill="${ROLE_TEXT[n.role]}">${n.label}</text>`
    ).join('');
  }

  // Which string/fret is under a click (client coordinates), or null if none.
  fretAt(cx, cy) {
    const m = this.svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    const s = Math.round((p.y - T) / G) + 1;
    if (s < 1 || s > 6 || Math.abs(p.y - Y(s)) > G * 0.6) return null;
    if (p.x < L) return p.x > L - 50 ? { s, f: 0 } : null;
    const f = Math.floor((p.x - L) / W) + 1;
    return f <= FRETS ? { s, f } : null;
  }

  // Quiz marks: [{s,f,state,label,color}]. state: ask (white dashed ring + "?"),
  // right (green), wrong (red), missed (gold dashed ring), heat (small weak-spot dot;
  // color, or a faint ring when never asked). lane = string number to tint, or null.
  setQuiz(marks, lane = null) {
    const GREEN = '#3a9a5b';
    let o = lane ? `<rect x="${L - 44}" y="${Y(lane) - G / 2 + 2}" width="${FRETS * W + 44}" height="${G - 4}" rx="6" fill="var(--fifth)" opacity=".16"/>` : '';
    o += marks.map(m => {
      const x = X(m.f), y = Y(m.s);
      if (m.state === 'heat') return m.color
        ? `<circle cx="${x}" cy="${y}" r="7" fill="${m.color}" opacity=".85"/>`
        : `<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="var(--on-wood)" stroke-opacity=".3"/>`;
      if (m.state === 'ask') return `<g class="hit"><circle cx="${x}" cy="${y}" r="16" fill="var(--wood)" stroke="var(--rim)" stroke-width="2.5" stroke-dasharray="4 3"/>` +
        `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15" font-weight="700" fill="var(--on-wood)">?</text></g>`;
      const fill = m.state === 'right' ? GREEN : m.state === 'wrong' ? 'var(--root)' : 'none';
      const ring = m.state === 'missed' ? `stroke="var(--fifth)" stroke-width="3" stroke-dasharray="4 3"` : `stroke="var(--rim)" stroke-width="2"`;
      return `<circle cx="${x}" cy="${y}" r="14" fill="${fill}" ${ring}/>` +
        `<text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="${m.label.length > 1 ? 11.5 : 13}" font-weight="700" fill="${m.state === 'missed' ? 'var(--fifth)' : '#fff'}">${m.label}</text>`;
    }).join('');
    this.quiz.innerHTML = o;
  }

  // next: array of arrays of notes (the next one solid, the one after it dashed and fainter).
  // A note with .shift gets a "shift" tag. A note with .tag (the whole next chord, open chord
  // changes) shows that ("stay", "slide" or nothing) and its label inside the ring.
  setGhosts(next) {
    this.ghost.innerHTML = next.map((notes, k) => notes.map(n =>
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="${15 - k * 2}" fill="none" stroke="${ROLE_COLOR[n.role]}" stroke-width="${3 - k}" stroke-dasharray="${k ? '3 4' : '0'}" opacity="${0.9 - k * 0.3}"/>` +
      (n.tag == null ? !n.shift ? '' : `<text x="${X(n.f) + 15}" y="${Y(n.s) - 11}" font-size="11" font-weight="700" fill="var(--on-wood)" opacity="${0.95 - k * 0.2}">shift</text>`
        : `<text x="${X(n.f)}" y="${Y(n.s) + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${onNeck(n.f)}">${n.label}</text>` +
          (n.tag ? `<text x="${X(n.f) + 17}" y="${Y(n.s) - 8}" font-size="11" font-weight="700" fill="var(--on-wood)">${n.tag}</text>` : ''))
    ).join('')).join('');
  }

  // Listening: every place the heard note sits. spots: [{s,f,exact,label}]. exact = that
  // very pitch (where you could be playing it): teal disc with the name. Other octaves of
  // the same note: faint ring. match = the heard note is the one asked for: green.
  setHeard(spots, match = false) {
    const c = match ? '#3a9a5b' : '#22a99b';
    this.heard.innerHTML = spots.map(n => n.exact
      ? `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="17.5" fill="none" stroke="${c}" stroke-width="3.2"/>` +
        `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="11" fill="${c}" opacity=".9"/>` +
        `<text x="${X(n.f)}" y="${Y(n.s) + 3.8}" text-anchor="middle" font-size="${n.label.length > 1 ? 9.5 : 11}" font-weight="700" fill="#fff">${n.label}</text>`
      : `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="11" fill="none" stroke="${c}" stroke-width="1.6" opacity=".7"/>` +
        `<text x="${X(n.f)}" y="${Y(n.s) + 3.2}" text-anchor="middle" font-size="8.5" font-weight="600" fill="${c}" opacity=".9">${n.label}</text>`
    ).join('');
  }

  setLive(notes, pulseKey) {
    this.live.innerHTML = notes.map(n =>
      `<g class="hit" data-k="${pulseKey}"><circle cx="${X(n.f)}" cy="${Y(n.s)}" r="22" fill="${ROLE_COLOR[n.role]}" opacity=".25" class="halo"/>` +
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="14.5" fill="${ROLE_COLOR[n.role]}" stroke="var(--rim)" stroke-width="2.5"/>` +
      `<text x="${X(n.f)}" y="${Y(n.s) + 4.5}" text-anchor="middle" font-size="${n.label.length > 1 ? 11.5 : 13}" font-weight="700" fill="${ROLE_TEXT[n.role]}">${n.label}</text></g>`
    ).join('');
  }
}
