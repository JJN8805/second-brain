// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-notion-check');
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
await page.goto(URL);
await page.waitForSelector('.sidebar');
await page.click('.sidebar >> text=Studio');
await page.waitForSelector('.office-hub');
await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
const zip = Buffer.from(zipSync({
  'Export/My Notes abc123def4567890abc123def4567890.md': strToU8('# My Notes\n\nHello **world**\n\n- [ ] todo one\n- [x] todo two\n\n> a quote\n'),
  'Export/Tasks 1234567890abcdef1234567890abcdef.csv': strToU8('Name,Status,Due\nWrite,Done,"December 30, 2026"\nRead,Todo,"December 31, 2026"\n'),
  'Export/evil.sh': strToU8('rm -rf /'),
}));
await page.goto(URL);
await page.waitForSelector('.sidebar');
await page.click('.sidebar >> text=Studio');
await page.waitForSelector('.office-hub');
page.once('filechooser', (c) => c.setFiles({ name: 'export.zip', mimeType: 'application/zip', buffer: zip }));
await page.click('button:has-text("Import a Notion export")');
await page.waitForTimeout(2500);
await page.screenshot({ path: join(OUT, 'after-import.png') });
await page.click('.sidebar >> text=All pages');
await page.waitForTimeout(500);
const body = await page.locator('main, .library, body').first().innerText();
check('the imported note is in the library', /My Notes/.test(body), body.slice(0, 200));
check('the imported table became a database', /Tasks/.test(body));
await page.click('text=Tasks >> nth=0');
await page.waitForSelector('text=2 rows', { timeout: 5000 }).catch(() => {});
const t = await page.locator('body').innerText();
const vals = await page.locator('input').evaluateAll((els) => els.map((e) => e.value));
check('the database has its two rows and its columns', vals.includes('Write') && vals.includes('Read') && /Status/.test(t) && /Due/.test(t), JSON.stringify(vals));
await page.screenshot({ path: join(OUT, 'imported-db.png') });
check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED', '\nscreenshots in', OUT);
process.exit(failed ? 1 : 0);
