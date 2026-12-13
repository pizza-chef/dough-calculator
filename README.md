# Dough Calculator

A mobile-first pizza dough calculator. Enter how many dough balls you want, their weight and your
formula (hydration, salt, instant dry yeast, optional whole wheat, oil, sugar/honey and diastatic
malt), and it shows exactly how much of each ingredient to weigh out. It supports direct doughs and
two preferments: **poolish** (100% hydration) and **biga** (55% hydration), with a full preferment
and final-mix breakdown. Your inputs are autosaved, and you can keep a list of your favourite doughs.

It runs entirely in the browser (no backend). Built with Svelte 5 (runes), Vite and TypeScript.

**Live:** https://pizza-chef.github.io/dough-calculator/

The full spec and task list are in [`TASKS.md`](TASKS.md).

## Requirements

- Node.js 22 and npm 10

## Run locally

```sh
npm install
npm run dev        # dev server at http://localhost:5173/dough-calculator/
```

## Test

```sh
npm run check      # svelte-check + TypeScript
npm test           # Vitest unit and component tests
npx playwright install chromium   # once
npm run test:e2e   # Playwright e2e tests against the built app (mobile + desktop)
```

## Verify

```sh
npm run verify
```

Runs Vitest and Playwright (with screenshots and videos) and generates the proof report
[`docs/VERIFICATION.md`](docs/VERIFICATION.md), which shows every functional requirement with its
passing tests, screenshots and videos.

## Build

```sh
npm run build      # outputs to dist/, served under /dough-calculator/
npm run preview    # serve the build at http://localhost:4173/dough-calculator/
npm run icons      # re-render the PNG app icons from public/icon.svg (after editing it)
```

Every push to `main` is built and deployed to GitHub Pages by `.github/workflows/deploy.yml`.
