# NeonFlow Rhythm

NeonFlow Rhythm is a cyberpunk-styled 4-key rhythm game built with React and Vite.
It includes preset tracks, local procedural chart generation, keyboard timing,
hold notes, scoring, calibration, and a neon arcade interface.

## Features

- 4-lane rhythm gameplay with tap and hold notes
- Built-in preset charts across multiple difficulties
- Local procedural chart generation for quick replay variety
- Timing calibration, scroll speed, lane opacity, and hit sound settings
- Web Audio based timing and feedback
- Static build ready for GitHub Pages

## Controls

Use `D`, `F`, `J`, and `K` for the four lanes.

## Local Development

Prerequisites: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Build the production version:

```bash
npm run build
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

MIT License. See [LICENSE](LICENSE).
