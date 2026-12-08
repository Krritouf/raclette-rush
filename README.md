# Raclette Rush

A cheese wheel races down the mountain: one button, jump. Vite + TypeScript, Canvas 2D,
Web Audio. The original one-file prototype is kept in `prototype/`.

Every command runs in this folder.

**Play it:** https://krritouf.github.io/raclette-rush/ — every push to `main` runs the unit tests, builds
the game and publishes it there (`.github/workflows/pages.yml`).

| Command | What it does |
|---------|--------------|
| `npm run dev` | The game on a local server, reloaded on every change |
| `npm run build` | `dist/`: the build to ship (and to wrap for Android) |
| `npm run build:single` | `dist-single/index.html`: the whole game in one file |
| `npm run test:unit` | Vitest: terrain, run, missions, save, translations |
| `npm run test:e2e` | Playwright on the single file: boot, a run, the tutorial, the settings |
| `npm run smoke` | The boot check alone |
| `npm run sim` | The balance bot: distance and potatoes per Quick Game, and how it does on each Adventure level |
| `npx playwright test --config tools/shots.config.ts` | Screenshots of every screen into `qa/evidence/` |
| `npm run art` | The art sheets as PNG into `design/art/`, and the app icons into `public/` |

## Layout

```text
data/         every gameplay value: config.json, levels.json, cheeses.json, accessories.json, missions.json
design/       game-brief.md, art/ (the art sheets)
src/game/     the rules, with no drawing: terrain, run, missions, save, daily, ghost, rng
src/render/   art.ts (every shape, Canvas 2D paths, no image files), world.ts, fx.ts
src/screens.ts, src/ui.ts   the menus and the HUD
src/main.ts   the loop, input, sound and save, put together
tests/        unit/ (Vitest) and integration/ (Playwright)
public/       the web app's manifest and icons (folder build only): added to the home screen, the game opens full screen
tools/        the balance bot, the screenshots, the art sheets
```

## Address options (for tests)

`?manual=1` (only `window.game.step()` moves the game), `?seed=<n>`, `?tutorial=0|1`,
`?lang=fr|en`, `?scene=shop|missions|settings|levels|play`, `?level=<n>` (straight into Adventure level n, open or not, the secret one included).

`npx playwright test --config tools/shots.config.ts -g fun` takes the screenshots of the fun
additions alone (`qa/evidence/fun-*.png`).
