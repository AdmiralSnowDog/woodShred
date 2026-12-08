// Scrolling tab strip on a canvas. Notes move right-to-left past a fixed playhead.
const STR = ['e', 'B', 'G', 'D', 'A', 'E'];

export class TabStrip {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }
  resize() {
    const r = this.c.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    this.w = r.width; this.h = r.height;
    this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
    this.g.setTransform(d, 0, 0, d, 0, 0);
  }
  // events with .start/.units; pos = current position in units; loopTicks for wrap copies
  // marks (listening, Timed mode): Map 'iter:index' -> 'hit' | 'miss'; iter = current loop.
  draw({ events, pos, loopTicks, upb, roleOf, colors, ink, muted, line, current, marks = null, iter = 0 }) {
    const g = this.g, w = this.w, h = this.h;
    if (!w) return;
    const top = 16, gap = (h - 32) / 5, px = Math.max(34, Math.min(46, w / 22)), head = Math.round(w * 0.28);
    const x = u => head + (u - pos) * px;
    g.clearRect(0, 0, w, h);
    // beat lines
    g.lineWidth = 1;
    const firstBeat = Math.floor((pos - head / px) / upb) * upb;
    for (let b = firstBeat; x(b) < w; b += upb) {
      if (x(b) < 30) continue;
      const bar = ((b / upb) % 4 + 4) % 4 === 0;
      g.strokeStyle = line; g.globalAlpha = bar ? 0.9 : 0.4;
      g.beginPath(); g.moveTo(x(b), top - 8); g.lineTo(x(b), h - 8); g.stroke();
    }
    g.globalAlpha = 1;
    // strings
    g.font = '600 12px Barlow, system-ui, sans-serif'; g.textBaseline = 'middle';
    STR.forEach((n, i) => {
      const y = top + i * gap;
      g.strokeStyle = muted; g.globalAlpha = .55; g.beginPath(); g.moveTo(26, y); g.lineTo(w, y); g.stroke();
      g.globalAlpha = 1; g.fillStyle = muted; g.textAlign = 'left'; g.fillText(n, 6, y);
    });
    // notes (current loop plus neighbours so the strip looks continuous)
    g.textAlign = 'center';
    for (const shift of loopTicks ? [-loopTicks, 0, loopTicks] : [0]) {
      events.forEach((e, i) => {
        const xs = x(e.start + shift);
        if (xs < 20 || xs > w + 30) return;
        const isCur = shift === 0 && i === current;
        const mark = marks && marks.get(`${iter + Math.sign(shift)}:${i}`);
        e.notes.forEach(n => {
          const y = top + (n.s - 1) * gap, role = roleOf(e, n), label = String(n.f);
          const bw = (isCur ? 30 : 24) + (label.length > 1 ? 6 : 0), bh = isCur ? 26 : 20;
          g.globalAlpha = xs < head - 4 && !isCur ? 0.35 : 1;
          g.fillStyle = colors[role];
          roundRect(g, xs - bw / 2, y - bh / 2, bw, bh, 6); g.fill();
          if (isCur) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke(); g.lineWidth = 1; }
          g.fillStyle = role === 'f' || role === 'o' ? '#2b1d17' : '#fff';
          g.font = `700 ${isCur ? 15 : 13}px Barlow, system-ui, sans-serif`;
          g.fillText(label, xs, y + 1);
        });
        if (mark) e.notes.forEach(n => {   // hit: green underline; miss: red
          g.globalAlpha = 1; g.fillStyle = mark === 'hit' ? '#3a9a5b' : colors.r;
          roundRect(g, xs - 10, top + (n.s - 1) * gap + 12, 20, 3.5, 1.75); g.fill();
        });
      });
    }
    g.globalAlpha = 1;
    // playhead
    g.strokeStyle = ink; g.lineWidth = 2;
    g.beginPath(); g.moveTo(head, 4); g.lineTo(head, h - 4); g.stroke();
    g.lineWidth = 1;
  }
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
