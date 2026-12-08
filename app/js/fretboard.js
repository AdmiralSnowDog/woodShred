// Full-neck SVG fretboard with three layers: shape band, dimmed background notes, live notes.
const FRETS = 16, L = 70, W = 56, T = 44, G = 30, R = 16;
const WIDTH = L + FRETS * W + R, HEIGHT = T + 5 * G + 42;
export const ROLE_COLOR = { r: 'var(--root)', t: 'var(--third)', f: 'var(--fifth)', o: 'var(--pearl)' };
const ROLE_TEXT = { r: '#fff', t: '#fff', f: '#2a1c00', o: '#2b1d17' };

const X = f => f === 0 ? L - 28 : L + (f - 0.5) * W;
const Y = s => T + (s - 1) * G;

export class Fretboard {
  constructor(el) {
    this.el = el;
    let o = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" class="neck" role="img" aria-label="Guitar neck, frets 0 to 16">`;
    o += `<g class="band"></g>`;
    o += `<rect x="${L}" y="${T - 12}" width="${FRETS * W}" height="${5 * G + 24}" rx="4" fill="var(--wood)"/>`;
    [3, 5, 7, 9, 15].forEach(f => o += `<circle cx="${X(f)}" cy="${T + 2 * G + G / 2}" r="6.5" fill="#efe6d6" opacity=".55"/>`);
    [1.5, 3.5].forEach(k => o += `<circle cx="${X(12)}" cy="${T + k * G}" r="6.5" fill="#efe6d6" opacity=".55"/>`);
    for (let i = 0; i <= FRETS; i++) {
      const x = L + i * W;
      o += `<line x1="${x}" x2="${x}" y1="${T - 12}" y2="${T + 5 * G + 12}" stroke="${i ? '#b8ae9e' : '#f1e9da'}" stroke-width="${i ? 2.4 : 7}"/>`;
    }
    ['e', 'B', 'G', 'D', 'A', 'E'].forEach((n, i) => {
      const s = i + 1;
      o += `<line x1="${L - 44}" x2="${L + FRETS * W}" y1="${Y(s)}" y2="${Y(s)}" stroke="#d9d1c1" stroke-width="${0.9 + s * 0.32}"/>`;
      o += `<text x="10" y="${Y(s) + 4}" font-size="12" fill="currentColor" opacity=".6">${n}</text>`;
    });
    for (let f = 0; f <= FRETS; f++)
      o += `<text x="${X(f)}" y="${HEIGHT - 10}" text-anchor="middle" font-size="12.5" fill="currentColor" opacity="${[0,3,5,7,9,12,15].includes(f) ? .9 : .45}">${f}</text>`;
    o += `<g class="bg"></g><g class="ghost"></g><g class="live"></g></svg>`;
    el.innerHTML = o;
    this.band = el.querySelector('.band');
    this.bg = el.querySelector('.bg');
    this.ghost = el.querySelector('.ghost');
    this.live = el.querySelector('.live');
  }

  setBand(a, b, text) {
    if (a == null) { this.band.innerHTML = ''; return; }
    const x1 = a === 0 ? L - 42 : L + (a - 1) * W, x2 = L + b * W;
    this.band.innerHTML =
      `<rect x="${x1}" y="4" width="${x2 - x1}" height="${HEIGHT - 26}" rx="10" fill="var(--band)"/>` +
      `<text x="${(x1 + x2) / 2}" y="22" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${text}</text>`;
  }

  // notes: [{s,f,role,label}]
  setBackground(notes) {
    this.bg.innerHTML = notes.map(n =>
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="10" fill="${ROLE_COLOR[n.role]}" opacity="${n.role === 'o' ? .4 : .5}"/>` +
      `<text x="${X(n.f)}" y="${Y(n.s) + 3.8}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${ROLE_TEXT[n.role]}" opacity=".75">${n.label}</text>`
    ).join('');
  }

  // next: array of arrays of notes (lookahead 1, 2...)
  setGhosts(next) {
    this.ghost.innerHTML = next.map((notes, k) => notes.map(n =>
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="${15 - k * 2}" fill="none" stroke="${ROLE_COLOR[n.role]}" stroke-width="${3 - k}" stroke-dasharray="${k ? '3 4' : '0'}" opacity="${0.9 - k * 0.3}"/>` +
      `<text x="${X(n.f) + 15}" y="${Y(n.s) - 11}" font-size="11" font-weight="700" fill="currentColor" opacity="${0.85 - k * 0.3}">${k + 1}</text>`
    ).join('')).join('');
  }

  setLive(notes, pulseKey) {
    this.live.innerHTML = notes.map(n =>
      `<g class="hit" data-k="${pulseKey}"><circle cx="${X(n.f)}" cy="${Y(n.s)}" r="22" fill="${ROLE_COLOR[n.role]}" opacity=".25" class="halo"/>` +
      `<circle cx="${X(n.f)}" cy="${Y(n.s)}" r="14.5" fill="${ROLE_COLOR[n.role]}" stroke="#fff" stroke-width="2.5"/>` +
      `<text x="${X(n.f)}" y="${Y(n.s) + 4.5}" text-anchor="middle" font-size="${n.label.length > 1 ? 11.5 : 13}" font-weight="700" fill="${ROLE_TEXT[n.role]}">${n.label}</text></g>`
    ).join('');
  }
}
