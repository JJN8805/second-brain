// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-script-check');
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
await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
await page.waitForSelector('.np-title');
check('a script opens as a Notion-style page', (await page.locator('.np-editor .ProseMirror').count()) === 1 && (await page.locator('.doc-paper').count()) === 0);
await page.fill('.np-title', 'Trip plan');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
await page.keyboard.type('/head');
await page.waitForTimeout(300);
await page.waitForSelector('.np-slash');
check('/ opens the block menu', (await page.locator('.np-slash-row').count()) >= 1);
await page.keyboard.press('Enter');
await page.keyboard.type('Day one');
await page.keyboard.press('Enter');
await page.keyboard.type('/callout');
await page.keyboard.press('Enter');
await page.keyboard.type('Bring a coat');
await page.keyboard.press('Enter');
await page.keyboard.press('Enter');
await page.keyboard.type('> Packing');
await page.keyboard.press('Enter');
await page.keyboard.type('socks');
await page.waitForTimeout(400);
const html = await page.locator('.np-editor .ProseMirror').innerHTML();
check('heading made', /<h[123]/.test(html));
check('callout made', html.includes('data-callout'));
check('toggle made', html.includes('data-toggle'));
await page.locator('.np-editor p, .np-editor h1, .np-editor h2, .np-editor h3').first().hover();
check('block handle shows on hover', (await page.locator('.np-handle').count()) >= 1);
await page.locator('.np-editor [data-callout]').first().dblclick().catch(() => {});
await page.screenshot({ path: join(OUT, 'script.png') });
await page.click('.np-aa');
await page.waitForTimeout(200);
await page.screenshot({ path: join(OUT, 'style.png') });
console.log(errors.length ? 'ERRORS ' + errors.join('\n') : 'no console errors');
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
