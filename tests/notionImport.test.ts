import { describe, expect, it } from 'vitest';
import { cleanName, csvToDatabase, notionMarkdownToHtml, parseNotionDate, planNotionImport } from '../src/lib/notionImport';

const enc = (s: string) => new TextEncoder().encode(s);
const H = (c: string) => c.repeat(32);

describe('reading Notion Markdown', () => {
  it('drops the id from a name', () => {
    expect(cleanName(`Trip plan ${H('a')}.md`)).toBe('Trip plan');
    expect(cleanName('plain.md')).toBe('plain');
  });
  it('makes callouts, toggles, to-dos and page links the editor knows', () => {
    const { html } = notionMarkdownToHtml('<aside>\n💡 Mind the gap\n</aside>\n\n<details>\n<summary>More</summary>\n\nhidden\n\n</details>\n\n- [x] done\n- [ ] later\n\nSee [Other](Other%20abc.md).', '');
    expect(html).toContain('<div data-callout data-icon="💡"><p>Mind the gap</p></div>');
    expect(html).toContain('<div data-toggle data-open="false"><p data-toggle-title>More</p>');
    expect(html).toContain('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>done</p></li><li data-type="taskItem" data-checked="false"><p>later</p></li></ul>');
    expect(html).toContain('[[Other]]');
  });
  it('turns a picture into a file block to be filled in, and never fetches one from the web', () => {
    const r = notionMarkdownToHtml('![cat](Trip/cat%20one.png)\n\n![web](https://evil.example/x.png)', 'Trip');
    expect(r.images).toEqual(['Trip/Trip/cat one.png']);
    expect(r.html).toContain('data-file="@@Trip/Trip/cat one.png"');
    expect(r.html).not.toContain('evil.example');
  });
  it('escapes markup instead of passing it on', () => {
    const { html } = notionMarkdownToHtml('<script>alert(1)</script> and <img src=x onerror=alert(1)>', '');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
  });
});

describe('reading a Notion CSV', () => {
  it('guesses numbers, dates, choices and links', () => {
    const csv = 'Name,Status,Due,Cost,Done,Site\nA,Open,"May 1, 2026",5,Yes,https://a.io\nB,Open,"May 2, 2026",7,No,https://b.io\nC,Closed,,9,Yes,https://c.io\nD,Open,"May 4, 2026",1,No,https://d.io\n';
    const { def, rows } = csvToDatabase(csv);
    expect(def.props.map((p) => p.type)).toEqual(['select', 'date', 'number', 'checkbox', 'url']);
    expect(def.views.map((v) => v.kind)).toEqual(['table', 'board', 'calendar']);
    expect(rows).toHaveLength(4);
    expect(rows[0].values).toMatchObject({ p2: '2026-05-01', p3: 5, p4: true });
    expect(rows[2].values.p2).toBeUndefined();
    expect(parseNotionDate('March 3, 2025')).toBe('2025-03-03');
    expect(parseNotionDate('soon')).toBeNull();
  });
});

describe('planning a whole export', () => {
  const files = {
    [`Home ${H('1')}.md`]: enc('# Home\n\nWelcome'),
    [`Home ${H('1')}/Child ${H('2')}.md`]: enc('# Child\n\nhi ![p](pic.png)'),
    [`Home ${H('1')}/pic.png`]: new Uint8Array([1, 2, 3]),
    [`Tasks ${H('3')}.csv`]: enc('Name,Status\nWrite,Open\nShip,Open\nTest,Done\nPlan,Open\n'),
    [`Tasks ${H('3')}_all.csv`]: enc('Name,Status\nWrite,Open\n'),
    [`Tasks ${H('3')}/Write ${H('4')}.md`]: enc('# Write\n\nStatus: Open\n\nThe body text'),
    '../escape.md': enc('# no'),
  };
  it('finds pages, sub-pages, a database with its rows, and pictures', () => {
    const plan = planNotionImport(files);
    expect(plan.pages.map((p) => p.title).sort()).toEqual(['Child', 'Home']);
    expect(plan.pages.find((p) => p.title === 'Child')!.parent).toBe(`Home ${H('1')}.md`);
    expect(plan.databases).toHaveLength(1);
    expect(plan.databases[0].title).toBe('Tasks');
    expect(plan.databases[0].rows.map((r) => r.title)).toEqual(['Write', 'Ship', 'Test', 'Plan']);
    expect(plan.databases[0].rows[0].html).toContain('The body text');
    expect(plan.databases[0].rows[0].html).not.toContain('Status: Open');
    expect(plan.images).toEqual([`Home ${H('1')}/pic.png`]);
  });
});
