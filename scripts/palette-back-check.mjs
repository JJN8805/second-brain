// Back (browser history, the phone's Back button) must close an open search box instead of leaving it on top of the page.
// Run with the dev server up (`npm run dev`):  node scripts/palette-back-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM) return process.env.PLAYWRIGHT_CHROMIUM;
  const root = join(homedir(), '.cache', 'ms-playwright');
  for (const d of readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse())
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) if (existsSync(join(root, d, sub))) return join(root, d, sub);
}
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  -> ${detail}`}`);
};
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
for (const [label, opts] of [
  ['laptop', { viewport: { width: 1400, height: 900 } }],
  ['phone', { viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true }],
]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForSelector('.sidebar, .phone-tabs, .lib-head', { timeout: 60000 });
  // a page to go back from: the library's first template card makes one, or the New page flow
  await page.evaluate(() => { location.hash = '#/'; });
  await page.keyboard.press('Control+k').catch(() => {});
  // open a page through the search box's "New page" row, then go on from there
  await page.waitForSelector('.palette-scrim', { timeout: 5000 }).catch(() => {});
  if (!(await page.locator('.palette-scrim').count())) {
    await page.click('text=Search').catch(() => {});
    await page.waitForSelector('.palette-scrim', { timeout: 5000 }).catch(() => {});
  }
  await page.locator('.palette-scrim input').first().fill('Back test page');
  await page.locator('.palette-row', { hasText: 'New page called' }).first().click();
  await page.waitForTimeout(800);
  check(`${label}: a page was opened from the search box`, /#\/page\//.test(page.url()), page.url());
  check(`${label}: the search box closed after choosing`, (await page.locator('.palette-scrim').count()) === 0);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('.palette-scrim', { timeout: 5000 }).catch(() => {});
  check(`${label}: the search box opens over the page`, (await page.locator('.palette-scrim').count()) === 1);
  await page.goBack();
  await page.waitForTimeout(500);
  check(`${label}: Back moved off the page`, !/#\/page\//.test(page.url()), page.url());
  check(`${label}: Back closed the search box`, (await page.locator('.palette-scrim').count()) === 0);
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
