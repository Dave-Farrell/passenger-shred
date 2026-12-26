# Passenger Shred

A five-fret guitar rhythm game (Guitar Hero / Clone Hero style) that runs in the browser. Private, personal project.

## Goal
Play on an iPad with a guitar controller, offline, from the passenger seat of a car. Priorities, in order: low lag, works offline, a small song library that doesn't get lost. The look is a 1970s LA/Florida road movie: flat poster colours, a walnut dashboard, the songs on a cream track card. The owner asked for one line per song in place of the 8-track tapes it started with. Not 1980s neon.

## Layout
Plain JavaScript modules, no build step, no dependencies, no web fonts, no requests to other sites.
- `site/index.html`, `site/style.css`: markup and styles.
- `site/js/core.js`: constants, saved settings (`S`), app state (`app`), `show()`.
- `site/js/audio.js`: the clock, mixer and decoding.
- `site/js/rules.js`: how a hit is graded, stars, results verdict. Tune the feel here.
- `site/js/game.js`: hit rules, input, frame loop. Other modules plug into `hooks`.
- `site/js/scene.js`: everything on the canvas. `PLACES` holds the four locations.
- `site/js/show.js`: the combo effects on the road. When they happen is in `rules.js` (`heatOf`, `SHOUT`, `shoutDue`).
- `site/js/lettering.js`: the striped letters, drawn from line skeletons.
- `site/js/soundtrack.js`: the original songs as data. `site/js/synth.js`: the background worker that plays them (a classic script, no imports).
- `site/js/formats.js`: .chart, .mid, .sng, .zip. `site/js/library.js`: IndexedDB, adding, saving, backups. `site/js/downloads.js`: resumable downloads.
- `site/js/shelf.js`: puts the songs in order and in groups, by title, artist or genre. No page code.
- `site/js/studio.js`: chart maker. `site/js/main.js`: menus, settings, results, start-up.
- `site/sw.js`: offline cache. **List any new file in `FILES`.** `VERSION` is filled in on publishing; on another host, change it by hand on every release.
- `.github/workflows/pages.yml`: puts `site` on GitHub Pages on every push to `main`, and stamps `VERSION` with git's fingerprint of the `site` folder.
- `tools/stock-songs.py`: writes `site/songs/catalog.json`.

## Run and test
    python -m http.server 8123
Open `http://localhost:8123/site/` to play and `http://localhost:8123/tests/selftest.html` to run the self-test (under a minute, needs nothing installed). While developing, the service worker keeps serving the saved copy: unregister it in the browser's dev tools, or run the self-test, which does so.

`tests/smoke.py` is the older Playwright test, updated for the new menus.

Service workers and Home Screen offline use need HTTPS (localhost is exempt).

## How it works
- **Clock:** `songAt(ms)` turns a `performance.now()` time into song time. `sync()` eases that clock onto `AudioContext.currentTime`. Never time notes from frames.
- **Two offsets:** `S.off` (lag correction, moves notes and judging, set by the lag test) and `S.inp` (hit timing, judging only through `judge()`, set by "Fix my timing"). Keep them separate: a correction that also moved the notes would never settle for someone playing by eye. `S.offs` remembers `S.off` per output (speaker, wired, Bluetooth).
- **Hit window:** `WINDOWS`, 120/90/60 ms each way in real time, scaled by practice speed in `win()`.
- **Input:** key, touch and gamepad events use their own timestamps; gamepads are polled every 4 ms. Bindings are in `DEFB`. After a frame hitch, `update()` holds off counting misses for 0.1 s (about 0.5 s if frames stay slow), so presses made during the hitch are read first. Guitars must strum (`S.strum`), and so must keyboards (`S.keystrum`): F1 to F5 or A S D F G are the frets (the road shows F1 to F5), Enter or Space strums, Shift is star power. With `S.keystrum` off the fret keys play the notes. The browser is kept from acting on F1 to F10 everywhere but the main menu: F5 would reload the page mid-song, and F6 moves the keyboard out of the page so that the next F5 does. `S.kstrum` is a retired name still found in old saves: don't reuse it. The key letters are painted on the road where there is a mouse or trackpad.
- **Parts:** `chart.parts` holds `guitar`, `bass` and `drums`, only the ones a song has (`chart.diffs` is the guitar's). `S.part` is what the player likes, `partOf(s)` what a song can give. Scores are kept under `scoreKey()`: the guitar's names are unchanged, others end in `:bass` or `:drums`. Charts are re-read from the saved file at every start, so better parsing reaches songs that were already added.
- **Song list:** `drawList()` in `main.js` rebuilds the lines only when something in the list changes (`drawn`). Picking a song only moves the highlight, so 1,000 songs stay quick. `S.sort` is `title`, `artist` or `genre`. In `shelf.js`, "The" at the front doesn't count, and spellings such as Hip-Hop and hip hop share a group. Search and letter headings appear from 11 songs. The columns come from a container query, and without one the list falls back to two lines a song.
- **Genre:** from `song.ini` or .sng details, else from the chart. Songs added before genres existed only have the chart's (`song.ini` was never kept), so the glove box has Details to set it by hand.
- **Drums:** lanes are red, yellow, blue, green, kick (`KIT` in `core.js` gives the colours). Each pad is a note of its own with `padHit()`, never a chord, and a hit never writes off an earlier note. Keys go by position, controller buttons by colour, any strum is the kick. The kick is drawn as a bar.
- **Your instrument's track:** `buf.gtr` is the part being played, whichever it is, and `buf.band` the rest. `stems()` picks the files. `buf.own` says how a mix was split.
- **Drawing:** one 2D canvas. Backdrop, palms, notes and score panel are painted once and stamped. Avoid adding paths, gradients or text to the per-frame code. `draw()` is given the time one refresh ahead, because that is when the frame is seen. `pace()` lowers the resolution if frames run late.
- **Combo show:** at 10, 20, 30 and 50 notes in a row it adds stars, stripes beside the road, longer stripes and sunbeams, and a miss takes it all away. `SHOUT` ("Key Board Warrior", spelled the way the owner asked for) appears after 30 in a row and 10 seconds without a miss, then every 30 seconds. `prepare()` paints everything once and fits the words into the sky, clear of the notes. `S.combo` switches it off, `still()` leaves out the stars and dashes and keeps the beams and the words from moving.
- **Measuring drawing cost:** counting frames hides it, and timing whole pictures is erratic (it once blamed the stripes for 3 ms that were not theirs). Draw just the thing in question a few hundred times, copy the canvas to a fresh one and read a pixel back, so the clock stops when the graphics chip has finished, and compare mixed rounds.
- **Modes:** `G.mode` is `play`, `rec` or `prev` (chart maker recording and preview).
- **Memory:** one song is decoded at a time, and its stems are mixed to two buffers (your part and the band) as they decode.
- **Soundtrack:** recorded by the worker on first use and kept in the `audio` store as `ost1:<id>` (`ost1:<id>:bass` and `:drums` for the other parts, recorded when first picked). `DRUMS` and `BASS` in `soundtrack.js` feed both the synth and the notes. Change the `ost1` prefix if the sound changes. `builtin` keeps the original's notes so old scores still count.
- **Storage:** IndexedDB `pshred` v3. `songs` holds info and charts, `audio` holds audio by song id, `parts` holds pieces of unfinished downloads. Settings and best scores are in localStorage `pshred`. Changes must keep old libraries loading.
- **Downloads:** 512 KB range requests, each saved as it lands, retried with growing delays, resumed on start. They hold still while a song is playing. Other sites must allow cross-origin requests.
- **Offline:** the service worker installs all files or none, answers from the saved copy only, and never refreshes in the background. If a save fails, `setup()` in `main.js` tries again with growing gaps and when the signal returns, never during a song, and keeps the files that arrived. `setup()` also calls `reg.update()` once each time the game opens, because browsers may not look for a new version by themselves. A new version waits for the player to accept it on the dashboard.
- **Backup:** a plain uncompressed zip with `passenger-shred.json` as the index.

## Songs
Don't commit or deploy commercial recordings or ripped charts. The site ships only original songs. Players add their own files, which stay on their device.

## Not verified yet
- Never run on a real iPad or with a real guitar controller. Tested in desktop Chromium only.
- Never tried with a real drum kit. Its pads are matched by the usual controller colours (red B, yellow Y, blue X, green A, kick LB).
- iPadOS may not expose some guitars to the browser. A guitar with a keyboard mode is the likely workaround.
- Older iPadOS versions may not decode Ogg or Opus audio.
- Avoid the Fullscreen API on iPad: WebKit bug 311151 reports gamepad buttons 4 to 7 stop working in it.
- `desynchronized` canvas ("Direct drawing") is ignored by Safari as far as we know; the gain is on Chromium.

## Ideas not started
1. More original songs.
2. A fail meter, whammy, extended sustains, cymbal markings, double kick.
