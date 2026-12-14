# Dough Calculator — Task List

A mobile-first pizza dough calculator. Frontend only (no backend), built with **Svelte 5** (runes) + Vite + TypeScript, in the public repo `pizza-chef/dough-calculator`, hosted on GitHub Pages.

Work through the phases in order. **Every phase ends with a test gate. Do not start the next phase until every item in the gate passes.** Tick each checkbox (`- [x]`) as soon as it is done, and commit the ticked file along with the work.

Two rules apply across all phases:
- **Every functional requirement (FR-01 … FR-23, see section 1) must be proven by passing tests and visual proof** (screenshots, plus videos for multi-step flows) in a generated report, `docs/VERIFICATION.md`.
- **The agent that writes the code and opens the PR never reviews it.** A separate review agent does the PR review (Phase 7).

---

## 1. Spec and decisions

### Stack
- Vite + Svelte 5 + TypeScript from the `svelte-ts` template (plain Vite app, not SvelteKit, because there is no routing or server).
- Svelte 5 runes only (`$state`, `$derived`, `$effect`, `$props`, `$bindable`), event attributes (`onclick`, `oninput`) and callback props. No legacy `export let`, `$:`, `on:click` or `createEventDispatcher`. Enforce it with `compilerOptions: { runes: true }` in `svelte.config.js`.
- Shared state lives in `src/lib/state.svelte.ts`. Svelte module rules: a `$derived` cannot be exported directly, a `$state` variable that gets reassigned cannot be exported, and `$effect` can only be created during component init (or inside `$effect.root`). So export one class instance (or object) whose fields are `$state` / `$derived`, for example `class DoughState { inputs = $state(loadInputs()); result = $derived(calculateDough(this.inputs)); }`, and start autosave from `App.svelte`. Copy state with `$state.snapshot()` before saving it or adding it to the saved list (`structuredClone` throws on state proxies, and storing the live object links the saved entry to the form).
- Vitest for unit and component tests (jsdom + `@testing-library/svelte` v5 or later, which supports Svelte 5), and `svelte-check` for type checks. Add the `svelteTesting()` plugin from `@testing-library/svelte/vite` to the Vite config: it adds the `browser` resolve condition (without it Svelte loads its server build and `render` fails with "`mount(...)` is not available on the server") and auto-cleanup. Put the `test` block in `vite.config.ts` and import `defineConfig` from `vitest/config`, so `npm run check` accepts it.
- No UI framework. Plain CSS with custom properties.
- Vite `base` is `/dough-calculator/`, so the site works at `https://pizza-chef.github.io/dough-calculator/` (dev and preview also serve under `/dough-calculator/`).
  - The existing Pages site at `pizza-chef.github.io/dcainpruis.github.io/` must not be affected. Project sites each get their own path, so there is no conflict. Do not create or touch a `pizza-chef.github.io` user-site repo or the `dcainpruis.github.io` repo.

### GitHub notes
- Environment: Windows, Node 22, npm 10, gh logged in as `pizza-chef`. Git pushes go over SSH, so `origin` must be `git@github.com:pizza-chef/dough-calculator.git`.
- The gh token has no `workflow` scope. Pushing `.github/workflows/*` over SSH is fine, but `gh pr merge` on a PR that adds workflow files may be refused. Phase 7 has the fallback. Do not change token scopes.
- One account opens and reviews the PR, and GitHub does not allow approving your own PR. Post review findings as PR comments or a `gh pr review --comment` review.

### Units and terms
- All weights are in grams. All percentages are **baker's percentages** (relative to total flour weight = 100%) unless stated otherwise. Inputs hold percentages as entered (65 means 65%); the engine divides by 100.
- **Hydration** = total water / total flour, counting the preferment's flour and water. Oil, honey and other liquids are not counted as water.
- Yeast is **instant dry yeast (IDY) only**. No type conversion.

### Inputs and defaults
| Input | Default | Allowed range | Step | Notes |
|---|---|---|---|---|
| Dough type | Direct | Direct / Poolish / Biga | — | segmented control |
| Number of dough balls | 4 | 1–100, whole number | 1 | |
| Dough ball weight (g) | 250 | 50–2000 | 10 | |
| Bowl residue (%) | 0 | 0–10 | 0.5 | extra dough to cover what sticks to the bowl |
| Hydration (%) | 65 | 50–100 | 1 | total water / total flour |
| Whole wheat (%) | 0 | 0–100 | 5 | share of total flour; the rest is white (main) flour |
| Salt (%) | 2.8 | 0–5 | 0.1 | |
| Yeast, IDY (%) | 0.3 | 0–3 | 0.05 | Direct dough only. Total yeast. |
| Oil (%) | 0 | 0–10 | 0.5 | final mix |
| Sugar / honey (%) | 0 | 0–10 | 0.5 | final mix |
| Diastatic malt (%) | 0 | 0–3 | 0.1 | final mix |
| Preferment (% of total flour) | Poolish 30, Biga 50 | 1–100 | 5 | poolish/biga only; kept separately per type |
| Preferment yeast (% of preferment flour) | Poolish 0.1, Biga 0.4 | 0–3 | 0.05 | poolish/biga only; kept separately per type |
| Final-mix yeast (% of total flour) | 0 | 0–3 | 0.05 | poolish/biga only, yeast added in the final mix |

- Steps only apply to the − / + buttons. Any typed value inside the range is valid.
- The preferment's hydration is fixed: **poolish 100%**, **biga 55%**. Show it read-only.
- Poolish and biga each keep their own preferment % and preferment yeast %. Switching dough type only changes which set is shown and used; nothing is reset, so Poolish → Biga → Poolish or Poolish → Direct → Biga always shows that type's own values. Every other field is shared and keeps its value. Loading a saved dough sets every field exactly as saved and never applies defaults (except for fields missing from old or bad data, see Storage).

### Calculation model (pure functions, no UI)
```
D  = balls × ballWeight × (1 + residue%)             total dough to make
Yt = Direct:     yeast%
     Preferment: prefYeast% × pref% + finalYeast%    total yeast as baker's %
S  = 1 + hydration% + salt% + Yt + oil% + sugar% + malt%
F  = D / S                                           total flour
Water = F × hydration%; Salt = F × salt%; Yeast = F × Yt; oil, sugar, malt the same way
WholeWheat = F × ww%;   White = F − WholeWheat
```
Preferment (poolish/biga):
```
PF.flour = F × pref%
PF.white = min(PF.flour, White);   PF.ww = PF.flour − PF.white
PF.water = PF.flour × (1.00 poolish | 0.55 biga)
PF.yeast = PF.flour × prefYeast%
```
- **The preferment uses the main (white) flour.** If `PF.flour > White` (for example 100% biga with 20% whole wheat), the preferment uses all the white flour and takes the shortfall from whole wheat. Show a short note when this happens.

Final mix = all of the preferment +
```
flour (white) = White − PF.white
flour (WW)    = WholeWheat − PF.ww
water         = Water − PF.water          (must be ≥ 0, see validation)
yeast         = F × finalYeast%
salt, oil, sugar, malt                    (all go in the final mix)
```
- Floating point: `Water − PF.water` can come out as a tiny negative (about −1e-13 g) when the poolish % equals the hydration %. Treat anything within 1e-9 g of 0 as exactly 0 before checking or displaying, so it never triggers the error or shows `-0.00`.

### Validation
- An empty, non-numeric or out-of-range input shows an inline message on that field. Results show "—" instead of numbers, and nothing throws.
- Fields hidden for the current dough type are not validated (direct yeast for poolish/biga; preferment fields and final-mix yeast for direct), so a bad hidden value never blanks the results.
- If the preferment holds more water than the whole dough (`PF.water > Water`, with the tolerance above), show an error on the preferment % field with the largest preferment % that works, `max pref% = hydration% / prefHydration`, capped at 100 and rounded **down** to 1 decimal so the suggested value always works. Results show "—". Examples: 100% poolish needs ≥ 100% hydration, so at 65% hydration the poolish cap is 65%; at 50% hydration the biga cap is 90.9%.
- If final-mix water is exactly 0, that is valid.

### Output
- **Totals** card: total flour (white / whole wheat split when WW > 0), water, salt, yeast, oil / sugar / malt (only rows that are not 0), total dough weight, and the target ball weight (with "+ x% residue" when residue > 0).
- For preferments, also show:
  - **Preferment** card: flour (with split if it uses whole wheat), water, yeast, total preferment weight, and its hydration.
  - **Final mix** card: preferment (all of it), flour (white / WW), water, salt, yeast, extras, and the total. Rows that are 0 are hidden.
- Display rounding: ≥ 100 g → whole grams; 10–100 g → 1 decimal; < 10 g → 2 decimals. Pick the band from the value **after** rounding, so 9.999 shows `10.0` and 99.96 shows `100` (not `10.00` / `100.0`). Calculate with unrounded numbers; round only for display.
- Numbers use the browser's decimal separator (`Intl.NumberFormat` with `navigator.language`, no thousands grouping so 1000 g never reads as `1.000`). `formatGrams(n, locale)` takes the locale as a parameter so tests do not depend on the machine's locale.

### Worked examples (use as unit-test fixtures)
1. **Direct**: 4 × 250 g, 65% hydration, 2.8% salt, 0.3% yeast, no residue or extras:
   F = 594.884, water = 386.675, salt = 16.657, yeast = 1.785 (sum = 1000).
   Displayed (`en`): flour 595 g, water 387 g, salt 16.7 g, yeast 1.78 g.
2. **Poolish 30%**: same batch, 65% hydration, 2.8% salt, preferment yeast 0.1%, final-mix yeast 0.05%:
   F = 595.664; PF flour = water = 178.699, PF yeast = 0.179; final flour = 416.964, final water = 208.482, salt = 16.679, final yeast = 0.298.
   Displayed (`en`): preferment 179 g flour, 179 g water, 0.18 g yeast; final mix 417 g flour, 208 g water, 16.7 g salt, 0.30 g yeast.
3. **Biga 100%, 20% whole wheat**: same batch, 65% hydration, 2.8% salt, preferment yeast 0.4%, final-mix yeast 0:
   F = 594.530 (white 475.624, WW 118.906); PF flour = 594.530 (all 475.624 white + 118.906 WW, shortfall note shown), PF water = 326.992, PF yeast = 2.378; final flour = 0, final water = 59.453, salt = 16.647 (sum = 1000).

### Saved doughs (localStorage)
- **Autosave**: the current inputs are saved on every change and restored when the app opens.
- **Saved doughs** (history of your common doughs): save the current inputs under a name. Each entry has an id, name, inputs and a last-used time. The list is sorted by last used (newest first) and shows a one-line summary, for example `Biga 50% · 65% · 4 × 250 g`. Each entry can be loaded, overwritten with the current inputs, renamed, and deleted (with confirmation). Loading updates "last used". Save and overwrite are disabled while the inputs are invalid.
- Storage: versioned key (for example `dough-calculator:v1`). Parse safely. Corrupt or unknown data falls back to defaults and never crashes: missing or invalid fields in the current inputs take their default, and an invalid saved entry is dropped without losing the valid ones. If localStorage is unavailable or throws (for example private mode or quota full), the app still works and shows a small notice that saving is off.

### Mobile and accessibility
- Mobile-first, one column, centred with a max width (about 560 px) on larger screens. No horizontal scrolling at 320 px.
- While scrolling the inputs, a compact sticky bar at the bottom shows the key totals (flour, water, salt, yeast, or "—") and links to the full results. It must never hide a control.
- Viewport meta `width=device-width, initial-scale=1, viewport-fit=cover`; pad the page and the sticky bar with `env(safe-area-inset-*)`. Do not disable pinch-zoom (no `maximum-scale` or `user-scalable=no`).
- Tap targets are at least 44 × 44 px. Number fields are `type="text"` with `inputmode="decimal"` (balls: `inputmode="numeric"`), **not** `type="number"`, which changes value on mouse-wheel scroll, rejects a decimal comma in some browsers and reports partial input as empty. They:
  - accept `,` or `.` as the decimal separator, keep the raw text while typing (so `2,` or an empty field is not overwritten) and reformat on blur;
  - have − / + stepper buttons with `touch-action: manipulation` (fast taps don't zoom) that clamp to the range and round to the step (never `0.30000000000000004`);
  - use at least a 16 px font so iOS does not zoom on focus.
- Every input has a visible `<label>`. Errors are linked with `aria-describedby`. Colour contrast meets WCAG AA.
- Light and dark themes follow `prefers-color-scheme`.
- Results should be easy to read while baking: large numbers, clear grouping.
- Confirmations (delete, reset) and the save-name field are in the page, not `window.confirm` / `window.prompt`, which are clumsy on phones and block browser automation.

### Out of scope
- Backend and accounts, cloud sync, unit conversion (oz), yeast-type conversion, fermentation schedules, offline service worker, keep-screen-awake.

### Functional requirements
Each one must be proven (see "Testing and proof" below). Keep this list and `docs/functional-requirements.json` in sync.

| ID | Requirement |
|---|---|
| FR-01 | Choose the dough type: Direct, Poolish or Biga. |
| FR-02 | Set the number of dough balls and the ball weight; every quantity scales with them. |
| FR-03 | Bowl residue % adds extra dough to the batch. |
| FR-04 | Hydration is adjustable; total water = total flour × hydration, counting the preferment's water. |
| FR-05 | Flour is white only by default; an optional whole-wheat % splits the flour into white and whole wheat. |
| FR-06 | Salt % and instant dry yeast % are adjustable. |
| FR-07 | Optional oil, sugar/honey and diastatic malt (baker's %), shown in the results only when not 0. |
| FR-08 | Poolish preferment at a fixed 100% hydration, with adjustable preferment % (of total flour, up to 100%), preferment yeast and final-mix yeast. |
| FR-09 | Biga preferment at a fixed 55% hydration, with the same adjustments, including 100% biga. |
| FR-10 | The preferment uses the main (white) flour; if it needs more than the white flour, the shortfall comes from whole wheat and a note says so. |
| FR-11 | Full quantities are shown: totals, plus preferment and final-mix breakdowns for poolish and biga, with the display rounding rules. Preferment + final mix equals the totals. |
| FR-12 | Invalid or out-of-range inputs show an inline error and the results show "—"; a preferment holding more water than the dough shows the largest preferment % that works. |
| FR-13 | Poolish and biga each remember their own preferment settings when switching dough type. |
| FR-14 | The current inputs are autosaved and restored after a reload. |
| FR-15 | Saved doughs: save under a name, list sorted by last used with a summary line, load, overwrite, rename and delete (with confirmation); they persist across reloads. |
| FR-16 | Corrupt saved data or unavailable storage never breaks the app; a notice shows when saving is off. |
| FR-17 | Reset to defaults (with confirmation) resets the inputs and keeps saved doughs. |
| FR-18 | Mobile layout: works at 320 px and 375 px wide with no horizontal scroll, 44 px tap targets, 16 px+ inputs and a sticky summary bar that never hides a control. |
| FR-19 | Number entry accepts a decimal comma or dot; − / + steppers clamp to the range and round to the step. |
| FR-20 | Light and dark themes follow the system setting. |
| FR-21 | Accessible: visible labels, errors linked with `aria-describedby`, keyboard-operable dough-type control. |
| FR-22 | Add to Home Screen: web manifest and icons load under `/dough-calculator/`. |
| FR-23 | Hosted at `https://pizza-chef.github.io/dough-calculator/`, deployed on every merge to `main`; the existing `dcainpruis.github.io` site is unaffected. (Proven after deploy, Gate 7.) |

### Testing and proof
- **Tag tests with FR IDs.** Every test that proves a requirement starts its name (or its `describe`) with the ID or IDs, for example `test('FR-08 FR-11 poolish 30% shows preferment and final mix', …)`. This applies to Vitest unit and component tests and to Playwright tests.
- **Proof needed for each FR**: at least one passing automated test, and at least one Playwright screenshot of the feature working in the real built app. Multi-step flows (FR-13, FR-14, FR-15, FR-17, FR-19) also get a numbered screenshot sequence (step 1, 2, 3 …, which GitHub shows inline) and a `.webm` video. FR-23 is marked `"proof": "post-deploy"` and is proven in Gate 7.
- **E2E setup**: `@playwright/test` with Chromium only (`npx playwright install chromium`). The `webServer` runs `npm run build && npm run preview -- --port 4173 --strictPort`, with `baseURL` `http://localhost:4173/dough-calculator/`. Two projects: `mobile` (375 × 812, `isMobile`, `hasTouch`, `deviceScaleFactor: 2`) and `desktop` (1280 × 800). FR-18 also checks 320 × 568. FR-20 uses `page.emulateMedia({ colorScheme: 'dark' })`.
- **Screenshots** focus on the relevant part of the page (element screenshots or a clipped region) and show real values, for example the results cards after entering worked example 2. Attach each with `testInfo.attach(name, { path, contentType: 'image/png' })` so it shows up in the JSON and HTML reports. **Videos**: `video: 'on'` when `PROOF=1` is set, otherwise `'retain-on-failure'`.
- **The report is generated, never hand-edited.** `scripts/verification-report.mjs`:
  - reads the FR list from `docs/functional-requirements.json` (`id`, `title`, optional `proof`), the Vitest JSON results and the Playwright JSON results;
  - copies each FR's screenshots and videos into `docs/verification/` with stable names (for example `FR-08-poolish-mobile.png`);
  - writes `docs/VERIFICATION.md`: the run date and commit, a summary table (FR, requirement, unit / component / e2e test counts, ✅/❌, proof links), then one section per FR listing its passing tests, embedding its screenshots and linking its videos;
  - exits non-zero if any FR (other than `post-deploy` ones) has no passing test, any failing test, or no screenshot.
- **`npm run verify`** runs Vitest with JSON output, then `PROOF=1` Playwright with JSON output (all projects), then the report script. `npm run test:e2e` runs Playwright alone.
- Keep `docs/verification/` reasonably small (aim for under 15 MB): commit the PNGs and only the flow videos. `test-results/` and `playwright-report/` are git-ignored.

---

## 2. Tasks

### Phase 0 — Repo and scaffold
- [x] Public repo `pizza-chef/dough-calculator` created, `origin` set to `git@github.com:pizza-chef/dough-calculator.git`, and `TASKS.md` committed and pushed to `main` (done during planning; do not recreate it).
- [x] Create a feature branch (for example `feat/dough-calculator`). All further work happens on it and reaches `main` through one PR (Phases 6–7).
- [x] Scaffold in a temp folder outside the repo with `npm create vite@latest <temp-folder> -- --template svelte-ts` (decline any "install and start now" prompt), then copy the files into the repo root. Never let the CLI empty the repo folder: it would delete `TASKS.md`.
- [x] Run `npm install` and commit `package-lock.json` (CI uses `npm ci`).
- [x] Remove the Vite demo content (counter, logos, demo CSS). Leave a minimal `App.svelte` with an `<h1>`.
- [x] Set `base: '/dough-calculator/'` in `vite.config.ts` and `compilerOptions: { runes: true }` in `svelte.config.js`.
- [x] Add Vitest, jsdom and `@testing-library/svelte` as dev dependencies, with the `test` block (`environment: 'jsdom'`) and `svelteTesting()` plugin described under Stack. npm scripts: `dev`, `build`, `preview`, `check` (keep the template's svelte-check + tsc script), `test` (`vitest run`).
- [x] Smoke test `src/App.test.ts`: renders `App.svelte` and finds the `<h1>`. This proves component tests work before Phase 3.
- [x] Add Playwright per "Testing and proof" (`playwright.config.ts`, `e2e/` folder, `npx playwright install chromium`), and make Vitest ignore `e2e/`. Smoke e2e `e2e/smoke.spec.ts`: the app shell loads at `/dough-calculator/` on both projects with no console errors, and it attaches a screenshot.
- [x] Make sure `.gitignore` covers node_modules, dist, coverage, `test-results/` and `playwright-report/`. Replace the template `README.md` (what it is, live URL, how to run, test, verify and build).
- [x] **Gate 0**: `npm ci`, `npm run check`, `npm test` (smoke test passes), `npm run build` and `npm run test:e2e` (smoke e2e passes on mobile and desktop) all succeed. Stop any running dev/preview server first, because on Windows it locks files in `node_modules`. Open the smoke screenshot (read the PNG) and confirm it shows the app shell, not an error or blank page.

### Phase 1 — Calculation engine (`src/lib/dough.ts`)
- [x] Types: `DoughType`, `DoughInputs` (with separate poolish and biga preferment settings), `DoughResult` (totals, preferment, final mix, notes, errors).
- [x] Default inputs and per-type preferment defaults as exported constants.
- [x] `parseNumber(text)`: accepts `,` or `.` as the decimal separator and surrounding spaces; returns `null` for empty or invalid text.
- [x] `validateInputs(inputs)` returns field-level errors (range, empty, NaN, whole-number balls) and skips fields hidden for the current type.
- [x] `calculateDough(inputs)` for direct dough.
- [x] Preferment calculation for poolish and biga, including the white-flour-first rule with the whole-wheat shortfall note.
- [x] Preferment water check (with the near-zero tolerance) and the max-preferment-% message.
- [x] `formatGrams(n, locale)` display rounding helper.
- [x] Unit tests (`src/lib/dough.test.ts`):
  - [x] Worked examples 1, 2 and 3 above (to 0.01 g).
  - [x] Ingredient sum always equals the target dough weight (direct, poolish and biga, with and without extras, WW and residue).
  - [x] Preferment + final mix equals the totals for every ingredient, and no quantity is negative.
  - [x] The default inputs pass validation for direct, poolish and biga.
  - [x] Biga 100% at 60% hydration works; poolish 100% at 65% hydration gives the max-% error with 65%; biga 100% at 50% hydration gives 90.9%.
  - [x] Final-mix water exactly 0 is valid: poolish % = hydration % across a range (for example 50–100% in 0.5 steps, several batch sizes) never gives the error and gives final water exactly 0.
  - [x] Whole wheat split: 20% WW with 30% poolish puts all the WW in the final mix; 100% biga with 20% WW takes WW into the preferment and adds the note (example 3).
  - [x] Residue: 5% residue makes the total 5% bigger.
  - [x] Validation: empty, NaN, negative, out-of-range and fractional ball counts are each rejected without throwing; an invalid hidden field does not block the results.
  - [x] `parseNumber`: `"2,8"` and `" 2.8 "` → 2.8, `"65"` → 65, `""`, `"abc"` and `"1.2.3"` → `null`.
  - [x] `formatGrams` with `'en'`: 9.994 → `9.99`, 9.999 → `10.0`, 10 → `10.0`, 99.94 → `99.9`, 99.96 → `100`, 100 → `100`; and `formatGrams(16.68, 'nl')` → `16,7`.
- [x] **Gate 1**: `npm test` all green, `npm run check` clean. Do not start Phase 2 until both pass.

### Phase 2 — State and persistence (`src/lib/storage.ts`, `src/lib/state.svelte.ts`)
- [x] `storage.ts` (plain TypeScript, no runes): safe `load` / `save` with a versioned key, the schema check from the Storage spec, and a detected "storage unavailable" mode.
- [x] Saved-dough operations in `storage.ts` as pure functions on plain arrays: save as new, overwrite, rename, delete, load (updates last used), list sorted by last used, and `summarize(inputs)` for the one-line summary.
- [x] `state.svelte.ts` (see Stack): inputs in `$state`, result as `$derived(calculateDough(inputs))`, the saved list, the storage-unavailable flag, and a `startAutosave()` function that `App.svelte` calls during init (its `$effect` saves `$state.snapshot(inputs)`).
- [x] Unit tests (`src/lib/storage.test.ts`, mock or in-memory localStorage):
  - [x] Round-trip save/load of current inputs.
  - [x] Corrupt JSON, wrong version and missing fields fall back to defaults without throwing; one invalid saved entry is dropped and the others are kept.
  - [x] Storage throwing (unavailable or full) does not crash and reports unavailable.
  - [x] Saved-dough create / rename / overwrite / delete / sort by last used; loading updates last used.
  - [x] Summary line format (`Direct · 65% · 4 × 250 g`, `Biga 50% · 65% · 4 × 250 g`).
- [x] State tests (`src/lib/state.test.ts`): changing an input updates the result; Poolish → Biga → Poolish and Poolish → Direct → Biga each show that type's own preferment values; editing the form after saving does not change the saved entry.
- [x] **Gate 2**: `npm test` all green, `npm run check` clean.

### Phase 3 — UI components (`src/components/`)
- [x] `NumberField.svelte`: label, unit suffix, − / + steppers, `type="text"` + `inputmode`, min / max / step, raw-text editing with `parseNumber`, inline error with `aria-describedby`, 44 px targets, 16 px+ font (see Mobile spec).
- [x] `SegmentedControl.svelte` for dough type (keyboard and screen-reader accessible, radio-group semantics).
- [x] Input sections: **Batch** (balls, ball weight, residue), **Formula** (hydration, whole wheat, salt, yeast or final-mix yeast, oil, sugar/honey, malt; the extras can sit in a collapsible "More ingredients" section), **Preferment** (shown only for poolish/biga: preferment %, preferment yeast %, read-only hydration 100% / 55%).
- [x] Results: Totals, Preferment and Final mix cards per the Output spec; zero rows hidden; notes and errors shown clearly; "—" when inputs are invalid.
- [x] Sticky summary bar (see Mobile spec).
- [x] Saved doughs panel: save (in-page name field, default name from the summary), list with load / overwrite / rename / delete (in-page confirm), save and overwrite disabled while inputs are invalid, empty state, and the storage-unavailable notice.
- [x] "Reset to defaults" button (in-page confirmation; resets the current inputs only, saved doughs are kept).
- [x] Global styles: CSS variables, light and dark themes, readable large result numbers, safe-area padding; viewport meta per the Mobile spec.
- [x] Component tests (`src/components/*.test.ts` and `src/App.test.ts`, `@testing-library/svelte`; jsdom reports `en-US`, so expect `.` decimals):
  - [x] NumberField: steppers change, clamp and round the value; typing `2,8` gives 2.8; an out-of-range value shows the error linked by `aria-describedby`.
  - [x] Switching the dough type shows and hides the Preferment section and cards.
  - [x] Entering the inputs of worked examples 1 and 2 shows their displayed values.
  - [x] Poolish 100% at 65% hydration shows the max-% error, and the results show "—".
  - [x] A saved dough is still listed after unmounting and rendering the app again.
- [x] Playwright e2e specs in `e2e/` covering FR-01 to FR-21 in the real built app, each attaching screenshots per "Testing and proof". At minimum:
  - [x] FR-01, FR-08, FR-09, FR-11: enter worked examples 1, 2 and 3 and assert the displayed values in the Totals, Preferment and Final mix cards; screenshot each.
  - [x] FR-02, FR-03, FR-04, FR-05, FR-06, FR-07: change each input and assert the affected result rows change as expected (extras rows appear only when not 0); screenshot each.
  - [x] FR-10: example 3 shows the whole-wheat shortfall note. FR-12: an out-of-range value shows the inline error and "—"; poolish 100% at 65% shows the max-% error.
  - [x] FR-13 flow: Poolish → Biga → Poolish and Poolish → Direct → Biga keep each type's values (screenshot sequence + video).
  - [x] FR-14 and FR-15 flows: autosave survives a reload; save, rename, overwrite, load, delete with confirm, list order after loading, and persistence across a reload (screenshot sequence + video).
  - [x] FR-16: seed corrupt localStorage before load (`page.addInitScript`) and the app still works; make storage throw and the "saving is off" notice shows.
  - [x] FR-17: reset with confirmation restores defaults and keeps saved doughs (sequence + video).
  - [x] FR-18: at 320 × 568 and 375 × 812, `scrollWidth <= innerWidth`, every button and input is at least 44 × 44 px (measure bounding boxes), input font size ≥ 16 px, and scrolling to each control shows it is not covered by the sticky bar (`elementFromPoint` at its centre is the control); screenshot the top, middle and bottom of the page.
  - [x] FR-19: type `2,8` into salt and see 2.8 used; tap the steppers past the max and see it clamp (sequence + video).
  - [x] FR-20: light and dark screenshots of the same state. FR-21: tab to the dough-type control and change it with the arrow keys; check the label and `aria-describedby` wiring.
- [x] **Gate 3**:
  - [x] `npm test`, `npm run check`, `npm run build` and `npm run test:e2e` (both projects) all pass, with no console errors or warnings during the e2e runs (fail the test on any `console.error` or `pageerror`).
  - [x] Open every screenshot from this phase (read the PNGs) and confirm each one shows what its FR claims: correct numbers, readable layout, nothing cut off or overlapping. Fix anything that looks wrong even if the test passed.

### Phase 4 — Add to Home Screen
- [x] `public/manifest.webmanifest` (name, short name, icons 192 and 512, `start_url` and `scope` = `/dough-calculator/`, display `standalone`, theme and background colours). Vite does not rewrite paths inside the manifest, so icon paths must be relative to it or start with `/dough-calculator/`.
- [x] App icon drawn as an SVG, with the PNGs rendered from it by a small script (for example `sharp` as a dev dependency): 192, 512 and a 180 px `apple-touch-icon`. Link the manifest and icons in `index.html` and add `theme-color` meta for light and dark.
- [x] FR-22 e2e: fetch the manifest and every icon it lists from the preview server (all 200, correct content types), check `index.html` links them under `/dough-calculator/`, and attach a screenshot of the 512 px icon.
- [x] **Gate 4**: `npm run build` and `npm run test:e2e` pass; the built `dist/index.html` references the manifest and icons with the `/dough-calculator/` base path.

### Phase 5 — Verification report (proof of every FR)
- [x] `docs/functional-requirements.json` with FR-01 to FR-23, matching the table in section 1 (FR-23 has `"proof": "post-deploy"`).
- [x] Add the Vitest and Playwright JSON reporters (written to `test-results/`), `scripts/verification-report.mjs` and the `npm run verify` script, per "Testing and proof".
- [x] Check that the report fails properly: temporarily rename an FR tag in one test, run `npm run verify`, confirm it exits non-zero and shows that FR as a gap, then undo the change.
- [x] Run `npm run verify` and commit `docs/VERIFICATION.md` and `docs/verification/`. Link the report from `README.md`.
- [x] **Gate 5**: `npm run verify` exits 0; every FR except FR-23 shows ✅ with at least one screenshot, and the flow FRs have a screenshot sequence and a video. Open `docs/VERIFICATION.md` and every image it embeds (read the PNGs) and confirm each one matches its FR. `docs/verification/` is under about 15 MB.

### Phase 6 — CI and deploy
- [x] `.github/workflows/ci.yml`: on pull request and on push to `main`, run `npm ci`, `npm run check`, `npm test`, `npm run build`, then `npx playwright install --with-deps chromium` and `npm run test:e2e` on Node 22 (`actions/setup-node` with npm cache). Upload `playwright-report/` and `test-results/` as a build artifact on every run (`if: always()`), so the screenshots and videos can be seen for any run.
- [x] `.github/workflows/deploy.yml`: on push to `main` and manual dispatch. Build job: `npm ci`, `npm test`, `npm run build`, then `actions/upload-pages-artifact` with `path: dist`. Deploy job: `actions/deploy-pages`, with `permissions: { contents: read, pages: write, id-token: write }`, `environment: { name: github-pages, url: <deploy step's page_url> }` and `concurrency: { group: pages, cancel-in-progress: false }`.
- [x] Enable Pages with the GitHub Actions source (needed before the first deploy): `gh api -X POST repos/pizza-chef/dough-calculator/pages -f build_type=workflow`. If it answers 409 (already enabled), run the same call with `-X PUT`.
- [x] Push the branch over SSH and open the PR into `main` with `gh pr create --draft`.
- [x] **Gate 6**: CI is green on the PR (unit, component and e2e), the artifact with screenshots is uploaded, and `gh api repos/pizza-chef/dough-calculator/pages` shows `"build_type": "workflow"`.

### Phase 7 — Independent review and merge
The build agent (who wrote the code and opened the PR) **must not review its own PR**. Review is done by a separate review agent that wrote none of the code.
- [x] Build agent: PR description lists every FR with its status and links `docs/VERIFICATION.md` (embed a few key screenshots from `docs/verification/` using `raw.githubusercontent.com` links to the branch) and `TASKS.md`. Mark the PR ready for review, then **stop and hand back** for review.
- [x] Review agent: reviews the full diff against `TASKS.md` (correctness of the dough math, Svelte 5 runes usage, mobile UX, accessibility, tests that actually assert what their FR claims, no gaps hidden in the report). It checks out the branch, runs `npm ci` and `npm run verify` itself, opens the screenshots, and posts its findings on the PR as a `gh pr review --comment` review plus inline comments (no approval possible, see GitHub notes). *(Done: review at 2d3c3c2, 1 blocking + 10 other findings, R1–R11.)*
- [x] Build agent: fixes every finding or answers it on the PR, pushes, re-runs `npm run verify` and commits the regenerated report. *(Done: one commit per finding, head dd6600f; Vitest 103, e2e 80/80.)*
- [x] Review agent: re-checks the fixes and posts a final PR comment saying the PR is OK to merge (or lists what is still open; repeat the last two steps until it is clear). *(Done: "OK to merge", R1–R11 resolved; nits R12 and R13 left for Phase 8.)*
- [x] CI green after fixes; merge with `gh pr merge --merge`. If that is refused for the missing `workflow` scope, merge locally instead: `git checkout main`, `git pull`, `git merge --no-ff <feature-branch>`, `git push origin main` (SSH). GitHub then shows the PR as merged. *(Done: `gh pr merge` worked; merge commit 44d457c.)*
- [x] **Gate 7** (FR-23): the deploy workflow run on `main` succeeds; `https://pizza-chef.github.io/dough-calculator/` loads, shows the worked example 1 values and works at a 375 px viewport (browser tool screenshots; without one, `curl` the page and its assets for 200s and ask the user to check it on their phone); and the existing site `https://pizza-chef.github.io/dcainpruis.github.io/` still loads. *(Done: deploy and CI green on 44d457c. Checked in the browser at 375 px: worked examples 1 and 2 match, autosave survives a reload, no console errors, no horizontal scroll at 320 px. Manifest and icons return 200; the existing site returns 200. Phase 8 makes this check automatic.)*

### Phase 8 — Follow-up: review nits and live-site proof
Same rules as before: a test gate, FR-tagged tests with screenshots, and an independent review by an agent that wrote none of the code.
- [x] **R12**: the sticky summary bar shows its values at full size (1rem, "g" unit at least 0.75rem) whenever they fit. It shrinks only when a displayed total has 5 or more characters before the unit (for example `10577`), or when a value would otherwise overflow. Tests (FR-18):
  - with the default inputs at 320 × 568 and 375 × 812, every summary value has a computed font size of at least 16 px;
  - the existing 320 px huge-totals test still passes with nothing clipped;
  - screenshots of both cases.
  - *(Done: the bar is compact only for totals of 5+ characters or a measured overflow; 3 component tests and 8 new e2e runs, which all fail with the old clamp.)*
- [x] **R13**: the state methods for load, overwrite and rename return `false` when the saved dough no longer exists (for example, deleted in another tab while this tab missed the storage event). The panel then announces "That dough was removed in another tab." instead of "Loaded / Updated / Renamed …", and refreshes the list. Tests:
  - unit tests for the `false` returns;
  - a component test for the message;
  - an FR-15 e2e test with two tabs (delete in tab B, block the storage event in tab A, then load there), with a screenshot.
  - *(Done: focus moves to the next dough's same button; a repeated message is cleared first so it is announced again. 2 unit tests, 1 component test and the e2e test with 4 screenshots per project.)*
- [x] **Build stamp**: the build writes the commit SHA into `index.html` as `<meta name="build-sha" content="…">`, from `GITHUB_SHA` in CI and `git rev-parse HEAD` locally (`dev` if neither is available). It must not change the app's behaviour or the existing tests. *(Done: `scripts/build-sha.ts` (Vite plugin), 4 unit tests and an FR-23 e2e test on the served `index.html` with a screenshot; all existing tests unchanged and passing.)*
- [x] **FR-23 live checks**: `playwright.live.config.ts` and `e2e-live/live.spec.ts`, run with `npm run verify:live`.
  - `baseURL` comes from `LIVE_URL` (default `https://pizza-chef.github.io/dough-calculator/`). There is no `webServer`. It uses the same `mobile` and `desktop` projects, `retries: 2` (for Pages CDN delays), and a JSON reporter writing `test-results/live-results.json`.
  - Tests, each tagged FR-23 and attaching screenshots:
    - the page loads with no console errors;
    - the default inputs show worked example 1's displayed values;
    - Poolish with 0.05% final-mix yeast shows worked example 2's displayed values;
    - the manifest and every icon it lists return 200 with the right content types;
    - no horizontal scroll at 375 px and 320 px;
    - `https://pizza-chef.github.io/dcainpruis.github.io/` returns 200;
    - when `EXPECTED_SHA` is set, the live `build-sha` meta equals it.
  - Vitest and the normal `npm run test:e2e` must not pick up `e2e-live/`.
  - *(Done: 7 tests per project against the live `main`, all passing (14/14), plus the SHA test when `EXPECTED_SHA` is set: 16/16 against a local preview with the right SHA; a wrong SHA fails. The projects moved to `playwright.projects.ts`, shared by both configs. 3 config unit tests. The existing-site screenshot shows the response, not that site's content.)*
- [x] **Report**: `scripts/verification-report.mjs` also reads `test-results/live-results.json` when it exists.
  - FR-23 is ✅ only when its live tests all pass, with screenshots from both projects; the report shows the live URL, the run time and the live build SHA.
  - Without live results it stays ⏳ and `npm run verify` still exits 0. With failing live results it shows ❌ and exits 1.
  - Add `npm run verify:all` (live checks, then `npm run verify`).
  - FR-23 keeps `"proof": "post-deploy"`.
  - *(Done: `npm run verify:all` = `scripts/verify.mjs --live`, which runs `npm run verify:live` first; stale live results are removed at the start of every verify run. The report also flags live tests that run in Vitest or the local e2e run, and live tests without the FR-23 tag. 6 report tests run the script on synthetic results via `VERIFY_REPORT_ROOT`. Checked: `npm run verify` gives 22 of 22 with FR-23 ⏳ (exit 0); `npm run verify:all` gives 23 of 23 (exit 0).)*
- [x] **Deploy workflow**: add a third job, `smoke`, that runs after `deploy`:
  - `npm ci`, `npx playwright install --with-deps chromium`, then `npm run verify:live` with `LIVE_URL` set to the deploy step's `page_url` and `EXPECTED_SHA` set to `${{ github.sha }}`;
  - upload `test-results/` and `playwright-report/` as an artifact (`if: always()`).

  Every deploy then proves FR-23 for the commit it deployed.
  *(Done: the `deploy` job passes `page_url` on as a job output; 3 FR-23 tests check the workflow file. It first runs after the merge, see Gate 8b.)*
- [x] **Gate 8**:
  - `npm ci`, `npm run check`, `npm test`, `npm run build` and `npm run verify:all` all pass. Every FR, FR-23 included, shows ✅.
  - Negative checks, each undone afterwards:
    - `LIVE_URL` pointing at a missing path makes FR-23 ❌ and exits 1;
    - a wrong `EXPECTED_SHA` fails the build-stamp test.
  - Open the new screenshots and check them.
  - Commit the regenerated `docs/VERIFICATION.md` and `docs/verification/`. The live checks run against the currently deployed `main`; that is expected.
  - *(Done at f3ce278: `npm ci`, check, test (124) and build pass. `npm run verify:all` exits 0 with 23 of 23 ✅: unit 89, component 35, e2e 92 and live 14, 7 per project; 226 proof files, 12.2 MB. The live site has no `build-sha` yet, as expected. Negative checks: `LIVE_URL` on a missing path gives FR-23 ❌ and exit 1 (12 of 14 live tests fail; the existing-site check still passes). A wrong `EXPECTED_SHA` fails the build-sha test on both projects, FR-23 ❌, exit 1. Both used only environment variables, and the report was regenerated clean.)*
- [ ] PR into `main` from `fix/review-nits-live-proof`, CI green. Then the independent review agent reviews it, the build agent fixes anything found, and the reviewer re-checks and posts "OK to merge". Then merge.
- [ ] **Gate 8b**: after the merge, the deploy workflow on `main` passes all three jobs. The `smoke` job's live checks pass with the build SHA equal to the merge commit.
