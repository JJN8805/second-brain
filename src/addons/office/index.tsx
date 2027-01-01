import type { AddOnModule } from '../types';
import { createOfficePage } from '../../store/office';
import { navigate } from '../../lib/route';
import { OFFICE_LABEL, type OfficeApp } from '../../lib/office/app';
import { ScriptScreen } from '../../components/script/ScriptScreen';
import { ScriptUpgrade } from '../../components/script/ScriptUpgrade';
import { DatabaseScreen } from '../../components/database/DatabaseScreen';
import { SheetScreen } from '../../components/office/SheetScreen';
import { OfficeSettings } from './Settings';
import { openFileAsPage } from '../../components/office/openFile';
import { newSourceDatabase } from '../../store/sourceDatabase';
import { chooseNotionExport } from '../../store/notionImport';
import { workspaceOn, isFeatureOn } from '../../lib/features';
import { useFeatures } from '../../store/features';
import { WorkspaceView } from './WorkspaceView';

const ICON = { doc: 'edit', sheet: 'table', database: 'database' } as const;
const make = (app: OfficeApp) => () => {
  const page = createOfficePage(app);
  if (page) navigate({ name: 'page', id: page.id });
};

const addon: AddOnModule = {
  Settings: OfficeSettings,
  navItem: { label: 'Studio', icon: 'edit' },
  navVisible: () => workspaceOn(useFeatures.getState().disabled),
  View: WorkspaceView,
  pageApps: { database: { Screen: DatabaseScreen }, doc: { Screen: ScriptScreen }, script: { Screen: ScriptUpgrade }, sheet: { Screen: SheetScreen } },
  commands: () => [
    ...(['doc', 'database', 'sheet'] as const).filter((app) => isFeatureOn(useFeatures.getState().disabled, app)).map((app) => ({ id: `office-new-${app}`, icon: ICON[app], title: `New ${OFFICE_LABEL[app].toLowerCase()}`, run: make(app) })),
    ...(isFeatureOn(useFeatures.getState().disabled, 'database') ? [{ id: 'office-db-from-search', icon: 'database' as const, title: 'New database from a search…', run: () => void newSourceDatabase() }] : []),
    ...(isFeatureOn(useFeatures.getState().disabled, 'doc') ? [{ id: 'office-open-doc', icon: 'edit' as const, title: 'Open a Word file as a script…', run: () => openFileAsPage('doc') }] : []),
    ...(isFeatureOn(useFeatures.getState().disabled, 'doc') ? [{ id: 'office-import-notion', icon: 'download' as const, title: 'Import a Notion export (.zip)…', run: chooseNotionExport }] : []),
    ...(isFeatureOn(useFeatures.getState().disabled, 'sheet') ? [{ id: 'office-open-sheet', icon: 'table' as const, title: 'Open an Excel or CSV file…', run: () => openFileAsPage('sheet') }] : []),
  ],
};

export default addon;
