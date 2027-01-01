/**
 * What the app can switch off, and the ready-made sets ("profiles"). Pure: the list, the profiles and the rules; the stored choice and the
 * switches on screen are in `store/features.ts` and the Features tab of Settings.
 *
 * A switched-off feature disappears from the screens (sidebar, menus, toolbars, shortcuts, the command palette). Nothing is deleted:
 * pages, cards and links stay in the database and sync, so a feature can be switched back on and everything is there.
 */
export type FeatureId =
  | 'canvas' | 'journal' | 'cards' | 'groups' | 'templates' | 'archive' | 'reminders' | 'workspaces' | 'links' | 'graph' | 'space' | 'media' | 'drawing' | 'widgets' | 'sync'
  | 'doc' | 'sheet' | 'database' | 'tabs';

export interface FeatureInfo {
  id: FeatureId;
  label: string;
  description: string;
  section: 'Studio' | 'Pages' | 'Tools' | 'Devices';
  /** Needs another feature: with that one off, this one is off too. */
  needs?: FeatureId;
}

export const FEATURES: readonly FeatureInfo[] = [
  { id: 'doc', section: 'Studio', label: 'Scripts', description: 'Pages to write on, like Notion: headings, lists, to-dos, callouts and toggles, with a / menu. Also for screenplays, stories and plain documents.' },
  { id: 'database', section: 'Studio', label: 'Databases', description: 'Tables whose rows are pages, with properties, filters, relations and board, calendar, list and gallery views.', needs: 'doc' },
  { id: 'sheet', section: 'Studio', label: 'Spreadsheets', description: 'Excel-style spreadsheets with formulas.' },
  { id: 'canvas', section: 'Pages', label: 'Free canvas pages', description: 'Creating pages where boxes can go anywhere. Existing pages still open.' },
  { id: 'journal', section: 'Pages', label: 'Journal', description: 'A page for each day, the weekly review and attendance.' },
  { id: 'cards', section: 'Pages', label: 'Cards', description: 'Cards with a picture and details, filed in folders.' },
  { id: 'groups', section: 'Pages', label: 'Groups', description: 'Putting pages in groups.' },
  { id: 'templates', section: 'Pages', label: 'Templates', description: 'Starting pages from templates and saving your own.' },
  { id: 'archive', section: 'Pages', label: 'Archive', description: 'Putting pages and cards away in the Archive, out of the library but kept.' },
  { id: 'reminders', section: 'Pages', label: 'Reminders', description: 'A Reminders screen: things to be told about at a time, once or repeating, here and on the phone.' },
  { id: 'workspaces', section: 'Pages', label: 'Workspaces', description: 'Separate desks in one app (for example Student and Content creator), each with its own pages, groups, cards and journal, linked and moved between.' },
  { id: 'tabs', section: 'Tools', label: 'Tabs and side page', description: 'Open pages as tabs and show a script page beside the one you are on (laptop only).' },
  { id: 'links', section: 'Tools', label: 'Links', description: 'Links between boxes, pages and cards, and [[page]] links in text.' },
  { id: 'graph', section: 'Tools', label: 'Graph view', description: 'A map of how pages and cards link.', needs: 'links' },
  { id: 'space', section: 'Tools', label: '3D page view', description: 'Seeing a page’s boxes in 3D, placing them nearer or further away, and writing notes there.', needs: 'canvas' },
  { id: 'media', section: 'Tools', label: 'Pictures, audio and PDFs', description: 'Adding pictures, recordings and PDF files to a canvas page.' },
  { id: 'drawing', section: 'Tools', label: 'Drawing', description: 'The drawing layer on a page.' },
  { id: 'widgets', section: 'Devices', label: 'Widgets', description: 'Pinning pages and boxes to the desktop, and home screen widgets on an Android phone.' },
  { id: 'sync', section: 'Devices', label: 'Sync with a phone', description: 'Syncing with your phone over the local network.' },
];

export const FEATURE_IDS: readonly FeatureId[] = FEATURES.map((f) => f.id);
export const isFeatureId = (v: unknown): v is FeatureId => typeof v === 'string' && FEATURE_IDS.includes(v as FeatureId);

export type ProfileId = 'everything' | 'office' | 'notes';

export interface Profile {
  id: ProfileId;
  label: string;
  description: string;
  /** Features that are off. */
  off: FeatureId[];
  /** Whether the Workspace add-on runs. */
  workspace: boolean;
}

const ALL_BUT_WORKSPACE: FeatureId[] = ['database', 'canvas', 'journal', 'cards', 'groups', 'templates', 'archive', 'reminders', 'workspaces', 'links', 'graph', 'space', 'media', 'drawing', 'widgets', 'sync', 'tabs'];

export const PROFILES: readonly Profile[] = [
  { id: 'everything', label: 'Everything', description: 'Every feature: canvas pages, cards, journal, links, scripts and spreadsheets.', off: [], workspace: true },
  { id: 'office', label: 'Word and Excel only', description: 'Scripts and spreadsheets, and nothing else. Your pages are listed in All pages.', off: ALL_BUT_WORKSPACE, workspace: true },
  { id: 'notes', label: 'Notes without Studio', description: 'The free canvas, cards, journal and links, without scripts and spreadsheets.', off: ['doc', 'sheet'], workspace: false },
];

export const profileById = (id: unknown): Profile | undefined => PROFILES.find((p) => p.id === id);

/** The saved list of switched-off features, or `fallback` when nothing valid was saved (a feature this version doesn't know is dropped). */
export function parseDisabled(raw: string | null, fallback: readonly FeatureId[] = []): FeatureId[] {
  if (raw === null) return [...fallback];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? [...new Set(v.filter(isFeatureId))] : [...fallback];
  } catch {
    return [...fallback];
  }
}

/** Everything that is really off: what was switched off, and what needs one of those. */
export function effectiveOff(disabled: readonly FeatureId[]): Set<FeatureId> {
  const off = new Set(disabled);
  for (const f of FEATURES) if (f.needs && off.has(f.needs)) off.add(f.id);
  return off;
}

export const isFeatureOn = (disabled: readonly FeatureId[], id: FeatureId): boolean => !effectiveOff(disabled).has(id);

/** Which ready-made set the switches match exactly, or 'custom'. */
export function profileOf(disabled: readonly FeatureId[], workspace: boolean): ProfileId | 'custom' {
  const want = [...effectiveOff(disabled)].sort().join(',');
  return PROFILES.find((p) => p.workspace === workspace && [...effectiveOff(p.off)].sort().join(',') === want)?.id ?? 'custom';
}

/** The ready-made set a build ships with (set when it is made: `FEATURE_PROFILE=office npm run dev`), or 'everything'. */
export function buildProfile(raw: unknown = typeof __FEATURE_PROFILE__ === 'string' ? __FEATURE_PROFILE__ : ''): Profile {
  return profileById(raw) ?? PROFILES[0];
}

/** Whether any part of Workspace is on: the Workspace screen and its commands need at least one of the two. */
export const workspaceOn = (disabled: readonly FeatureId[]): boolean => (['doc', 'sheet', 'database'] as const).some((f) => isFeatureOn(disabled, f));
