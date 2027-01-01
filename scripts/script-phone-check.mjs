// Writing a script page on a phone: the keys bar above the keyboard, the "/" menu above the keyboard, room under the last line.
// Run with the dev server up (`npm run dev`):  node scripts/script-phone-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-script-phone');
mkdirSync(OUT, { recursive: true });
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

async function openScript(page) {
  await page.goto(URL);
  await page.waitForSelector('.sidebar, .phone-tabs, .lib-head', { timeout: 60000 });
  if (!(await page.locator('.office-hub').count())) {
    await page.click('.phone-tabs >> text=More').catch(() => {});
    await page.click('text=Studio').catch(() => {});
    await page.click('.sidebar >> text=Studio').catch(() => {});
  }
  await page.waitForSelector('.office-hub', { timeout: 15000 });
  await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
  await page.waitForSelector('.np-title');
}

// ---- a phone
{
  const ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font|Fullscreen/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
  await openScript(page);
  check('phone: no keys bar before writing', (await page.locator('.np-kbar').count()) === 0);
  await page.locator('.np-editor .ProseMirror').first().click();
  await page.waitForSelector('.np-kbar', { timeout: 5000 }).catch(() => {});
  check('phone: the keys bar appears when the text has the focus', (await page.locator('.np-kbar').count()) === 1);
  check('phone: the page keeps room under the last line', await page.evaluate(() => document.documentElement.hasAttribute('data-np-keys')));
  const PM = '.np-editor .ProseMirror';
  await page.keyboard.type('hello');
  await page.click('.np-kbar [aria-label="Bold"]');
  await page.keyboard.type(' bold');
  check('phone: Bold makes bold text and the keyboard keeps its focus', (await page.locator(`${PM} strong`).count()) === 1 && (await page.evaluate(() => document.activeElement?.classList.contains('ProseMirror'))));
  await page.click('.np-kbar [aria-label="Bold"]');
  await page.keyboard.press('Enter');
  await page.click('.np-kbar [aria-label="Bulleted list"]');
  await page.keyboard.type('one');
  check('phone: Bulleted list starts a list', (await page.locator(`${PM} ul:not([data-type])`).count()) === 1);
  await page.keyboard.press('Enter');
  await page.click('.np-kbar [aria-label="Indent"]');
  await page.keyboard.type('nested');
  check('phone: Indent nests the list item', (await page.locator(`${PM} ul ul`).count()) === 1);
  await page.click('.np-kbar [aria-label="Outdent"]');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.click('.np-kbar [aria-label="To-do list"]');
  await page.keyboard.type('task');
  check('phone: To-do list starts a to-do', (await page.locator(`${PM} ul[data-type="taskList"]`).count()) === 1);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.click('.np-kbar [aria-label="Heading"]');
  await page.keyboard.type('Big');
  check('phone: Heading makes a heading', (await page.locator(`${PM} h2`).count()) === 1);
  await page.keyboard.press('Enter');
  // the "/" menu sits above a keyboard 300 px tall
  await page.evaluate(() => document.documentElement.style.setProperty('--kb', '300px'));
  await page.click('.np-kbar [aria-label^="Insert a block"]');
  await page.waitForSelector('.np-slash', { timeout: 5000 }).catch(() => {});
  const box = await page.evaluate(() => {
    const e = document.querySelector('.np-slash');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, vw: innerWidth, vh: innerHeight };
  });
  check('phone: the "/" button opens the block menu', !!box);
  if (box) {
    check('phone: the block menu ends above the keyboard and its bar', box.bottom <= box.vh - 300 - 48 + 1, JSON.stringify(box));
    check('phone: the block menu fits the screen width', box.left >= 0 && box.right <= box.vw, JSON.stringify(box));
  }
  const pad = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.np-scroll')).paddingBottom));
  check('phone: the page has room for the keyboard and bar under the last line', pad >= 300 + 48, String(pad));
  await page.screenshot({ path: join(OUT, 'phone-slash.png') });
  await page.keyboard.press('Escape');
  await page.click('.np-kbar [aria-label="Put the keyboard away"]');
  await page.waitForTimeout(400);
  check('phone: the keyboard button takes the bar away', (await page.locator('.np-kbar').count()) === 0);
  check('phone: no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---- a laptop has no such bar
{
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  await openScript(page);
  await page.locator('.np-editor .ProseMirror').first().click();
  await page.keyboard.type('hello');
  await page.waitForTimeout(300);
  check('laptop: no keys bar', (await page.locator('.np-kbar').count()) === 0);
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : `all passed (screenshots in ${OUT})`);
process.exit(failed ? 1 : 0);
