import { sourceDatabase } from '../lib/office/baseRows';
import { cleanQuery } from '../lib/queryRun';
import { createDatabase } from './database';
import { ask } from './ui';

/** "New database from a search": asks for the words, then makes a database whose rows are the pages they match. */
export async function newSourceDatabase(): Promise<void> {
  const raw = await ask({ title: 'Database from a search', text: 'The rows are the pages this search finds, for example path:Projects or is:script edited:month. Values come from each page’s properties.', okLabel: 'Create', placeholder: 'path:Projects' });
  const q = cleanQuery(raw);
  if (!q) return;
  const page = createDatabase(q.length > 40 ? 'Pages' : `Pages: ${q}`, sourceDatabase(q));
  const { navigate } = await import('../lib/route');
  navigate({ name: 'page', id: page.id });
}
