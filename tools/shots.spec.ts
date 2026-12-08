// A screenshot of every screen, driven through window.game (src/hook.ts). See shots.config.ts.
import { test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = (q: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&${q}`;
const out = (name: string): string => resolve('qa/evidence', `${name}.png`);

async function open(page: Page, q: string): Promise<void> {
  await page.goto(url(q));
  await page.waitForFunction(() => typeof window.game?.step === 'function');
  await page.waitForFunction(() => document.fonts.check(`20px 'Lilita One'`) && document.fonts.check(`600 20px 'Fredoka'`));
}
const step = (page: Page, n: number): Promise<void> => page.evaluate(k => window.game!.step(k), n);

/** Presses a button of the screen by its id. */
const tap = (page: Page, id: string): Promise<void> => page.evaluate(i => {
  (window.game!.state as { ui: { buttons: { id: string; action: () => void }[] } }).ui.buttons.find(b => b.id === i)!.action();
}, id);

/** Puts the wheel `before` units ahead of the finish line of the level being played. */
const nearFinish = (page: Page, before: number): Promise<void> => page.evaluate(b => {
  const a = window.game!.state as { run: { finishX: number; m: { x: number; y: number; vx: number; r: number }; terrain: { groundAt(x: number): number; obstacles: unknown[] } } };
  a.run.terrain.obstacles.length = 0;
  a.run.m.x = a.run.finishX - b; a.run.m.y = a.run.terrain.groundAt(a.run.m.x) - a.run.m.r; a.run.m.vx = 600;
}, before);

for (const [tag, w, h] of [['phone', 844, 390], ['portrait', 390, 844], ['desktop', 1280, 720]] as const) {
  test(`screens ${tag}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'seed=11&tutorial=0&lang=fr');
    await step(page, 30);
    await page.screenshot({ path: out(`${tag}-title`) });

    // a Quick Game: jump at every obstacle with a little bot, then look mid-run
    await tap(page, 'quick');
    await page.evaluate(() => {
      const g = window.game!;
      type A = { run: { m: { x: number; vx: number }; terrain: { obstacles: { x: number; hit: boolean; passed: boolean }[] } } };
      for (let i = 0; i < 60 * 9; i++) {
        const a = g.state as A, m = a.run.m;
        const o = a.run.terrain.obstacles.find(o => !o.hit && !o.passed && o.x > m.x);
        g.hold('Space', !!o && o.x - m.x < 40 + m.vx * 0.12);
        g.step(1, false);
      }
      g.step(1);
    });
    await page.screenshot({ path: out(`${tag}-play`) });
    await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(25); });
    await page.screenshot({ path: out(`${tag}-pause`) });
    // back to the run, then roll into everything until the wheel breaks
    await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(25); for (let i = 0; i < 60 * 90 && g.scene === 'play'; i++) g.step(1, false); g.step(90); });
    await page.screenshot({ path: out(`${tag}-over`) });
  });

  test(`adventure ${tag}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    // the level list, with a few levels done
    await open(page, 'tutorial=0&lang=fr');
    await step(page, 30);
    await page.evaluate(() => { (window.game!.state as { save: { stars: number[] } }).save.stars = [3, 2, 1, 2]; });
    await tap(page, 'adventure'); await step(page, 30);
    await page.screenshot({ path: out(`${tag}-levels`) });
    // a level in play: the progress bar
    await open(page, 'tutorial=0&lang=fr&level=5');
    await step(page, 60 * 4);
    await page.screenshot({ path: out(`${tag}-level-play`) });
    // the finish: the wheel crosses the line, the guests cheer
    await nearFinish(page, 180);
    await step(page, 100);
    await page.screenshot({ path: out(`${tag}-feast`) });
    await step(page, 60 * 3);
    await step(page, 90);
    await page.screenshot({ path: out(`${tag}-level-won`) });
    // a level lost
    await open(page, 'tutorial=0&lang=fr&level=6');
    await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 60 * 90 && g.scene === 'play'; i++) g.step(1, false); g.step(60); });
    await page.screenshot({ path: out(`${tag}-level-lost`) });
  });

  test(`menus ${tag}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'scene=shop&tutorial=0&lang=fr');
    await step(page, 30);
    await page.screenshot({ path: out(`${tag}-shop`) });
    await page.evaluate(() => { const g = window.game!; g.press('ArrowRight'); g.step(10); });
    await page.screenshot({ path: out(`${tag}-shop-tomme`) });
    await open(page, 'scene=missions&lang=fr');
    await step(page, 30);
    await page.screenshot({ path: out(`${tag}-missions`) });
    await open(page, 'scene=settings&lang=en');
    await step(page, 30);
    await page.screenshot({ path: out(`${tag}-settings-en`) });
    // the tutorial: roll until the first hint
    await open(page, 'seed=3&tutorial=1&lang=fr');
    await step(page, 30);
    await tap(page, 'quick');
    await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 600; i++) { g.step(1, false); if ((g.state as { run: { hint: string | null } }).run.hint) break; } g.step(20); });
    await page.screenshot({ path: out(`${tag}-tutorial`) });
  });
}

test.describe('iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  test('the home-screen help', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.addInitScript(() => {
      for (const k of ['fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(Document.prototype, k, { get: () => false });
    });
    await open(page, 'tutorial=0&lang=fr');
    await step(page, 30);
    await tap(page, 'fullscreen'); await step(page, 30);
    await page.screenshot({ path: out('iphone-homescreen-help') });
  });
});

// ---------- the fun additions, on a computer screen ----------
type FunState = { run: { turbo: number; m: { x: number; y: number; vx: number; r: number }; terrain: { obstacles: unknown[]; potatoes: unknown[] } } };

test('fun', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  // the melting wheel under the turbo
  await open(page, 'seed=21&tutorial=0&lang=fr&scene=play');
  await page.evaluate(() => {
    const g = window.game!, a = g.state as FunState;
    a.run.terrain.obstacles.length = 0;
    g.step(60 * 2, false);
    a.run.turbo = 3;
    g.step(50);
  });
  await page.screenshot({ path: out('fun-turbo') });

  // the cows, each taking a hit its own way
  await open(page, 'seed=21&tutorial=0&lang=fr&scene=play');
  await page.evaluate(() => {
    const g = window.game!;
    type C = { t: string; x: number; hit: boolean; passed: boolean; rot: number; variant: number; react?: string; reactT?: number };
    const a = g.state as { t: number; run: { m: { x: number }; terrain: { obstacles: C[] } } };
    a.run.terrain.obstacles.length = 0;
    g.step(60, false);
    const x = a.run.m.x;
    const cows: [string, number, number][] = [['kick', 200, 0.2], ['bell', 380, 0.3], ['flee', 520, 0.3]];
    for (const [react, dx, ago] of cows) a.run.terrain.obstacles.push({ t: 'cow', x: x + dx, hit: true, passed: false, rot: 0, variant: dx > 300 ? 1 : 0, react, reactT: a.t - ago });
    g.step(1);
  });
  await page.screenshot({ path: out('fun-cows') });

  // the extras of the mountain, in the last level (it holds them all): the wheel put just before each
  type X = { run: { m: { x: number; y: number; vx: number; vy: number; r: number }; terrain: { groundAt(x: number): number; obstacles: { x: number; t: string }[]; springs: { x: number }[]; barns: { x0: number }[] } } };
  for (const [tag, ahead, wait] of [['herd', 330, 12], ['marmot', 300, 18], ['spring', 40, 30], ['barn', 120, 40]] as const) {
    await open(page, 'tutorial=0&lang=fr&level=10');
    await page.evaluate(([t, d, w]) => {
      const g = window.game!, a = g.state as X, T = a.run.terrain;
      const x = t === 'spring' ? T.springs[0].x : t === 'barn' ? T.barns[0].x0 : T.obstacles.find(o => o.t === t)!.x;
      a.run.m.x = x - d; a.run.m.y = T.groundAt(a.run.m.x) - a.run.m.r; a.run.m.vx = 600; a.run.m.vy = 0;
      const app = g.state as { toasts: unknown[]; cam: { snap(r: unknown, v: unknown): void }; view: unknown };
      app.toasts = []; app.cam.snap(a.run, app.view);
      g.step(w as number);
    }, [tag, ahead, wait] as const);
    await page.screenshot({ path: out(`fun-${tag}`) });
  }

  // the snowy pass (level 7) and the secret level by night (11)
  for (const [tag, level] of [['snow', 7], ['night', 11]] as const) {
    await open(page, `tutorial=0&lang=fr&level=${level}`);
    await page.evaluate(() => { const g = window.game!; (g.state as { toasts: unknown[] }).toasts = []; g.step(60 * 6); });
    await page.screenshot({ path: out(`fun-${tag}`) });
  }
  // the level list: the secret level shut, then open
  for (const [tag, stars] of [['shut', [3, 3, 3, 2, 3, 3, 3, 3, 3, 3]], ['open', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3]]] as const) {
    await open(page, 'tutorial=0&lang=fr&scene=levels');
    await page.evaluate(s => { (window.game!.state as { save: { stars: number[] } }).save.stars = [...s]; window.game!.step(30); }, stars);
    await page.screenshot({ path: out(`fun-levels-${tag}`) });
  }

  // the daily challenge: from the title, to its end screen
  for (const [tag, w, h] of [['desktop', 1280, 720], ['phone', 844, 390]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'tutorial=0&lang=fr');
    await step(page, 30);
    await page.screenshot({ path: out(`fun-title-${tag}`) });
    await tap(page, 'daily');
    await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 60 * 90 && g.scene === 'play'; i++) g.step(1, false); g.step(90); });
    await page.screenshot({ path: out(`fun-daily-over-${tag}`) });
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  // a level played twice: the first try comes back as a ghost on the second
  await open(page, 'tutorial=0&lang=fr&level=1');
  await page.evaluate(() => {
    const g = window.game!;
    type G = { scene: string; run: { m: { x: number; vx: number }; terrain: { obstacles: { x: number; hit: boolean; passed: boolean }[] } } };
    const bot = (late: number): void => {
      for (let i = 0; i < 60 * 60 && (g.state as G).run && g.scene === 'play'; i++) {
        const a = g.state as G, m = a.run.m;
        const o = a.run.terrain.obstacles.find(o => !o.hit && !o.passed && o.x > m.x);
        g.hold('Space', !!o && o.x - m.x < late + m.vx * 0.12);
        g.step(1, false);
      }
    };
    bot(40);
    g.step(60 * 5, false);
    (g.state as { toasts: unknown[] }).toasts = [];
    g.press('Escape'); g.step(30);
  });
  await tap(page, 'level0');
  await page.evaluate(() => { const g = window.game!; g.hold('Space', false); g.step(60 * 3, false); (g.state as { toasts: unknown[] }).toasts = []; g.step(1); });
  await page.screenshot({ path: out('fun-ghost') });

  // the accessories: the shop's tab, then the wheel wearing one in play
  for (const [tag, w, h] of [['desktop', 1280, 720], ['phone', 844, 390], ['portrait', 390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'tutorial=0&lang=fr&scene=shop');
    await page.evaluate(() => { (window.game!.state as { save: { bank: number } }).save.bank = 2000; window.game!.step(10); });
    await tap(page, 'tab-hat'); await step(page, 5);
    await tap(page, 'next'); await step(page, 5);
    await tap(page, 'buy'); await step(page, 5);
    await page.evaluate(() => { (window.game!.state as { toasts: unknown[] }).toasts = []; window.game!.step(30); });
    await page.screenshot({ path: out(`fun-shop-hat-${tag}`) });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const hat of ['moustache', 'goggles', 'tyrolean']) {
    await open(page, 'seed=21&tutorial=0&lang=fr&scene=play');
    await page.evaluate(h => { const g = window.game!; const a = g.state as { save: { hats: string[]; hat: string }; run: { terrain: { obstacles: unknown[] } } }; a.save.hats = [h]; a.save.hat = h; a.run.terrain.obstacles.length = 0; g.step(60); }, hat);
    await page.screenshot({ path: out(`fun-hat-${hat}`), clip: { x: 200, y: 200, width: 500, height: 320 } });
  }

  // the feast for two stars (clapping) and for one (a shrug, and a friend asleep in the plate)
  for (const [tag, hits, potatoes] of [['cheer', 0, 999], ['clap', 1, 999], ['shrug', 2, 0]] as const) {
    await open(page, 'tutorial=0&lang=fr&level=2');
    await nearFinish(page, 180);
    await page.evaluate(([h, p]) => { const s = (window.game!.state as { run: { stats: { hits: number; potatoes: number } } }).run.stats; s.hits = h; s.potatoes = p; }, [hits, potatoes]);
    await step(page, 120);
    await page.evaluate(() => { (window.game!.state as { toasts: unknown[] }).toasts = []; window.game!.step(1); });
    await page.screenshot({ path: out(`fun-feast-${tag}`) });
  }
});
