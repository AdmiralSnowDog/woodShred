# woodShred

Skunkworks guitar practice app for the owner. It turns lesson homework from an in-person guitar teacher into animated, metronome-timed exercises on a full-neck fretboard. The owner is a visual learner: the point is to *see* the next note coming and the shape it belongs to, not just hear a click.

## Run

```bash
docker compose up -d --build      # http://localhost:8080
```
`docker-compose.yml` mounts `./app` into nginx, so a browser refresh shows edits with no rebuild.
No Docker: `cd app && python3 -m http.server 8080 --bind 127.0.0.1` (ES modules don't load from file://).

## Stack and rules

- Vanilla HTML/CSS/JS, native ES modules, **no build step, no npm dependencies**. Keep it that way unless a feature truly needs a library; if so, load a pinned version from a CDN.
- Served by nginx (`nginx:1.30-alpine`, multi-arch: runs on Apple Silicon Macs and Windows PCs). Port 8080 is bound to 127.0.0.1 only; keep it that way.
- No third-party requests: fonts live in `app/fonts`, and nginx sends a Content-Security-Policy that only allows this server. Anything new (a CDN script, an API) needs the CSP in `nginx.conf` updated, so prefer vendoring a pinned copy into `app/`.
- The repo is public: no real names, emails, or personal details in code, comments or commit messages.
- Exercises are data. Never hand-draw a sequence in the UI layer.

## Layout

```
app/index.html        shell + controls (ids are referenced from main.js)
app/styles.css        theme tokens; appearance (data-theme) and palettes (data-palette: neck + note colours)
app/js/theme.js       plain <head> script: applies the saved theme and palette before the first paint
app/js/theory.js      pitch math (strings 1=high e .. 6=low E), KEYS, SCALES/MINOR_KEYS/tonics(), spell(), scaleSet/keyDegree, shape tables (major shapes in E major, pentatonic boxes in E minor pent), shapeAt/shapesForKey/scaleShapes, checkShapes()
app/js/exercises.js   generators (upDown, rootToRoot, thirds, ROUTES across the neck, triad cycles, I-IV-V, CAGED and open chord drills) + MENUS + exercisesFor(key) catalog, checkRoutes/checkTriads
app/js/chords.js      full-chord data: CAGED (the chord inside each shape), chordInShape(id, key); OPEN chords with fingerings, OPEN_DRILLS per key, fingerMove/describeChange; checkChords()
app/js/audio.js       Engine: Web Audio lookahead scheduler; ticks of one note-unit drive both click and notes
app/js/fretboard.js   SVG neck (NECK_FRETS = 22), layers: band, inlays, sidedots, map, bg (shape), query, quiz, shade, pin (string names), mute (x on a chord's unplayed strings), ghost (the next notes), heard (listening), live; view = viewBox pan
app/js/tabstrip.js    canvas tab strip scrolling past a fixed playhead
app/js/query.js       "Find on neck" grammar: parseQuery(text, keyRoot), checkQueries() self-test
app/js/quiz.js        recall quiz: quizSpots, nextQuestion (weighted by weak spots), record/weakness stats, checkQuiz()
app/js/listen.js      audio input: detectPitch() (YIN), Listener (stable note, fresh pluck), checkListen()
app/js/main.js        settings (localStorage key ft-settings), transport, keyboard, viewWindow(), listening, rAF loop
```

Event model: `{ notes:[{s,f}], units, root, minor?, blue?, shape?, label?, chord?, shift? }`. `shift` marks a shape-change note (ghost ring gets a "shift" tag). `minor` makes the b3 take the 3rd's colour (and label b3 / "Minor 3rd"); `blue` gives the b5 role `b` (violet, label b5, "Blue note"). `units` is in the selected note value (8ths default). `root` is a pitch class (C=0) and sets role colours (root/3rd/5th). Full chords add `name` ("E", "C#m"), `mute` (strings not played, drawn as x one fret below the chord) and `strum` (a strummed chord: the now line shows the chord name, Listen never scores it because it hears one note at a time, and one Step press skips repeats of it). Open chords also carry `chordNotes` (the whole chord) and a `finger` on each note (`'1'`-`'4'`, `'o'` open).

## Shapes

Shape data lives in `SHAPE_TABLES` in `theory.js`, one table per shape: `frets` rows written in tab order (`e B G D A E`), a fret window `a..b`, a `source` (shown next to the shape name) and an optional `variant: true`. Variants get their own exercise but stay out of `SHAPE_ORDER` (the default cycle and the "all shapes" run). The tables are converted to `f: {stringNo: [frets]}` for the rest of the code.

- The teacher's fingerings win over standard CAGED. The teacher's "position 1" is the D shape played one finger per fret at frets 1-5, no open strings (roots D2, B5). Default cycle: D, C, A, G, E(12). The open E shape is the variant `Eopen`.
- Name shapes by CAGED root positions, not by fret position or the teacher's position numbers; put that numbering in `source`.
- Ask the owner before changing fingering data.

Pentatonic boxes are tables with `family: 'pent'`, written in E minor pentatonic: `Dm` `Cm` `Am` `Gm` `Em12` (Box 2, 3, 4, 5, 1 in `source`) and the variant `Emopen`. Each also has `major` (its name in major pentatonic: Em = G shape, Dm = E, Cm = D, Am = C, Gm = A), `blue` (where blues adds the b5) and `bb` (the blues window end when the blue note stretches it). A loop after the tables derives the blues boxes (`'Dmb'`, family `blues`) and major pentatonic boxes (`'DmM'`, family `majpent`); `SHAPE_ORDERS[family]` lists each family's cycle. Exercise ids drop the `b`/`M`, so a box keeps its exercise when you switch between those three scales.

Other keys never add fingering data: a shape slides along the neck. A shape id is the table key plus a fret offset (`'D'`, `'D+3'`, `'E12-9'`); `shapeAt(id)` returns the moved shape (frets, window, label) and every shape lookup goes through it. `shapesForKey(key, family)` puts each cycle shape at the lowest place with no open strings (window starting at fret 1+), sorted low to high, which in E gives D C A G E(12); in G it's E D C A G. Variants only appear where they don't repeat a cycle shape (the open E shape: only in E). Labels drop "(12)" and say "(open)" only when the moved shape uses open strings; the UI adds "frets a–b". `scaleShapes(tonic, scale)` gets a scale's shapes from its tonic (through `shapeAt` and `family` in `SCALES`). `checkShapes()` checks every key of major, minor pentatonic, blues and major pentatonic.

## CAGED chords

`CAGED` in chords.js holds one chord per shape name, written in E, low E to high e (`'x x 2 4 5 4'`). `chordInShape(id, key)` looks the chord up by the first word of the shape's label and finds where it fits inside that shape, so majors work in the major shapes and the major pentatonic boxes, minors in the minor pentatonic and blues boxes. `chordShapes(key, scale)` gives the shapes: natural minor uses the pentatonic boxes, because its Dm-shape chord doesn't fit inside any of its scale shapes (so it has no chord-scale drill either). Drills (exercises.js, `kind: 'chord'`): `caged-five` (pick then strum, one bar per shape, up and back) and `caged-scale` (strum, shape root to root, strum; the strums pad each shape to whole bars). `checkChords()` (`[chords]`) checks every key and scale.

## Open chords

`OPEN` in chords.js: frets and fingers per chord, low E to high e. The teacher's fingering wins; G is 3-2-o-o-o-4 and A is 1-2-3 until the owner says otherwise. Ask before changing it. The stay / slide tags and the now-line sentence (`describeChange`: "index and middle stay down") are worked out from the fingers, so a new fingering updates them. `OPEN_DRILLS` lists chord names per tonic for major and minor types (pentatonic and blues follow the tonic's type): two names = a change, more = a progression. Open chords don't transpose, so keys without an entry have no "Open chord changes" group, and changing key moves to the new key's first drill (`keepExercise()`).

- An exercise's `menu` (`pattern` | `strum`) names the setting its `build()` gets; `MENUS` fills the header's fourth select, which is hidden without one. `STRUMS`: 4, 2 or 1 strums per chord (quarter notes), or pick then strum. The sequence repeats until it fills whole bars, so the accent stays on beat 1.
- While strumming, the ghost is the whole next chord, its label inside the ring and `stay` / `slide` tags on fingers; the background is only the current chord. While picking, ghosts are the next two notes as usual.
- Dot label "Fingers" (setting `fingers`, on top of `labels`) shows only for exercises with `fingers: true`.
- Marks at fret 0 sit on the panel, not the wood: colour them with `onNeck(f)` in fretboard.js or they vanish in light mode.

## Page layout

Top to bottom: header (key, scale, exercise, pattern, Timed / Step / Quiz, "?" keyboard help), the now line, the neck, then one toolbar under the neck (View + range, Notes, Names / Degrees, Find, Listen + its sound in/out popover, Display). The Find bar (with example chips) opens from the toolbar; closing it clears the highlights. Below the stage is one transport card: Play (Timed) or the step arrows (Step), tempo, note value, Metronome (the `click` setting, M key; the count-in still clicks, it has its own switch), Loop, and a "More" drawer (count-in, reference tone, volume, speed-up ladder). Quiz mode hides the transport, tab strip and Find; the quiz bar and answer buttons take their place. Popovers are `<details class="pop">` and close on an outside click or Escape.

- Show controls only in the mode that uses them (hide, don't disable). Settings you set once go in More or a popover, not on the main rows.
- Two control heights: `--h` (44px: header, mode switch, transport, quiz answers) and `--h-sm` (36px: everything else).
- New controls: find them a home in an existing row or drawer before adding a row above the neck.

## Neck view

Settings `view` (`full` | `follow` | `range`), `rangeFrom` and `rangeTo`; the fret markers are in the Display menu (below). The whole neck is always drawn; views only change the SVG viewBox, so a pan never redraws notes. In Follow/Range the neck has a fixed CSS height (`--neck-h`) and the viewBox width follows the element's aspect, so extra width shows neighbouring frets (Range dims them with the shade layer). `viewWindow(i)` in main.js picks the frets: current shape (or chord block, i.e. consecutive events with the same label) plus the next two events if that stays within 10 frets, one fret of margin, at least 5 frets. `fb.tick(dt)` glides toward it each frame and jumps under prefers-reduced-motion. The glide is visual only; note timing still comes from `eng.position()`.

## Display menu

The toolbar's Display popover holds looks you set once; things changed while practising (view, Notes, Names / Degrees) stay on the toolbar. A new look goes in one of its four groups. Checkbox ids are setting names (`CHECKS` in main.js); choices are `data-set` / `data-v` buttons, so a new one needs only markup and a default. Groups marked `playOnly` hide in Quiz mode.

- While playing: `ahead` (`'0'` | `'1'` | `'2'`, default 2) = how many upcoming notes get ghost rings. With 0 the count-in still rings the note to start on, and "Next:" and the tab strip still show what's coming. For strummed open chords 0 hides the next chord, 1 and 2 show all of it. `tabStrip`.
- Notes: `color` (`tones` | `root`: `tone()` draws the 3rd, 5th and blue note as plain notes on the neck and tab; Find keeps its colours), `rest` (`faint` | `medium` | `bright`: `MAP_LEVEL` in fretboard.js, always below the shape notes; hidden with This shape), `band` (shape highlight).
- Theme: `theme` (`auto` | `light` | `dark`) and `palette` (`rosewood` | `maple` | `ebony` | `cb`). See Themes.
- Fretboard: `inlays`, `sideDots`, `swapMarks` (fret numbers along the top, side dots and the shape's name along the bottom: `EDGE` in fretboard.js). All through `fb.setMarkers()`.

## Themes

`applyTheme()` in main.js puts `data-theme` and `data-palette` on `<html>`; `js/theme.js` does the same from saved settings before the page draws, so there's no flash. Auto leaves `color-scheme: light dark` (follow the system); Light / Dark pin `color-scheme`, which every `light-dark()` value follows. Page chrome (`--bg`, `--panel`, `--ink` ...) follows Light / Dark only; a palette sets the neck and the note colours, the same in both.

- A palette is one CSS block in styles.css: `--wood --nut --fret --string --inlay`, `--on-wood` (plain marks and text on the wood), `--rim` (live note outline, quiz rings: white on dark wood, dark on maple), `--pearl` (other degrees) and each role colour with its `-ink` (text drawn on it: `--root-ink`, `--fifth-ink` ...). `--acc` (Play button) is the root colour. Rosewood is the default (`:root`).
- Each block also matches `[data-p=name]`, so the Display menu's swatches show their palette's colours without extra CSS. A new palette = one block plus one button.
- Never write a colour on the neck as a hex in fretboard.js or tabstrip.js: use the variables (SVG attributes take `var()`), and on the canvas read them in `readColors()` (`colors.r`, `colors.rInk` ...). Teal/green for listening and quiz results stay fixed.
- `cb` uses the Okabe-Ito colours (vermillion root, blue 3rd, yellow 5th, reddish purple blue note) so root and 5th stay apart with red-green colour blindness.

## Key, scale and note map

Setting `key` is the tonic's picker name and `scale` is `major` | `minor` (natural minor) | `minpent` | `blues` | `majpent`, both in the header, key first as players say it ("E" + "Blues"); the Key menu shows only the note, since Scale says the rest. Major-type names come from `KEYS` (Db, Eb, F#, Ab), minor-type from `MINOR_KEYS` (C#, D#, G#, Bb); `tonics(scale)` gives the list and `tonicName(p, scale)` the name. Changing the scale keeps the tonic (E major -> E minor) and falls back to the first exercise when the current one doesn't exist in the new scale (`keepExercise()`: across the neck keeps its id, `neck-e3`, in every scale, so it stays put). Read the pitch class through `keyRoot()` in main.js, never `KEYS.E` in UI code, and pass `S.scale` to `spell`, `scaleSet`, `plainName`. Exercise data is written in E; `exercisesFor(key, scale)` builds the catalog with the same ids (saved settings keep working) and titles that follow the key and scale. Changing key or scale rebuilds the catalog and re-runs any Find query.

`SCALES` in theory.js (fields explained above it): `ivs`, `family`, `shapeAt` (semitones to the key the family's tables are written for), `sig` (key signature), `parent` (the 7-note scale degree words count in), `twin` (the scale with the same shapes, named in the now line), `minor`, `blue`, `label` (Scale menu)/`name` (in text). Natural minor plays its relative major's five shapes (E minor = G major's, the now line says "Same shapes as G major") with the minor tonic as root; spelling follows the relative major's signature, and notes outside the scale are spelled by degree from the tonic (G# in E minor). Across the neck in minor runs tonic to tonic, 2 octaves. Triad cycles in minor use the E data with the 3rd a fret lower; I-IV-V only shows for major and major pentatonic. Degrees count from the tonic (1 2 b3 4 5 b6 b7). Pentatonic and blues: the five boxes and an across-the-neck route through them (see Routes), "Same shapes as G major pentatonic" in the now line, triads follow the tonic (minor for minor pent and blues). Blues: the b5 is spelled as a flat 5 (Bb in E) except where that would be Cb/Fb (Bb blues: E), labelled b5 (`keyDegree(p, root, scale)`), violet on the neck, tab strip and note map. Setting `noteMap`: `off` | `scale` | `all`, the toolbar's Notes switch (This shape / Whole scale / All 12; hidden in Quiz mode, which clears the neck). Exercises with `wholeNeck: true` (across the neck, all five shapes/boxes in order) always show every scale note: `mapMode()` in main.js treats `off` as `scale` there and This shape is hidden, but the saved setting doesn't change. Read `mapMode()`, not `S.noteMap`, when drawing. The map layer draws every fret 0..NECK_FRETS: key notes role-coloured relative to the event's root (so it follows the chord in I-IV-V), other degrees neutral pearl; notes outside the key as faint rings labelled by name or `keyDegree()` (b2 b3 #4 b6 b7). It skips spots the shape/background layer already draws, and with the map on the shape layer is drawn solid with an outline.

Visibility ranking (keep it when restyling): live note > heard note (listening: teal, green when it matches) > ghost rings > query highlights > shape notes > map key notes > map notes outside the key. The white rim and halo are reserved for the live note.

Note names go through `spell(p, key, scale)` (`nm()` in main.js), never `NAMES` directly: in-key notes use each letter once (F# major has E#, F major has Bb); notes outside the key are spelled by degree (b3 of F = Ab), falling back to the key's plain sharps/flats (`plainName`) rather than B#, Cb, E#, Fb or doubles. Picker spellings: F# not Gb, Db not C#. The quiz uses `plainName` unless its notes are In key (so a naturals drill in F# still says F), and accepts any spelling. Find spells chords from the typed root (`triadSpelling`: C# chord = C# E# G#, C#m = C# E G#).

## Find on neck (query box)

`query.js` is a small fixed grammar, no LLM/API. Order: spelled accidentals are normalised ("c sharp" -> c#, "flat 7" -> b7), string and fret limits are cut out, then a chord ("A chord", "Am chord", "C# minor triad", "chord tones of A"), naturals ("naturals", "natural notes", "whole notes"), a key ("in A major", "E major scale", "key of A", "in C# minor", "A natural minor scale", "A minor pentatonic", "G major pent", "E blues"; "E minor blues", "Em blues", "blues scale in E": scale and key work in either order, "minor blues" = blues; without a key ("blues scale") the current one is used; a key or scale with no other notes asked for shows the whole scale; "major blues" and two keys at once are errors), and the remaining words must all be note names, degree words (`DEGREE_WORDS`) or `FILLER`; any other word makes it an error with examples, so it never guesses. "e string" = high e, "E string" = low E; a lone lowercase "a" is an article unless it's the whole query or "a's". "Thirds" means the 3rd degree (G# in E, G in E minor: plain degree numbers count in the key's scale or its `parent`, b3/#4/b7 stay as written; "blue notes" = b5), not the interval pattern. Add phrasings in the tables and add a case to `CASES`; `checkQueries()` runs on load and logs `[query]` warnings. The query isn't saved between visits.

## Listening

`listen.js` plus the Listening section of main.js. The Listen button (toolbar, with a level bar) asks for the input through `getUserMedia` with echo cancelling, noise suppression and auto gain off, and feeds an AnalyserNode on the engine's AudioContext. Each animation frame `ear.read(sens)` runs YIN on the newest 2048 samples: a note is `stable` after 3 identical frames above the noise gate (Sensitivity sets the gate), and `fresh` marks a new pluck (a new pitch, or the same pitch with the level jumping from its trough). One note at a time: chords count when any of their notes is played.

- Heard note: chip next to the now note (name, octave, cents) and the `heard` layer on the neck: every place that exact pitch sits (teal disc with the name) plus other octaves (faint ring), green when it's the note asked for. Shown whenever listening, playing or not.
- Step mode waits: a fresh pluck of the current note moves on (needs a pluck after the last step, so a ringing note doesn't skip ahead). With the reference tone on, input is ignored for 0.7 s after an auto-step so a mic doesn't hear the tone as you.
- Timed mode scores: a note is a hit if its pitch is held during the note and was plucked at most ~250 ms (half a unit) early; unhit notes are misses when they end. `LAG` (0.06 s) shifts readings back to the pluck. Marks are kept per loop (`iter:index`), drawn as underlines on the tab strip, and the beat tag shows "n/m hit".
- Settings: `listenSens`, `listenOctave` ("Any octave counts"), `listenDevice` (input picker), `outDevice` (output picker). The browser names devices only after the input is allowed, so before Listen the menus show just the defaults.
- Output: plugging in a USB interface (the iRig HD X has a headphone jack) can make macOS send all sound there, which looks like "the click stopped". The Output menu calls `eng.setSink()` (`AudioContext.setSinkId`, Chrome/Edge only; the row hides elsewhere), applied when the context starts; an unavailable device falls back to the default. Test sound (`eng.testSound()`) plays a click and an E. Listening itself isn't saved (it needs the input each visit) and is switched off in Quiz mode.
- `getUserMedia` only works on localhost or HTTPS. To test without a guitar, override `navigator.mediaDevices.getUserMedia` in the console to return a `MediaStreamAudioDestinationNode` stream from a synth; `checkListen()` (`[listen]`) tests the detector on synthetic plucked tones on load.

## Quiz mode

`S.mode` is `play` | `step` | `quiz`; switch with `setMode()` (it enters/exits the quiz). In Quiz mode the exercise pauses and the neck is cleared; `frame()` only ticks the view. Question types: `name` (a fret is marked "?", answer with a note button or letter key, or a degree in Degrees mode) and `find` ("Find every C on the A string", click the frets via `fb.fretAt()`). Settings: `quizType`, `quizNotes` (`nat` | `all` | `key`), `quizString` (0 = all), `quizHeat` (weak-spot map). Scope: Range view = those frets, otherwise the whole neck. Stats live in localStorage `ft-quiz` per spot and kind (`n:s:f` names, `d:s:f` degrees); `nextQuestion()` weights spots by `weakness()` (miss rate plus slowness; never-asked spots get a middling weight). Answer times use `performance.now()`: there's no musical timing in the quiz, so the audio-clock rule doesn't apply. `checkQuiz()` runs on load.

## Routes

`ROUTES` in exercises.js: `{from, to, shapes, shifts}`. The scale climbs from `from` to `to` (MIDI) through `shapes` in order, moving to the next shape on `shifts[i]` (a string/fret both shapes contain), then comes back down the same way. Notes are looked up in the shape tables; `checkRoutes()` warns (`[routes]`) if a shape no longer has a route note, a shift note isn't shared, or a run skips or repeats a note.

Two routes: `e3` (the major shapes; natural minor too) and `pent` (the boxes Em open, Dm, Cm, Am, Gm, two strings in each, shifting on A2, D5, G7, B10). `FAMILY_ROUTE` says which one a shape family plays; blues is `pent` on the `b` tables (so the blue notes come along), major pentatonic is `pent` on the `M` tables. The owner approved these shift points: ask before changing them.

In other keys the whole route slides by one amount (`routeInKey`), so the fingering and shift points stay the same. Where 3 octaves won't fit under fret 22 (B, C, Db, D, Eb) it slides down instead, drops notes below fret 0 and keeps the root-to-root part left: 2 octaves. The boxes only need that in D#. Natural minor and major pentatonic run tonic to tonic, 2 octaves. `shapeAt` leaves out frets past 22 (D blues' Box 5 would have one at 23; the run itself doesn't play it). A shift note left at either end stays in the shape that's played. `checkRoutes()` runs every key of every scale.

Triad cycles keep their three inversions and slide each one to the lowest place on the neck, sorted low to high, then repeat the first an octave up. I-IV-V zones slide as a block (voice leading kept); titles give the frets. `checkTriads()` (`[triads]`) checks every block is on the neck and spells the right triad.

## Gotchas

- Shape data must have each pitch only once per shape, or sequences play a note twice. `checkShapes()` runs on load and logs `[shapes]` console warnings for repeats, notes outside the key, skipped scale notes and frets outside the window; a clean console means the tables are sound.
- Canvas can't parse `light-dark()` CSS values; `main.js` resolves theme colours through a hidden probe element. `applyTheme()` re-reads them when the theme or palette changes, and the system's dark-mode change does too.
- Timing must stay on the AudioContext clock (`eng.position()`); don't drive the visuals from setInterval/Date.
- Browsers need a user gesture before audio starts; Play/Step handle that via `eng.ensure()`.

## Verify changes

Load http://localhost:8080, check the browser console for errors, and play at least one scale exercise and one triad exercise in both Timed and Step mode, in light and dark mode (Display > Theme). Colour changes: look at every palette, Maple especially (light wood).

## Roadmap

1. Feature tweaks (the owner's list): C = note map (Off / Scale notes / All notes, key as a variable); D = a query box ("all the A's", "thirds in E major", "b7") parsed locally with a small fixed grammar, no LLM/API, highlighting on the note-map layer.
2. Listening is in (see Listening). Next: tune the gate/lag on the owner's iRig HD X, listening in the quiz (play the note to answer), per-note timing feedback (early/late). Checking strummed chords (polyphonic detection) stay out of scope.
3. New homework as lessons progress. All 12 keys of major, natural minor, minor pentatonic, blues and major pentatonic are done. The boxes have their across-the-neck route. Possible next: harmonic/melodic minor, i-iv-v or a 12-bar blues.
