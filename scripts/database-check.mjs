// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-db-check');
rmSync(OUT, { recursive: true, force: true });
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
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font|Fullscreen/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
await page.goto(URL);
await page.waitForSelector('.sidebar');
await page.click('.sidebar >> text=Studio');
await page.waitForSelector('.office-hub');
check('the hub offers scripts, databases and spreadsheets', (await page.locator('.office-col').count()) === 3);
await page.click('.office-col[aria-label="Database"] .office-starter:has-text("Task tracker")');
await page.waitForSelector('.db-table');
check('a database opens with its three views', (await page.locator('.db-tab:not(.add)').count()) === 3);
await page.fill('.db-head .np-title', 'Sprint');
for (const name of ['Write', 'Test', 'Ship']) {
  await page.click('.db-addrow');
  await page.locator('.db-row').last().locator('.db-name .db-input').fill(name);
}
check('three rows are in the table', (await page.locator('.db-row').count()) === 3);
await page.locator('.db-row').first().locator('.db-cell-select').first().click();
await page.click('.menu >> text=In progress');
check('a Select cell shows its chip', (await page.locator('.db-row').first().locator('.db-chip').innerText()) === 'In progress');
await page.locator('.db-row').nth(1).locator('.db-cell-select').first().click();
await page.click('.menu >> text=Done');
await page.waitForTimeout(200);
check('an automation set "Done on" when status became Done', /^\d{4}-\d{2}-\d{2}$/.test(await page.locator('.db-row').nth(1).locator('input[type=date]').nth(1).inputValue()));
await page.click('.db-tab:has-text("Board")');
await page.waitForSelector('.db-board');
check('the board has a column per status and a "No status" one', (await page.locator('.db-col').count()) === 4);
check('cards sit in their columns', (await page.locator('.db-col[aria-label="In progress"] .db-card').count()) === 1 && (await page.locator('.db-col[aria-label="No status"] .db-card').count()) === 1);
const dt = await page.evaluateHandle(() => new DataTransfer());
await page.locator('.db-col[aria-label="No status"] .db-card').first().dispatchEvent('dragstart', { dataTransfer: dt });
await page.locator('.db-col[aria-label="Not started"]').dispatchEvent('dragover', { dataTransfer: dt });
await page.locator('.db-col[aria-label="Not started"]').dispatchEvent('drop', { dataTransfer: dt });
await page.waitForTimeout(200);
check('dragging a card to another column changes its status', (await page.locator('.db-col[aria-label="Not started"] .db-card').count()) === 1);
await page.screenshot({ path: join(OUT, 'board.png') });
await page.click('.db-tab:has-text("Calendar")');
await page.waitForSelector('.db-cal-grid');
check('the calendar shows a month', (await page.locator('.db-cal-day').count()) >= 28);
const today = await page.locator('.db-cal-day.today').getAttribute('data-day');
await page.click(`.db-cal-day[data-day="${today}"] .db-cal-n`);
await page.waitForSelector('.db-panel');
check('a new row opens as a page with its property panel, dated on that day', (await page.locator('.db-panel input[type=date]').first().inputValue()) === today);
await page.screenshot({ path: join(OUT, 'row.png') });
await page.click('.db-crumb');
await page.waitForSelector('.db-cal-grid');
check('the crumb leads back to the database', true);
await page.click('.db-tab:has-text("All tasks")');
await page.click('.db-tool:has-text("Filter")');
await page.click('.menu >> text=Add a filter');
await page.click('.menu >> text=Name');
await page.click('.menu >> text=contains');
await page.fill('.dialog input, .modal input, input[placeholder="Value"]', 'Ship');
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
check('a filter narrows the table', (await page.locator('.db-row').count()) === 1);
await page.screenshot({ path: join(OUT, 'table.png') });
await page.click('.sidebar >> text=All pages').catch(() => {});
console.log(errors.length ? 'ERRORS ' + errors.join('\n') : 'no console errors');
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
