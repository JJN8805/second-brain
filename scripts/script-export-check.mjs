// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-export-check');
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
await page.goto(URL); await page.waitForSelector('.sidebar');
await page.click('.sidebar >> text=Studio'); await page.waitForSelector('.office-hub');
await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
await page.waitForSelector('.np-title'); await page.fill('.np-title', 'Export me'); await page.keyboard.press('Enter');
const slash = async (q) => { await page.keyboard.type('/' + q); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
const ed = page.locator('.np-editor .ProseMirror');
const toEnd = async () => { await ed.focus(); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter'); };
await page.waitForTimeout(400); await ed.click(); await page.keyboard.type('Plain intro words');
await toEnd(); await slash('2 col'); await page.keyboard.type('left words');
await toEnd(); await slash('grid');
await toEnd(); await slash('callout'); await page.keyboard.type('callout words');
await page.waitForTimeout(800);
const get = async (label) => {
  await page.click('.ed-export, button:has-text("Export")');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click(`.menu-item:has-text("${label}")`)]);
  const path = join(OUT, dl.suggestedFilename());
  await dl.saveAs(path);
  return path;
};
const docx = await get('Word document');
const md = await get('Markdown');
console.log('files:', docx, md);
const { readFileSync } = await import('node:fs');
const { unzipSync, strFromU8 } = await import('fflate');
const xml = strFromU8(unzipSync(new Uint8Array(readFileSync(docx)))['word/document.xml']);
const text = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
check('the Word file has the intro, the column text and the callout', /Plain intro words/.test(text) && /left words/.test(text) && /callout words/.test(text), text.slice(0, 200));
const mdText = readFileSync(md, 'utf8');
check('the Markdown has the same words', /Plain intro words/.test(mdText) && /left words/.test(mdText) && /callout words/.test(mdText), mdText.slice(0, 200));
check('the Markdown has a table', /\| --- \|/.test(mdText), mdText);
check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED', '\nfiles in', OUT);
process.exit(failed ? 1 : 0);
