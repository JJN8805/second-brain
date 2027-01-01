// The floating text toolbar must stay inside the window on a phone and on a laptop, wherever the selection is.
// Run with the dev server up (`npm run dev`):  node scripts/selbar-check.mjs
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
  ['phone 393x851', { viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ['narrow 360x640', { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }],
  ['laptop 1400x900', { viewport: { width: 1400, height: 900 } }],
]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForSelector('.sidebar, .phone-tabs, .lib-head', { timeout: 60000 });
  await page.evaluate(() => { location.hash = '#/studio'; }).catch(() => {});
  // make a blank script through the store-free route: the New menu's Script entry is reached from the Studio hub
  await page.goto(URL + '#/');
  const opened = await (async () => {
    for (const label of ['Studio']) {
      const el = page.locator(`text=${label}`).first();
      if (await el.count()) { await el.click().catch(() => {}); }
    }
    if (!(await page.locator('.office-hub').count())) {
      await page.click('.phone-tabs >> text=More').catch(() => {});
      await page.click('text=Studio').catch(() => {});
    }
    await page.waitForSelector('.office-hub', { timeout: 15000 });
    await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
    await page.waitForSelector('.np-title');
    return true;
  })().catch(() => false);
  check(`${label}: a script page opens`, opened);
  if (!opened) { await ctx.close(); continue; }
  const ed = page.locator('.np-editor .ProseMirror').first();
  await ed.click();
  await page.keyboard.type('Some words to select on this line, and then enough more words to fill the width of the page so the selection is centred');
  for (const where of ['end', 'start', 'all']) {
    if (where === 'all') await page.keyboard.press('Control+a');
    else {
      await page.keyboard.press(where === 'end' ? 'End' : 'Home');
      await page.keyboard.press(where === 'end' ? 'Shift+Home' : 'Shift+End');
    }
    await page.waitForSelector('.np-sel', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const b = document.querySelector('.np-sel');
      if (!b) return null;
      const q = b.getBoundingClientRect();
      return { left: q.left, right: q.right, w: q.width, vw: window.innerWidth, scrolls: b.scrollWidth > b.clientWidth + 1 };
    });
    check(`${label}: toolbar shows for a selection (${where})`, !!r);
    if (r) check(`${label}: toolbar stays inside the window (${where})`, r.left >= -0.5 && r.right <= r.vw + 0.5, JSON.stringify(r));
  }
  await page.screenshot({ path: `/tmp/selbar-${label.split(' ')[0]}.png` });
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
