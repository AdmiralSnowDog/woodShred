// Listening: the guitar comes in through the audio interface (or a mic) and a
// monophonic pitch detector reports the note being played. One note at a time:
// strummed chords can't be read, so triads are checked note by note.
//
// detectPitch() is YIN (de Cheveigné and Kawahara, 2002) on one block of samples.
// Listener pulls the newest block from an AnalyserNode once per animation frame and
// turns raw pitches into a stable note plus "fresh" (a new pluck: a new pitch, or the
// same pitch picked again).

const A4 = 69;
export const midiOf = hz => A4 + 12 * Math.log2(hz / 440);

// Pitch of a block of samples: { hz, clarity } or null (silence, noise, no clear pitch).
// fmin/fmax cover the guitar: low E (82 Hz) to fret 22 on the high e (1175 Hz).
export function detectPitch(buf, sr, { fmin = 70, fmax = 1400, threshold = 0.12 } = {}) {
  const tauMin = Math.max(2, Math.floor(sr / fmax)), tauMax = Math.min(Math.floor(sr / fmin), buf.length >> 1);
  const W = buf.length - tauMax, d = new Float32Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    d[tau] = s;
  }
  // Cumulative mean normalised difference: dips toward 0 at the period.
  d[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) { run += d[tau]; d[tau] = run ? d[tau] * tau / run : 1; }
  // First dip under the threshold (the shortest period wins, which avoids octave-down errors).
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (d[t] < threshold) { while (t < tauMax && d[t + 1] < d[t]) t++; tau = t; break; }
  }
  if (tau < 0) return null;
  const a = d[tau - 1], b = d[tau], c = d[tau + 1], den = a - 2 * b + c;
  const shift = den ? (a - c) / (2 * den) : 0;   // parabolic interpolation between samples
  return { hz: sr / (tau + shift), clarity: 1 - b };
}

const rms = buf => { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); };

export class Listener {
  constructor() { this.on = false; this.reset(); }
  reset() { this.run = []; this.stable = null; this.trough = 1; this.level = 0; }

  // Start listening on the interface/mic. Browser echo cancelling and auto gain are
  // turned off: they mangle a guitar signal.
  async start(ctx, deviceId) {
    this.stop();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.stream = stream;
    this.attach(ctx, ctx.createMediaStreamSource(stream));
  }
  // Listen to any audio node (the mic source, or a test tone).
  attach(ctx, node) {
    this.ctx = ctx; this.node = node;
    this.an = ctx.createAnalyser();
    this.an.fftSize = 2048;
    this.buf = new Float32Array(this.an.fftSize);
    node.connect(this.an);
    this.on = true; this.reset();
  }
  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.node) try { this.node.disconnect(this.an); } catch (e) {}
    this.stream = this.node = this.an = null; this.on = false; this.reset();
  }
  get label() { return this.stream ? this.stream.getAudioTracks()[0]?.label || '' : ''; }

  // Once per frame. sens 0..1 sets the noise gate. Returns
  // { midi, cents, level, stable, fresh }: midi/cents of the raw pitch (or null),
  // stable = the note held for 3 frames in a row (or null), fresh = a new pluck this frame.
  read(sens = 0.6) {
    if (!this.on) return null;
    this.an.getFloatTimeDomainData(this.buf);
    const level = rms(this.buf), gate = 0.002 + (1 - sens) * 0.04;
    this.level = level;
    const p = level > gate ? detectPitch(this.buf, this.ctx.sampleRate) : null;
    const m = p ? midiOf(p.hz) : null, note = m == null ? null : Math.round(m);
    this.run.push(note); if (this.run.length > 3) this.run.shift();
    const held = this.run.length === 3 && this.run.every(x => x === note) ? note : null;
    let fresh = false;
    if (held != null && held !== this.stable) fresh = true;           // a new pitch
    else if (held != null && level > this.trough * 2 && level > gate * 1.5) fresh = true;   // same pitch, picked again
    if (fresh) this.trough = level; else this.trough = Math.min(this.trough, level);
    if (held != null || level <= gate) this.stable = held;
    return { midi: note, cents: m == null ? 0 : Math.round((m - note) * 100), level, stable: this.stable, fresh };
  }
}

// Self-check with synthetic plucked-string tones (strong 2nd harmonic, the usual
// cause of octave errors). Returns a list of problems (empty = all good).
export function checkListen() {
  const problems = [], sr = 48000, n = 2048;
  const tone = (hz, harm = [1, 0.9, 0.55, 0.6, 0.3, 0.25, 0.15, 0.1]) => {
    const b = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; harm.forEach((a, k) => s += a * Math.sin(2 * Math.PI * hz * (k + 1) * i / sr + k)); b[i] = 0.2 * s; }
    return b;
  };
  for (const m of [40, 45, 52, 59, 64, 76, 86]) {   // low E, A, E3, B3, E4, E5, D6 (fret 22, high e)
    const hz = 440 * 2 ** ((m - 69) / 12), p = detectPitch(tone(hz), sr);
    if (!p || Math.round(midiOf(p.hz)) !== m) problems.push(`MIDI ${m} (${hz.toFixed(1)} Hz) detected as ${p ? midiOf(p.hz).toFixed(2) : 'nothing'}`);
  }
  if (detectPitch(new Float32Array(n), sr)) problems.push('silence detected as a pitch');
  let seed = 7;
  const noise = Float32Array.from({ length: n }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
  const pn = detectPitch(noise, sr);
  if (pn && pn.clarity > 0.9) problems.push(`white noise detected as ${pn.hz.toFixed(0)} Hz`);
  return problems;
}
