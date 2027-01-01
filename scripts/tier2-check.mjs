// Tier 2 and 3 features in the real app (headless Chromium): search operators and saved searches, live search block, embed, formula,
// diagram, properties and a database over pages, extract and merge, tabs and side page, command shortcuts, Markdown view, JSON Canvas,
// graph colour groups. Run with the dev server up:  node scripts/tier2-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-tier2-check');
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
const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font|Fullscreen/i.test(m.text()) ? errors.push(m.text().slice(0, 240)) : 0));
page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 240)));
await page.goto(URL);
await page.waitForSelector('.sidebar');
const ed = page.locator('.np-editor .ProseMirror').first();
const idOf = () => page.url().split('/page/')[1];
async function mk(title, body = '') {
  await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
  await page.click('.sidebar >> text=Studio'); await page.waitForSelector('.office-hub');
  await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
  await page.waitForSelector('.np-title'); await page.fill('.np-title', title); await page.keyboard.press('Enter');
  await page.waitForTimeout(400); await ed.click();
  if (body) { await page.keyboard.type(body); await page.waitForTimeout(300); }
  return idOf();
}
const slash = async (word) => {
  await page.keyboard.type('/' + word);
  await page.waitForSelector('.np-slash');
  await page.keyboard.press('Enter');
};
const answer = async (text) => {
  await page.waitForSelector('.dialog input, .dialog textarea');
  await page.fill('.dialog input, .dialog textarea', text);
  await page.keyboard.press('Enter');
};

const alpha = await mk('Alpha trip', 'flights to Lisbon in May');
const beta = await mk('Beta budget', 'flights cost 120 euros');
const gamma = await mk('Gamma recipes', 'pasta and sauce');

// ---- search operators and saved searches (the switcher)
await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
const rows = async () => (await page.locator('.palette-row:not(:has-text("New page called")):not(:has-text("Save “"))').allInnerTexts()).join('|');
await page.keyboard.press('Control+k');
await page.waitForSelector('.palette-input, .palette input');
await page.keyboard.type('flights -lisbon');
await page.waitForTimeout(500);
let r = await rows();
check('-word leaves out pages with that word', /Beta budget/.test(r) && !/Alpha trip/.test(r), r);
await page.fill('.palette input', '"flights to lisbon"');
await page.waitForTimeout(400);
r = await rows();
check('"a phrase" needs the exact words in a row', /Alpha trip/.test(r) && !/Beta budget/.test(r), r);
await page.fill('.palette input', '/cost \\d+/');
await page.waitForTimeout(400);
r = await rows();
check('/regex/ matches text', /Beta budget/.test(r) && !/Alpha/.test(r), r);
await page.fill('.palette input', 'flights -lisbon');
await page.waitForTimeout(300);
const saveRow = page.locator('.palette-row:has-text("Save this search")');
check('a search with operators offers to be saved', (await saveRow.count()) === 1);
await saveRow.click();
await answer('No Lisbon');
await page.waitForTimeout(400);
await page.keyboard.press('Control+k');
await page.waitForSelector('.palette input');
await page.waitForTimeout(400);
check('saved searches are listed when nothing is typed', (await page.locator('.palette-row:has-text("No Lisbon")').count()) === 1);
await page.locator('.palette-row:has-text("No Lisbon")').click();
await page.waitForTimeout(400);
check('choosing one fills the search box', (await page.inputValue('.palette input')) === 'flights -lisbon');
await page.screenshot({ path: join(OUT, 'saved-search.png') });
await page.goto(URL + '#/'); await page.reload(); await page.waitForSelector('.sidebar');

// ---- a script page with a live search, an embed, a formula, a diagram
const hub = await mk('Hub');
await slash('live search'); await answer('flights -lisbon'); await page.waitForSelector('.np-query');
check('the live search block lists matching pages', /Beta budget/.test(await page.locator('.np-query').innerText()) && !/Alpha trip/.test(await page.locator('.np-query').innerText()), await page.locator('.np-query').innerText());
await page.locator('.np-query-row:has-text("Beta budget")').click();
await page.waitForFunction(() => location.hash.includes('/page/'));
check('a row of the live search opens that page', idOf() === beta);
await page.goBack(); await page.waitForSelector('.np-query');

await ed.click(); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter');
await slash('show a page'); await answer('Alpha'); await page.waitForTimeout(300);
if (await page.locator('.menu-item:has-text("Alpha trip")').count()) await page.locator('.menu-item:has-text("Alpha trip")').click();
await page.waitForSelector('.np-embed');
await page.waitForTimeout(600);
check('an embed shows the other page’s words live', /flights to Lisbon in May/.test(await page.locator('.np-embed-body').innerText()), await page.locator('.np-embed').innerText());
await page.screenshot({ path: join(OUT, 'embed-and-query.png') });

await ed.click(); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter');
await slash('formula'); await page.waitForSelector('.np-math');
await page.waitForSelector('.np-math .katex', { timeout: 8000 }).catch(() => {});
check('a formula is drawn by KaTeX', (await page.locator('.np-math .katex').count()) > 0);
await page.locator('.np-math').click();
await answer('\\frac{a}{b}');
await page.waitForTimeout(800);
check('a formula can be changed', /a/.test(await page.locator('.np-math').innerText()) && (await page.locator('.np-math .katex-mathml, .np-math .katex').count()) > 0);

await ed.click(); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter');
await slash('diagram'); await page.waitForSelector('.np-diagram');
await page.waitForSelector('.np-diagram img', { timeout: 15000 }).catch(() => {});
check('a diagram is drawn by Mermaid as a picture', (await page.locator('.np-diagram img').count()) > 0, await page.locator('.np-diagram').innerText());
check('a diagram is an image, so nothing in it can run', (await page.locator('.np-diagram script, .np-diagram svg').count()) === 0);
await page.screenshot({ path: join(OUT, 'math-diagram.png') });

// ---- hostile diagram text does not run
await page.locator('.np-diagram').click();
await answer('graph TD; A["<img src=x onerror=window.__pwned=1>"]-->B');
await page.waitForTimeout(1500);
check('hostile diagram text does not run', (await page.evaluate(() => window.__pwned)) === undefined);

// ---- properties, and a database over pages
await page.goto(URL + `#/page/${alpha}`); await page.waitForSelector('.np-title');
await page.click('.np-props .np-ghost');
await page.fill('.np-prop-new', 'Status'); await page.keyboard.press('Enter');
await page.fill('.np-prop-value[aria-label="Status"]', 'Draft');
await page.waitForTimeout(500);
check('a page can hold properties', (await page.inputValue('.np-prop-value[aria-label="Status"]')) === 'Draft');
await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
await page.keyboard.press('Control+p');
await page.waitForSelector('.palette input');
await page.keyboard.type('database from a search');
await page.keyboard.press('Enter');
await answer('flights');
await page.waitForSelector('.db-tabs'); await page.waitForFunction(() => /Beta budget/.test(document.querySelector('.db-wrap')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(600);
const dbText = await page.evaluate(() => (document.querySelector('.db-wrap')?.textContent ?? '') + ' ' + [...document.querySelectorAll('.db-wrap input')].map((i) => i.value).join(' '));
check('a database over pages lists the pages a search finds', /Alpha trip/.test(dbText) && /Beta budget/.test(dbText) && !/Gamma/.test(dbText), dbText.slice(0, 200));
await page.screenshot({ path: join(OUT, 'database-over-pages.png') });

// ---- extract and merge
const src = await mk('Long page', 'Ideas for dinner');
await page.keyboard.press('Enter');
await page.keyboard.type('keep this line');
await page.keyboard.press('Shift+Home');
await page.waitForSelector('.np-sel');
await page.click('.np-sel [aria-label="Move the selection to a new page"]');
await page.waitForTimeout(600);
check('extracting leaves a row for a new page', (await ed.locator('.np-subpage').count()) === 1);
check('the new page is titled from its words', /keep this line/.test(await ed.locator('.np-subpage').innerText()), await ed.locator('.np-subpage').innerText());

const target = await mk('Merge target', 'target text');
const source = await mk('Merge source', 'source text');
const linker = await mk('Linker', 'see ');
await page.keyboard.type('[[Merge source]]'); await page.keyboard.press('Escape');
await page.goto(URL + `#/page/${source}`); await page.waitForSelector('.np-title');
await page.keyboard.press('Control+p'); await page.waitForSelector('.palette input');
await page.keyboard.type('merge this page'); await page.keyboard.press('Enter');
await answer('Merge target');
await page.waitForSelector('.menu-item:has-text("Merge target")');
await page.click('.menu-item:has-text("Merge target")');
await page.waitForSelector('.dialog button:has-text("Merge")');
await page.click('.dialog button:has-text("Merge")');
await page.waitForTimeout(800);
await page.goto(URL + `#/page/${target}`); await page.waitForSelector('.np-editor');
const merged = await page.locator('.np-editor .ProseMirror').first().innerText();
check('merging adds the other page under its title', /target text/.test(merged) && /Merge source/.test(merged) && /source text/.test(merged), merged);
await page.goto(URL + `#/page/${linker}`); await page.waitForSelector('.np-editor');
check('links to the merged page now point at the target', /\[\[Merge target\]\]|Merge target/.test(await page.locator('.np-editor .ProseMirror').first().innerText()));

// ---- source view
await page.goto(URL + `#/page/${target}`); await page.waitForSelector('.np-editor');
await page.keyboard.press('Control+p'); await page.waitForSelector('.palette input');
await page.keyboard.type('show this page as markdown'); await page.keyboard.press('Enter');
await page.waitForSelector('.source-text');
await page.waitForTimeout(500);
check('the Markdown view shows the page as Markdown', /target text/.test(await page.inputValue('.source-text')), await page.inputValue('.source-text'));
await page.screenshot({ path: join(OUT, 'source-view.png') });
await page.keyboard.press('Escape');

// ---- tabs and the side page
await page.goto(URL + `#/page/${alpha}`); await page.waitForSelector('.np-editor');
await page.goto(URL + `#/page/${beta}`); await page.waitForSelector('.np-editor');
await page.goto(URL + `#/page/${gamma}`); await page.waitForSelector('.np-editor');
check('open pages show as tabs', (await page.locator('.tabstrip .tab').count()) >= 3, String(await page.locator('.tabstrip .tab').count()));
await page.locator('.tabstrip .tab-title:has-text("Alpha trip")').click({ button: 'right' });
await page.click('.menu-item:has-text("Open beside")');
await page.waitForSelector('.split-pane');
await page.waitForTimeout(500);
check('a page opens beside the one on screen', (await page.locator('.split-pane .np-title').count()) === 1);
await page.screenshot({ path: join(OUT, 'tabs-split.png') });
await page.locator('.split-pane .np-editor .ProseMirror').click();
await page.keyboard.type(' beside');
await page.waitForTimeout(500);
check('you can type in the side page', /beside/.test(await page.locator('.split-pane .np-editor .ProseMirror').innerText()));
await page.click('.split-pane [aria-label="Close the side page"]');
check('the side page closes', (await page.locator('.split-pane').count()) === 0);
await page.click('.tabstrip .tab:last-child .tab-x');
await page.waitForTimeout(400);

// ---- JSON Canvas import and the canvas export entry
writeFileSync(join(OUT, 'sample.canvas'), JSON.stringify({ nodes: [
  { id: 'g', type: 'group', x: -300, y: -200, width: 700, height: 400, label: 'Ideas' },
  { id: 'a', type: 'text', x: -250, y: -150, width: 220, height: 80, text: '# Hello\n**bold** idea' },
  { id: 'b', type: 'text', x: 500, y: -150, width: 220, height: 80, text: 'Second <img src=x onerror=window.__pwned2=1>' },
], edges: [{ id: 'e', fromNode: 'a', toNode: 'b', label: 'then' }] }));
await page.goto(URL + '#/'); await page.reload(); await page.waitForSelector('.sidebar');
await page.keyboard.press('Control+p'); await page.waitForSelector('.palette input');
await page.keyboard.type('open a json canvas');
await page.waitForTimeout(400);
await page.keyboard.press('Enter');
await page.waitForSelector('input[type=file]', { state: 'attached' });
await page.setInputFiles('input[type=file]', join(OUT, 'sample.canvas'));
await page.waitForFunction(() => location.hash.includes('/page/'), null, { timeout: 8000 });
await page.waitForTimeout(800);
check('a JSON Canvas opens as a page with its boxes', (await page.locator('.block').count()) >= 3, String(await page.locator('.block').count()));
check('hostile text in a canvas file does not run', (await page.evaluate(() => window.__pwned2)) === undefined);
await page.screenshot({ path: join(OUT, 'json-canvas.png') });

// ---- command shortcuts
await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
await page.keyboard.press('Control+,').catch(() => {});
const settings = page.locator('.sidebar >> text=Settings').first();
if (await settings.count()) await settings.click();
await page.waitForSelector('.dialog, .settings', { timeout: 4000 }).catch(() => {});
await page.click('text=About').catch(() => {});
await page.waitForSelector('.cmdkeys', { timeout: 4000 }).catch(() => {});
check('Settings has a place for command shortcuts', (await page.locator('.cmdkeys').count()) === 1);
if (await page.locator('.cmdkeys').count()) {
  await page.fill('.cmdkeys input[type=search]', 'Open the archive');
  await page.click('.cmdkeys-row button');
  await page.keyboard.press('Control+Shift+Z'); // taken
  await page.waitForTimeout(200);
  check('a taken combination is refused', (await page.locator('.quickkeys-error').count()) === 1, await page.locator('.quickkeys-error').allInnerTexts().then((a) => a.join('|')));
  await page.keyboard.press('Control+Alt+j');
  await page.waitForTimeout(300);
  check('a free combination is saved', /Ctrl\+Alt\+J/.test(await page.locator('.cmdkeys-row button').first().innerText()), await page.locator('.cmdkeys-row button').first().innerText());
  await page.screenshot({ path: join(OUT, 'command-keys.png') });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+Alt+j');
  await page.waitForTimeout(600);
  check('the shortcut runs the command', /Archive/i.test(await page.locator('.lib-title, h1, .lib-head').first().innerText().catch(() => '')) || (await page.locator('.sidebar .nav-item.on:has-text("Archive")').count()) > 0);
}

// ---- graph colour groups
await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
await page.keyboard.press('Control+p'); await page.waitForSelector('.palette input');
await page.keyboard.type('graph'); await page.keyboard.press('Enter');
await page.waitForSelector('.graphview', { timeout: 6000 }).catch(() => {});
await page.click('.graphview button:has-text("Settings")').catch(() => {});
await page.waitForTimeout(400);
const add = page.locator('button:has-text("Add a colour group")');
check('the graph panel has colour groups', (await add.count()) === 1);
if (await add.count()) {
  await add.click();
  await page.fill('[aria-label="Search for colour group 1"]', 'flights');
  await page.waitForTimeout(500);
  check('a colour group is kept', (await page.inputValue('[aria-label="Search for colour group 1"]')) === 'flights');
  await page.screenshot({ path: join(OUT, 'graph-colour-groups.png') });
}

check('no console errors', errors.length === 0, errors.slice(0, 4).join(' || '));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall passed', `(screenshots in ${OUT})`);
process.exit(failed ? 1 : 0);
