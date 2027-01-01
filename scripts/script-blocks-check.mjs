// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-blocks-check');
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
await page.fill('.np-title', 'Blocks');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const slash = async (q) => { await page.keyboard.type('/' + q); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter'); await page.waitForTimeout(150); };
const ed = page.locator('.np-editor .ProseMirror');
const toEnd = async () => { await ed.focus(); await page.keyboard.press('Control+End'); };

await slash('toggle heading 1');
await page.keyboard.type('Part one');
await page.keyboard.press('Enter'); await page.keyboard.type('hidden text');
check('a toggle heading is made', (await ed.locator('[data-toggle][data-level="1"]').count()) === 1);
await toEnd();
await page.keyboard.press('Enter');
await slash('table of');
check('a table of contents lists the headings', (await ed.locator('.np-toc-row').count()) === 1);
await toEnd(); await page.keyboard.press('Enter');
await slash('2 col');
check('two columns are made', (await ed.locator('[data-columns] [data-column]').count()) === 2);
await page.keyboard.type('left side');
await toEnd(); await page.keyboard.press('Enter');
await slash('grid');
check('a table has 9 cells', (await ed.locator('table td, table th').count()) === 9);
await toEnd(); await page.keyboard.press('Enter');
await page.keyboard.type('Due @tomorrow');
await page.waitForSelector('.np-slash');
await page.keyboard.press('Enter');
check('@ makes a date chip', (await ed.locator('.np-date').count()) === 1);
await page.screenshot({ path: join(OUT, 'blocks.png') });

// mention: the page's own title typed as [[Blocks]]
await page.keyboard.type('see [[Blocks]] ');
check('[[title]] is drawn as a chip', (await ed.locator('.np-mention').count()) >= 1);

// bookmark
await page.keyboard.press('Enter');
await page.keyboard.type('/bookmark'); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter');
await page.waitForSelector('input[placeholder="https://…"]');
await page.fill('input[placeholder="https://…"]', 'javascript:alert(1)');
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
check('a bookmark refuses a script address', (await ed.locator('.np-bookmark').count()) === 0);
await toEnd(); await page.keyboard.press('Enter');
await page.keyboard.type('/bookmark'); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter');
await page.fill('input[placeholder="https://…"]', 'example.com/docs');
await page.keyboard.press('Enter');
await page.waitForSelector('.np-bookmark');
check('a bookmark card shows the address', (await page.locator('.np-bookmark span').innerText()) === 'example.com');

// picture
await toEnd(); await page.keyboard.press('Enter');
const png0 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
page.once('filechooser', (c) => c.setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: png0 }));
await page.keyboard.type('/picture'); await page.waitForSelector('.np-slash');
await page.keyboard.press('Enter');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

await page.waitForSelector('.np-file img', { timeout: 10000 });
check('a picture is placed in the page', (await ed.locator('.np-file img').count()) === 1);

// button
await toEnd(); await page.keyboard.press('Enter');
await page.keyboard.type('/button'); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter');
await page.fill('input[placeholder="Add a task"]', 'Add task'); await page.keyboard.press('Enter');
await page.click('.menu >> text=A to-do at the bottom');
await page.fill('input[placeholder="The to-do text"]', 'from the button'); await page.keyboard.press('Enter');
await page.waitForSelector('.np-button');
await page.click('.np-button');
check('a button adds its to-do at the bottom', (await ed.locator('ul[data-type="taskList"] li').last().innerText()).includes('from the button'));

// sub-page
await toEnd(); await page.keyboard.press('Enter');
await page.keyboard.type('/page'); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter');
await page.waitForSelector('.np-crumbs', { timeout: 10000 }).catch(() => {});
check('a sub-page opens with a way back to its parent', (await page.locator('.np-crumbs').count()) >= 1);
await page.screenshot({ path: join(OUT, 'subpage.png') });

console.log(errors.length ? 'ERRORS ' + errors.join('\n') : 'no console errors');
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
