// Timing engine on the Web Audio clock (lookahead scheduler).
// Everything advances in "ticks" of one unit (an 8th or a quarter note), so the
// click and the notes can never drift apart, even when the tempo changes mid-play.
import { midi, freq } from './theory.js';

export class Engine {
  constructor() {
    this.ctx = null;
    this.bpm = 70;
    this.unitBeats = 0.5;     // 0.5 = 8th notes, 1 = quarter notes
    this.click = true;
    this.tone = false;
    this.countIn = true;
    this.loop = true;
    this.volume = 0.7;
    this.playing = false;
    this.ticks = [];          // recent scheduled ticks: {t, pos, iter}
    this.marks = [];          // loop boundaries for the UI: {t, iter}
    this.sinkId = '';         // output device ('' = the system default)
  }

  ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      if (this.sinkId) this.setSink(this.sinkId).catch(() => {});
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.value = this.volume;
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  get unitSec() { return (60 / this.bpm) * this.unitBeats; }
  get upb() { return Math.round(1 / this.unitBeats); }   // units per beat

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  // Output device. Plugging in an audio interface (the iRig) can make macOS send all sound
  // to the interface's headphone jack; this keeps the app's sound where you want it.
  // Chrome and Edge only (AudioContext.setSinkId); elsewhere the system output is used.
  static get canPickOutput() { return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype; }
  async setSink(id) {
    this.sinkId = id || '';
    if (this.ctx && Engine.canPickOutput && this.ctx.sinkId !== this.sinkId) await this.ctx.setSinkId(this.sinkId);
  }
  // A click and a note, to check where the sound goes.
  testSound() {
    this.ensure();
    const t = this.now + 0.05;
    this.clickAt(t, true, false);
    this.pluck(t + 0.25, 64, 0.8);   // E on the high e string
  }

  start(events) {
    this.ensure();
    this.load(events);
    this.tick = this.countIn ? -4 * this.upb : 0;
    this.tickTime = this.now + 0.08;
    this.iter = 0;
    this.ticks = []; this.marks = [];
    this.playing = true;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.pump(), 25);
    this.pump();
  }
  load(events) {
    this.events = events;
    this.startAt = new Map();
    let u = 0;
    events.forEach((e, i) => { this.startAt.set(u, i); e.start = u; u += e.units; });
    this.total = u;
    this.loopTicks = Math.ceil(u / this.upb) * this.upb;
  }
  stop() {
    this.playing = false;
    clearInterval(this.timer);
  }

  pump() {
    const ahead = this.now + 0.12;
    while (this.playing && this.tickTime < ahead) {
      this.doTick(this.tick, this.tickTime);
      this.ticks.push({ t: this.tickTime, pos: this.tick, iter: this.iter });
      if (this.ticks.length > 400) this.ticks.splice(0, 200);
      this.tickTime += this.unitSec;
      this.tick++;
      if (this.tick >= this.loopTicks) {
        if (this.loop) { this.tick = 0; this.iter++; this.marks.push({ t: this.tickTime, iter: this.iter }); }
        else { this.endTime = this.tickTime; this.playing = false; clearInterval(this.timer); }
      }
    }
  }

  doTick(pos, t) {
    const upb = this.upb;
    if (pos % upb === 0 && (this.click || pos < 0)) {
      const beat = ((pos / upb) % 4 + 4) % 4;
      this.clickAt(t, beat === 0, pos < 0);
    }
    if (pos >= 0 && this.startAt.has(pos) && this.tone) {
      const e = this.events[this.startAt.get(pos)];
      this.playEvent(e, t);
    }
  }

  // Where the music is right now, in units (fractional), or null before the first tick.
  position() {
    const now = this.now;
    let last = null;
    for (let i = this.ticks.length - 1; i >= 0; i--) if (this.ticks[i].t <= now) { last = this.ticks[i]; break; }
    if (!last) return null;
    return { pos: last.pos + Math.min(1, (now - last.t) / this.unitSec), iter: last.iter };
  }
  takeMarks() {
    const now = this.now, due = this.marks.filter(m => m.t <= now);
    this.marks = this.marks.filter(m => m.t > now);
    return due;
  }

  // ---- Sounds ----
  clickAt(t, accent, countIn) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.value = accent ? 1760 : countIn ? 1100 : 1320;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.13, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.06);
  }
  playEvent(e, t) {
    const dur = e.units * this.unitSec, amp = Math.min(1, 3 / e.notes.length);   // full chords: no louder than a triad
    e.notes.forEach((n, i) => this.pluck(t + (e.chord ? i * 0.018 : 0), midi(n.s, n.f), dur, amp));
  }
  pluck(t, m, dur, level = 1) {
    this.ensure();
    const c = this.ctx, f = freq(m), len = Math.min(Math.max(dur, 0.25), 1.6) + 0.25;
    const g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(f * 8, 9000), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.5, 300), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28 * level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    [['triangle', 1, 1], ['sawtooth', 1, 0.18], ['sine', 2, 0.12]].forEach(([type, mult, amp]) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.frequency.value = f * mult; og.gain.value = amp;
      o.connect(og).connect(lp);
      o.start(t); o.stop(t + len + 0.05);
    });
    lp.connect(g).connect(this.master);
  }
}
