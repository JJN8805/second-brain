// Using a database on a phone: table, board, list and row panel at 393x851 with touch. Run with the dev server up.
//   node scripts/db-phone-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-db-phone');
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
const ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font|Fullscreen/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
await page.goto(URL);
await page.waitForSelector('.sidebar, .phone-tabs, .lib-head', { timeout: 60000 });
await page.click('.phone-tabs >> text=More').catch(() => {});
await page.click('text=Studio').catch(() => {});
await page.waitForSelector('.office-hub', { timeout: 15000 });
await page.click('.office-col[aria-label="Database"] .office-starter:has-text("Task tracker")');
await page.waitForSelector('.db-table');
await page.fill('.db-head .np-title', 'Sprint');
for (const name of ['Write', 'Test', 'Ship']) {
  await page.click('.db-addrow');
  await page.locator('.db-row').last().locator('.db-name .db-input').fill(name);
}
await page.screenshot({ path: join(OUT, 'table.png') });
const sizes = await page.evaluate(() => {
  const r = (s) => [...document.querySelectorAll(s)].map((e) => { const b = e.getBoundingClientRect(); return [s, Math.round(b.width), Math.round(b.height)]; });
  return [...r('.db-tab'), ...r('.db-tool'), ...r('.db-new'), ...r('.db-addrow'), ...r('.db-openbtn'), ...r('.db-rowmenu'), ...r('.db-input')].slice(0, 40);
});
console.log(JSON.stringify(sizes));
const small = sizes.filter(([, w, h]) => h < 40 && h > 0);
check('table: controls are at least 40px tall', small.length === 0, JSON.stringify(small.slice(0, 6)));
check('table: open button reachable without hover', await page.evaluate(() => {
  const b = document.querySelector('.db-openbtn'); return !!b && getComputedStyle(b).opacity !== '0';
}));
check('page does not scroll sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
check('name column visible in the viewport', await page.evaluate(() => { const b = document.querySelector('.db-name').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1; }));
// ---- editing cells by touch
await page.locator('.db-row').first().locator('.db-cell-select').first().tap();
await page.waitForSelector('.menu');
await page.locator('.menu >> text=In progress').tap();
check('select cell: picking by tap sets the chip', (await page.locator('.db-row').first().locator('.db-chip').innerText()) === 'In progress');
const dateIn = page.locator('.db-row').first().locator('input[type=date]').first();
await dateIn.fill('2027-02-03');
check('date cell takes a value', (await dateIn.inputValue()) === '2027-02-03');
const nameIn = page.locator('.db-row').nth(1).locator('.db-name .db-input');
await nameIn.tap();
await nameIn.fill('Tested');
await page.keyboard.press('Enter');
check('Enter puts the keyboard away (name input loses focus)', await page.evaluate(() => document.activeElement?.tagName !== 'INPUT'));
check('name kept', (await nameIn.inputValue()) === 'Tested');
await page.click('.db-tab:has-text("Board")');
await page.waitForSelector('.db-board');
await page.screenshot({ path: join(OUT, 'board.png') });
check('board: no sideways page scroll', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
check('board cards have a Move button on touch', (await page.locator('.db-cardmove').count()) >= 3);
const before = await page.locator('.db-col[aria-label="Not started"] .db-card').count();
await page.locator('.db-col[aria-label="No status"] .db-cardmove').first().tap();
await page.waitForSelector('.menu');
await page.locator('.menu >> text=Not started').tap();
await page.waitForTimeout(200);
check('Move changes the card\'s column', (await page.locator('.db-col[aria-label="Not started"] .db-card').count()) === before + 1);
await page.locator('.db-card-title').first().click();
await page.waitForTimeout(400);
await page.screenshot({ path: join(OUT, 'row.png') });
check('no console errors', errors.length === 0, errors.join(' | '));
console.log('screenshots in', OUT);
await browser.close();
process.exit(failed ? 1 : 0);
