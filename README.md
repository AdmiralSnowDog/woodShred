# woodShred

Skunkworks guitar practice app: woodshed slowly, then shred. Exercises play on a full-neck fretboard in time with a metronome:

- the current note lights up, and the next two show as ghost rings
- the current scale shape stays visible, dimmed, in the background
- a tab strip scrolls past a playhead under the neck

**Listen:** plug in an audio interface (or use the mic), press Listen, and every place the note you're playing sits lights up on the neck. In Step mode the exercise waits for you to play each note; in Timed mode each note is marked hit or miss on the tab. One note at a time, so play triads as arpeggios. Browsers only allow audio input on `localhost` or HTTPS, which this setup covers on the machine you play on. If the click goes quiet after plugging in the interface, your Mac has probably switched its sound output to it: pick your speakers in the ▾ menu next to Listen (Output, Chrome/Edge) or in System Settings › Sound, and use Test sound to check.

Controls include tempo, 8ths or quarters, count-in, looping, a step mode (advance one note at a time), an optional reference tone, a "speed up" ladder that raises the tempo every few loops, and a neck view: the full 22-fret neck, one that follows the current shape, or a fixed fret range.

Current content: lesson homework for the week of Dec 8, 2026, playable in any of the 12 major keys (pick one in the header; written in E). E major in five CAGED shapes (up and down, root to root, in 3rds) plus a 3-octave run across the neck through all of them, E triad inversions on G-B-e and D-G-B, and a voice-led E-A-B-E progression. Natural minor, pentatonic and blues scales are in the Scale menu.

Chord practice:

- **CAGED chords** (every key): the key's chord in all five places, and a chord-scale-chord drill that ties each chord to its scale shape.
- **Open chord changes** (C, G, D, A and E major; A, E and D minor): two-chord changes and progressions. The next chord shows as ghost rings, fingers that stay or slide are tagged, and the Fingers labels show which finger goes where.

## Run it

You need Docker Desktop (Mac or Windows).

```bash
docker compose up -d --build
```

Then open http://localhost:8080. Stop it with `docker compose down`.

**Without Docker:** from the `app` folder, run `python3 -m http.server 8080 --bind 127.0.0.1` and open the same address. Opening `index.html` straight from the file system won't work, because browsers block ES modules on `file://`.

**While editing:** `docker-compose.yml` mounts the `app` folder (read-only) into the container, so any file change shows up when you refresh the browser. Comment out the `volumes:` lines to serve only the files baked into the image.

The app only listens on this computer (`127.0.0.1`), so other devices on your network can't open it.

## Keyboard

| Key | Action |
|---|---|
| Space | Play / stop. In Step mode: next note |
| ← → | Previous / next note in Step mode |
| ↑ ↓ | Tempo ±2 bpm |
| M | Metronome on / off |

## Project layout

```
app/
  index.html        page shell and controls
  styles.css
  js/theory.js      notes, pitch math, CAGED shape data
  js/chords.js      CAGED and open chord data, with fingerings
  js/exercises.js   exercise generators and the catalog  <- add homework here
  js/audio.js       Web Audio timing engine, click and reference tone
  js/fretboard.js   SVG neck renderer
  js/tabstrip.js    scrolling tab on a canvas
  js/main.js        UI wiring and animation loop
Dockerfile, nginx.conf, docker-compose.yml
```

## Adding an exercise

An exercise is a list of events. Each event is `{ notes: [{s, f}], units, root }`. Strings run 1 (high E) to 6 (low E), and `units` counts in the selected note value. Add an entry to the list in `exercisesFor()` in `js/exercises.js` (it gets the current key, so a generator can slide its frets the way the built-in ones do):

```js
{ id: 'my-lick', group: 'Licks', title: 'My first lick',
  build: () => [
    { notes: [{ s: 2, f: 5 }], units: 1, root: 4 },
    { notes: [{ s: 1, f: 4 }], units: 1, root: 4 },
    { notes: [{ s: 1, f: 7 }], units: 2, root: 4 }
  ] }
```

`root` is a pitch class (C = 0 … B = 11). It sets the colours: root red, 3rd blue, 5th gold.

## Timing

Everything is scheduled on the Web Audio clock with a short lookahead, one tick per note unit. The click and the notes share the same tick grid, so they stay locked together when the tempo changes mid-play.

## Roadmap

- Listening in the quiz, early/late timing feedback.
- An across-the-neck run through the pentatonic boxes.

## Support

If woodShred helps your practice, you can [buy me a coffee on Ko-fi](https://ko-fi.com/woodshred) ☕
