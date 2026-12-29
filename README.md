# SpeedCuberX

Speedcubing trainer for Bluetooth smart cubes, as a macOS app. See [Supported cubes](#supported-cubes).

The sidebar has three groups:

- **Practice**
  - **Reverse moves:** do a few moves, then undo them from memory; each success adds a move.
  - **Muscle training:** finger-trick drills (sexy move, sledgehammer, Sune…), 6 reps per set, timed with turns per second.
  - **Case training:** timed recall of CFOP cases. Pick the sets (F2L, 2-look or full OLL and PLL); the app sets up a random case on your cube and times the algorithm. Times are kept per case.
- **CFOP:** Full solve, Cross, F2L, OLL, PLL. Live 3D cube, guided scramble with arrows and a red glow on wrong turns, automatic splits, pause (Space) and restart (trace back or shortest way). F2L/OLL/PLL set up a random practice case from whatever state your cube is in.
- **Learn:** a guide through CFOP, one chapter per step: Cross, F2L (41 cases), OLL (2-look and all 57) and PLL (2-look and all 21), each case with a demo and a guided try on your cube. The 16 cases of 2-look OLL and PLL are explained one by one: how to spot the case, how to hold it, what the algorithm does, and the parts it is made of. Each of them has a practice ladder on your own cube, untimed: watch it part by part, follow it with arrows, repeat each part, then do it with the letters hidden and at last from the picture alone. The app checks how the case sits and tells you how to turn the top before you start. Five clean runs in a row mark the case as "in the hands". The 16 cases form a path with one case marked as next, and nothing locked. A daily practice of about five minutes (the length is set in Preferences) takes the next case up its ladder and then puts the cases you already know back on your cube, unnamed and at the right intervals, so you recognise them before you turn. "Spot the case" is a short picture quiz for recognition, no cube needed.
- **Progress:** History (chart, +2/DNF, replay) and Achievements.

Cube already scrambled? The app notices when you connect (or press **Solve as is**) and times your solve from its current state, saved under the mode you're in.

Without a cube connected, hold and release space to time like a normal timer.

## Run

```
npm install
npm run dev      # app with instant reload while editing
npm run dist     # builds release/mac-arm64/SpeedCuberX.app
npm run release  # signed, notarized build zipped for a GitHub release
npm test         # cube model + algorithm checks
```

## Updates

The installed app looks for a new release on GitHub when it opens (Preferences → *Update automatically*, on by default), downloads it, checks it against the release checksum and installs it when you quit. Preferences also has **Check for updates** and, once a version is ready, **Restart to update**. The app must sit in a folder you can write to, such as Applications.

To publish a release: merge a change of the version in `package.json` to main. The Release workflow (`.github/workflows/release.yml`) then builds, signs, has Apple check and publishes it, after the owner approves the run; the signing secrets it needs are listed at the top of that file.

By hand, from a Mac that holds the certificate: bump the version, run `npm run release` (builds the app signed with the Developer ID certificate, has Apple notarize it and writes `release/SpeedCuberX-<version>-mac-arm64.zip`), then attach that zip to a GitHub release tagged `v<version>`. `scripts/release.sh` lists what the Mac needs for signing.

If `npm install` skips Electron's download (install scripts disabled), run `node node_modules/electron/install.js`.

## Connecting the cube

Click **Connect cube** with the cube awake (turn it a bit). The app picks the first supported cube it finds, with no device picker.
These cubes encrypt their data with the cube's Bluetooth address. The app reads it from the cube automatically; if that fails it asks once and remembers it.
After the first connection it reconnects by itself when the app opens or the cube wakes up (Preferences → *Connect when the app opens*).

Hold the cube the way you like: under Preferences → *My Cube* → *Cube orientation*, pick the colour on top and the colour facing you (white on top and green in front by default). Scramble and setup moves are shown for that hold, and the 3D cube turns with it. By default the cube is shown turned over while solving, so the cross is on the bottom.

The app can say each turn aloud as you make it ("R", "R prime", "U two"): switch on Preferences → *Sound* → *Speak moves*. It is off by default. When you turn fast it skips turns rather than fall behind.

If the app and your real cube disagree, press **Sync** (reads the cube's state) or, with the real cube solved, **My cube is solved**.

## Supported cubes

The connection uses the open-source [gan-web-bluetooth](https://github.com/afedotov/gan-web-bluetooth) library, so the app works with the cubes that library supports:

- GAN356 i Carry 2 (the cube this app is developed and tested with)
- GAN356 i Carry, GAN356 i Carry S, GAN356 i 3
- GAN12 ui, GAN12 ui FreePlay, GAN12 ui Maglev
- GAN14 ui FreePlay
- GAN Mini ui FreePlay
- Monster Go 3Ai
- MoYu AI 2023

Only the first one is tested by the author; reports about the others are welcome.

## Code

- `src/cube.js`: 54-sticker cube model; moves are derived from geometry, phases (cross / first layer / F2L / OLL / solved) work for any face.
- `src/session.js`: scramble → inspection → solve flow, split detection, timing from the cube's clock (csTimer-style linear fit).
- `src/gan.js`: wrapper over [gan-web-bluetooth](https://github.com/afedotov/gan-web-bluetooth).
- `src/speech.js`: the words for each move and the voice that says them (built-in speech, no audio files).
- `src/view3d.js`: three.js cube; `src/net.js`: flat net and case diagrams.
- `src/style.css`: also holds the shared form controls: `<input type="checkbox" class="switch">`, `<select class="select">` and the info tip `<button class="info-tip" data-tip="…">i</button>`. Use these instead of plain checkboxes and selects.
- `electron/main.cjs`: window, auto-selects the cube instead of Chrome's picker, grants the user gesture for auto-connect.

In dev, `__debug.fakeCube()` then `__debug.turns("R U R' U'")` in DevTools simulates a cube.

## License

MIT, see [LICENSE](LICENSE).

SpeedCuberX is an independent project. It is not affiliated with, sponsored by or endorsed by any cube manufacturer. Product and brand names are the trademarks of their owners and appear here only to say which cubes the app works with.
