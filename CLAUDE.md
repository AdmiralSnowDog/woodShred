# woodShred

Skunkworks guitar practice app for Andy. It turns lesson homework from his in-person teacher into animated, metronome-timed exercises on a full-neck fretboard. Andy is a visual learner: the point is to *see* the next note coming and the shape it belongs to, not just hear a click.

## Run

```bash
docker compose up -d --build      # http://localhost:8080
```
`docker-compose.yml` mounts `./app` into nginx, so a browser refresh shows edits with no rebuild.
No Docker: `cd app && python3 -m http.server 8080` (ES modules don't load from file://).

## Stack and rules

- Vanilla HTML/CSS/JS, native ES modules, **no build step, no npm dependencies**. Keep it that way unless a feature truly needs a library; if so, load a pinned version from a CDN.
- Served by nginx (`nginx:1.27-alpine`, multi-arch: runs on Andy's Apple Silicon Mac and his Windows PC).
- Exercises are data. Never hand-draw a sequence in the UI layer.

## Layout

```
app/index.html        shell + controls (ids are referenced from main.js)
app/styles.css        theme tokens: --root red, --third blue, --fifth gold, --wood rosewood
app/js/theory.js      pitch math (strings 1=high e .. 6=low E), shape tables for E major, checkShapes()
app/js/exercises.js   generators (upDown, rootToRoot, thirds, triad cycles, I-IV-V) + EXERCISES catalog
app/js/audio.js       Engine: Web Audio lookahead scheduler; ticks of one note-unit drive both click and notes
app/js/fretboard.js   SVG neck, layers: band (shape window), bg (dimmed), ghost (next 2), live (current)
app/js/tabstrip.js    canvas tab strip scrolling past a fixed playhead
app/js/main.js        settings (localStorage key ft-settings), transport, keyboard, rAF loop
```

Event model: `{ notes:[{s,f}], units, root, shape?, label?, chord? }`. `units` is in the selected note value (8ths default). `root` is a pitch class (C=0) and sets role colours (root/3rd/5th).

## Shapes

Shape data lives in `SHAPE_TABLES` in `theory.js`, one table per shape: `frets` rows written in tab order (`e B G D A E`), a fret window `a..b`, a `source` (shown next to the shape name) and an optional `variant: true`. Variants get their own exercise but stay out of `SHAPE_ORDER` (the default cycle and the "all shapes" run). The tables are converted to `f: {stringNo: [frets]}` for the rest of the code.

- The teacher's fingerings win over standard CAGED. His "position 1" is the D shape played one finger per fret at frets 1-5, no open strings (roots D2, B5). Default cycle: D, C, A, G, E(12). The open E shape is the variant `Eopen`.
- Name shapes by CAGED root positions, not by fret position or the teacher's position numbers; put his numbering in `source`.
- Ask Andy before changing fingering data.

## Gotchas

- Shape data must have each pitch only once per shape, or sequences play a note twice. `checkShapes()` runs on load and logs `[shapes]` console warnings for repeats, notes outside the key, skipped scale notes and frets outside the window; a clean console means the tables are sound.
- Canvas can't parse `light-dark()` CSS values; `main.js` resolves theme colours through a hidden probe element. Re-read colours if the theme changes.
- Timing must stay on the AudioContext clock (`eng.position()`); don't drive the visuals from setInterval/Date.
- Browsers need a user gesture before audio starts; Play/Step handle that via `eng.ensure()`.

## Verify changes

Load http://localhost:8080, check the browser console for errors, and play at least one scale exercise and one triad exercise in both Timed and Step mode, in light and dark mode.

## Roadmap

1. Feature tweaks (Andy's list).
2. Phase 2: listen through an audio interface (iRig HD X) with monophonic pitch detection (e.g. the Pitchy library), hit/miss feedback, and a "wait for the right note" mode. getUserMedia only works on localhost or HTTPS, so test it on the machine you're playing on. Strummed chords (polyphonic detection) are out of scope; check triads arpeggiated.
3. More keys and new homework as lessons progress (transposing = shift frets by the interval).
