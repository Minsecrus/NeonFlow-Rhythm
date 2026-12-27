# NeonFlow Rhythm

NeonFlow Rhythm is a cyberpunk-styled rhythm game for 4 or 6 keys, built with React and Vite.
It includes an auto-charter that turns your own audio files into playable charts,
preset tracks, local procedural chart generation, keyboard timing, hold notes,
scoring, calibration, and a neon arcade interface.

## Features

- Auto-charter: import an audio file and play it on four difficulties
- Six public domain recordings to try it on, charted the moment you open them
- 4-lane rhythm gameplay with tap and hold notes, and a 6-key mode for songs
- Accuracy, grades and your best score for every song, difficulty and key mode
- Plays on phones and tablets with multi-touch, upright or sideways
- Built-in preset charts across multiple difficulties
- Local procedural chart generation for quick replay variety
- Timing calibration, scroll speed, lane opacity, and hit sound settings
- Web Audio based timing and feedback
- Static build ready for GitHub Pages

## Controls

Use `D`, `F`, `J`, and `K` for the four lanes, and `S`, `D`, `F`, `J`, `K`, and `L` for
six. Both sets can be changed in Settings.

On a touch screen, tap anywhere in a lane, at any height. Keep your finger down for
hold notes. Phones often play sound late, so run the calibration wizard in Settings
once, with the headphones or speaker you play with.

## Six Keys

Choose **6 Keys** on the setup screen of an imported song or a bundled recording. The
rhythm stays that of the 4-key chart. Hard and Expert add two notes for one hand and
three-note chords. Preset tracks and random charts have four lanes, and so does
everything on touch screens.

## Scores

A Perfect counts fully for accuracy, a Good counts half. A hold is judged twice, at its
start and at its end. Grades start at 95% (S), 90% (A), 80% (B) and 70% (C).

Best scores are kept in this browser, separately for each song, difficulty, key mode and
tempo setting. The tutorial and random charts have no record. Removing an imported song
also removes its scores.

## Playing Your Own Music

Choose **Import Audio** on the main menu, or drop a file onto the menu. Any format
your browser can decode works, such as MP3, WAV, OGG, FLAC or M4A, from 5 seconds
to 12 minutes and up to 200 MB.

The song is analyzed in a background worker inside your browser. It is never
uploaded. Imported songs are kept in this browser's storage, so they are still in
the Song Library after a reload.

- If the beat feels twice too fast or too slow, switch the tempo to `1/2x` or `2x`.
- **New Pattern** keeps the rhythm and deals the lanes again.
- If every hit reads early or late, run the calibration wizard in Settings.

The code lives in `services/autochart`: `analyze.ts` finds the beats and attacks,
and `chartGenerator.ts` turns them into notes.

## Local Development

Prerequisites: Node.js 20 or newer. Running the tests needs Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Build the production version:

```bash
npm run build
```

Run the tests of the auto-charter and the score records:

```bash
npm test
```

Preview the production build locally:

```bash
npm run preview
```

## Deployment

This repository is configured to deploy the Vite production build to GitHub Pages
through GitHub Actions. Pushes to `main` run the workflow in
`.github/workflows/deploy-pages.yml`.

In the repository settings, set GitHub Pages to use **GitHub Actions** as the
deployment source.

## License

MIT License. See [LICENSE](LICENSE). The recordings in `public/songs` are in the
public domain or CC0, see [CREDITS.md](public/songs/CREDITS.md).
