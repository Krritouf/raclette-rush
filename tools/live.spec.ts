// npx playwright test --config tools/live.config.ts: opens the published game on GitHub Pages,
// checks it boots with no error and keeps a screenshot (qa/evidence/live-pages.png).
import { expect, test } from '@playwright/test';
test('the live site boots', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('https://krritouf.github.io/raclette-rush/');
  await expect.poll(() => page.evaluate(() => typeof (window as { game?: { step?: unknown } }).game?.step)).toBe('function');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'qa/evidence/live-pages.png' });
  expect(errors).toEqual([]);
});
