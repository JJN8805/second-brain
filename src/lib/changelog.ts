/** What changed in each release, newest first. The top entry must match package.json (tests/appInfo.test.ts checks). */
export interface Release {
  version: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: Release[] = [
  {
    version: '0.7.0',
    date: '2026-12-21',
    title: 'One tool strip, and scripts written like Word',
    items: [
      'Documents and scripts are now one thing, Script, and a script looks and works like a Notion page: title, icon and cover, a / menu, block handles, a toolbar over selected text, toggles and callouts.',
      'Tags are gone: no tag field on pages or cards, no Tags screen, no #tag search and no tag nodes in the graph. Tags already on your pages are erased the first time this version opens your notes; everything else stays. Update your computer and your phone together.',
      'One strip of tools for everything on a page, modelled on Sketchpad: Select, Note, List, Table, Frame and More, then Draw (pencil, pen, marker, highlighter), Shapes, Stickers, Fill, Erase and Adjust. The options of the tool in your hand open in one panel beside it, and your last choices are remembered. The separate drawing toolbar and the Done button are gone: Select takes you back to your boxes.',
      'The strip has a Text button (a text box) and a Note button (a small coloured sticky) instead of one Note button, and code boxes can no longer be added (the Code choice is gone from the strip, the / menu, right-click, the note style menu and the key list; a code box already on a page still shows and works). A note’s options box closes when you press anywhere but the box, the strip or a box on the page (or press Esc).',
      'No List button on the strip any more: a note can hold a tick-box list itself (the To-do button on the format bar of a text box or a note: tick a line to strike it through; Markdown exports it as - [x] / - [ ]). A separate list box is still made with the L key, the / menu or the right-click menu, and a repeating list keeps working. The options boxes have no Done button: they close when you press on empty paper (or Esc), and the drawing box closes with Select on the strip or Esc.',
      'Reminders: a new screen (sidebar, the New menu and Ctrl+P) for things to be told about at a time, like a phone’s task list. Each has words, a day, a time and how often it comes back (never, every day, Monday to Friday, every week, month or year). They are grouped Overdue / Today / Tomorrow / Later / Done; ticking one that repeats moves it to its next time, and any tick-box list item with a reminder shows up there too. You are told on the computer and on the phone the way a list item’s reminder already was.',
      'Every tool has its own options box beside the strip, like the drawing tools: Note (Text, Sticky or Code, and a colour), List (how many items), Table (rows and columns), Frame (title and colour) and Select (pick several, select all, hand, fit the page). Adding a box still takes one click; the box then changes the one you just added and sets what the next one starts as, and shrinking never removes anything you typed.',
      'Drawing keys, like Excalidraw: P starts the pen, R a rectangle, O a circle, A an arrow and E the eraser, from the page (Settings → About → Keyboard shortcuts can change them). The strip’s tooltips show them.',
      'Stickers: stamp an emoji on the page and drag it where you want it. Adjust picks what you drew so you can change its colour, size, fill or delete it.',
      'Scripts are written in the same Word-style editor as documents: headings, bold, lists, a word count, and export to Word, PDF or Markdown. The screenplay, TV, stage, two-column, audio and manuscript layouts are gone. A script from an earlier version opens as a document the first time (all its words are kept, and Undo brings the old script back).',
      'Presentations are gone: no slides, slide list or Present mode. A page that had slides opens as an ordinary page, with everything still in its frames.',
      'The “Word, Excel and PowerPoint only” and “Word and Excel only” sets are now one: “Word and Excel only”.',
      'Databases: a page can be a database with typed properties (text, number, select, multi-select, date, checkbox, URL, relation, rollup, formula) and views as a table, board, list, gallery or calendar, each with its own filters, sorts and grouping. Every row is a page you can open and write in. Templates, a New button with defaults and simple automations are included; the AI add-on can fill a property from the row (only with a model on this computer).',
      'More blocks on a script page: table of contents, columns, toggle headings, date chips (@today), page mentions ([[Title]]), bookmarks, pictures, audio, video and files, simple tables, buttons, and synced blocks that stay the same on every page that shows them. Callouts have colours.',
      'Sub-pages with breadcrumbs, a Pages tree in the sidebar (drag a page onto another to nest it), lock page, duplicate page, a gallery of cover pictures, and a Show changes view in the page history.',
      'Search understands is:script, is:database, is:row and edited:today / week / month. Studio can import a Notion export (.zip).',
      'Phone: share text or a web address from any app to Second Brain and it lands in the Inbox as a quick note (rebuild the phone app to get it).',
      'Links, done properly: renaming a page now rewrites every [[link]] to it (when you leave the title field); the page header lists places that write a page’s name without a link, and one choice links it; hold the pointer over a [[link]] to see the page in a small card; a script page or database can have other names (Aa menu → Other names) that links, @ mentions and search all understand.',
      'Links can point inside a page: [[Page#Heading]] scrolls to the heading and [[Page#^box]] to a box (use “Copy link to this heading” in a block’s ⋮⋮ menu, or “Copy link to this box” on a canvas page), and [[Page|words]] is accepted.',
      'secondbrain:// addresses: “Copy a secondbrain:// address of this page” in Ctrl+P, “Open a Second Brain link…” to paste one, and on the computer other programs can open them too (secondbrain://open?page=…, ?title=…, secondbrain://search?q=…, secondbrain://today). secondbrain://new?text=… always asks before it adds a note, showing the words.',
      'Search words that mean more: -word leaves a word out, "an exact phrase", path:Group (or in:Group), /regex/ (add i to ignore case), plus is: and edited: as before. “Save this search…” keeps one under Saved searches in the search box; Ctrl+P → “Delete a saved search…” removes it.',
      'A Live search block on a script page (/ → Live search) lists the pages a search finds and keeps the list up to date; a “Show a page here” block (or type ![[Page]] or ![[Page#Heading]] at the start of a line) shows another page, or one section of it, live and read-only.',
      'Formula (LaTeX) and Diagram (Mermaid) blocks on a script page. They are drawn only when a page has one; a diagram is shown as a picture and nothing in it can run. Markdown writes $$ … $$ and a ```mermaid fence.',
      'Properties on any script page (name and value, up to 30), and “New database from a search…” (Ctrl+P): a database whose rows are the pages a search finds, with Created, Edited, Group and Words built in and each page’s own properties. Its values are read-only there; change them on the page.',
      'Tabs and a side page (laptop): open pages show as tabs above the page; right-click a tab (or Alt+click) to open a script page beside the one you are on and type in both. Switch it off in Settings → Features (Tabs and side page).',
      'Move the selection of a script page to a new sub-page (the ⇥ button on the selection bar), merge a script page into another (Ctrl+P → “Merge this page into another…”: links to it are re-pointed and the old page goes to the Trash), insert a template with {{date}}, {{time}} and {{title}} filled in (/ → Template), and “Show this page as Markdown” with a Copy button.',
      'Your own keyboard shortcut for any command: Settings → About → Your own shortcuts for commands (Ctrl or Alt with a letter; ones already used are refused).',
      'JSON Canvas (.canvas, the open format other canvas apps use): Export → JSON Canvas on a canvas page, and Ctrl+P → “Open a JSON Canvas file…”. Pictures are not included in the export.',
      'Graph colour groups: in the graph’s settings, colour the pages a search finds (for example path:Work).',
      'Markdown copy (desktop app): Settings → Data → Markdown copy keeps every page of every workspace as .md files, with their pictures, in a folder you choose, updated every few minutes. One way only; the app deletes nothing but files it wrote itself.',
    ],
  },
  {
    version: '0.6.2',
    date: '2026-12-11',
    title: 'Easier to find your way around',
    items: [
      'Search (Ctrl+K) now finds any word inside your pages, shows where it found it, and forgives typos. The same box runs actions and can turn what you typed into a new page or a quick note.',
      'Quick note is the first thing offered: on an empty library and at the top of the New menu. It asks only for the words and saves them to your Inbox.',
      'Back and Forward arrows beside Library, so following a link never loses your place.',
      'The library’s search box forgives typos too, and Search looks inside pages in every workspace.',
      'On a phone: pages open at a readable size, Search is in a page’s ⋯ menu and near the top of More, “Commands” is now “All actions”, and the ⋯ menu no longer hides the page title.',
    ],
  },
  {
    version: '0.6.1',
    date: '2026-12-06',
    title: 'Reminders on your computer',
    items: [
      'Reminders set with a to-do item’s bell now also show on a computer while Second Brain is running: as a system notification when the window is not in front, or as a message with a Done button when it is.',
      'Settings → General → Reminders on this computer switches it on or off, asks the system for permission, and can send a test notification.',
      'A repeating list’s attendance page fits a phone’s screen, its table is sized to its rows, and every entry of the Repeat menu has a picture.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-06',
    title: 'Lists that clear themselves, and reminders',
    items: [
      'A checklist can clear itself in a loop: every day, week, month or N days, at a time you choose. Each finished period is logged first (how much was done), and the Attendance page of a repeating list shows a row per period with rate and streaks.',
      'Reminders on list items (the bell): 9am, tomorrow 8am, a date, or day 3 of every period. On the Android phone they show as notifications with Done and Snooze buttons, even with the app closed, and a repeating list shows unticked on its widget when its period ends.',
      'A tick made on a widget after a period ended counts in the new period; the old one is logged with what was ticked until then.',
      'Android: a checklist or note box has a Widget button that makes a home screen widget for that very box. The Quick note widget now takes a title, a page to put the note on, and can make a checklist (one item per line).',
      'A phone turned on its side now gets the phone layout (bottom tabs, the whole toolbar) instead of a clipped laptop layout.',
      'Android: new permissions for notifications, exact alarms and restart (to set alarms again). Settings → General → Reminders shows the state.',
    ],
  },
  {
    version: '0.5.4',
    date: '2026-12-02',
    title: 'Home screen widgets, checked on a real phone',
    items: [
      'Tapping a to-do on the widget now works even after the app was cleared from recent apps (some phones then block widget taps); it opens an invisible helper instead.',
      'The widgets show a real preview in the phone’s widget picker, and Settings → General explains what to do if the “Add” button does nothing (long-press the home screen → Widgets, or allow Second Brain to add home screen shortcuts).',
      'The sidebar footer says “this phone” on a phone.',
    ],
  },
  {
    version: '0.5.3',
    date: '2026-12-02',
    title: 'Clearer links and widget windows',
    items: [
      'The Links dialog says what it is doing (“Link this box … to something”), names the box by its first line, and tells you what a click on a row and “A box…” each do.',
      'A desktop widget window’s “Open in Second Brain” button has its own picture (it looked like Export), and a page shown in a widget no longer has the corner map over it.',
    ],
  },
  {
    version: '0.5.2',
    date: '2026-12-02',
    title: 'Fewer rough edges',
    items: [
      'A script page no longer offers 3D view or page size (they are for canvas pages and showed the raw Fountain text).',
      'On a laptop, Sync and Settings stay pinned at the bottom of the sidebar however long the list is, and on a short screen the Recent list shows fewer pages.',
      'History and the other dialogs opened from the page header have ordinary buttons again; “Done” while drawing no longer covers Excalidraw’s library button; the save status stays at the right of the header.',
      'A new check, scripts/dialogs-check.mjs, opens every laptop dialog and menu and takes a picture of each.',
    ],
  },
  {
    version: '0.5.1',
    date: '2026-12-02',
    title: 'A clearer page header and a calmer graph',
    items: [
      'On a laptop the page header keeps Outline, History and Export with their words, and the less-used actions (save as template, 3D view, page size and tidy, move to another workspace, archive) are under one ⋯ menu instead of five unlabelled icons. A phone keeps its own panel.',
      'The graph view opens with the picture and the list of notes first; its settings panel is a click away (Settings).',
      'In a spreadsheet the toolbar buttons are “Open CSV” and “Save CSV”, so they are not mistaken for the page’s Export.',
      'The script screen puts the cursor in the last line when it opens, so the element buttons are usable at once.',
      'The group page’s breadcrumb is no longer hidden, and Settings → Features now says Studio and mentions scripts.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-11-26',
    title: 'Home screen widgets on Android',
    items: [
      'Three widgets for the phone’s home screen that work while Second Brain is closed: a to-do list (tick things off, add new ones; show everything open or one checklist), a quick note (type without opening the app) and a page (read it at a glance, tap to open).',
      'What you do on a widget joins your notes the next time you open the app, then syncs as usual. New to-dos with no list of their own, and quick notes, go to the Inbox page.',
      'Add them from Settings → General, or by long-pressing the home screen and choosing Widgets.',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-11-25',
    title: 'A calmer library toolbar',
    items: [
      'The library toolbar on a laptop now reads left to right: search first (wider, and “/” jumps to it), then Sort, a divider, Select, and the New page button with an arrow that opens the whole New menu (card, document, spreadsheet, presentation, script, group).',
      'Sync moved to the bottom of the sidebar, next to Settings, with its status dot; it is still in the toolbar on a phone.',
      'The toolbar stays at the top while a long list scrolls.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-25',
    title: 'A clearer layout: one New button, a grouped sidebar',
    items: [
      'A New button makes anything from one place: a page, a card, today’s journal page, a document, spreadsheet, presentation or script, or a group. On a phone, the raised middle tab opens the same menu.',
      'The sidebar is grouped by what you want to do: Library (All pages, Cards, Journal), Organize (Groups, Tags, pages not in a group) and Studio, with Templates, Archive and Trash kept quietly at the bottom. Counts show only when there is something to count.',
      'The documents / spreadsheets / presentations / scripts hub is now called Studio, so “Workspace” means only the separate desks (Main, Student…).',
      'An empty library offers “Or start with” tiles for every kind of thing you can make.',
      'The page header separates what the page is (group, tags, links) from what you can do with it (outline, 3D, history, export).',
      'On a phone, New is now the raised middle tab (always in reach, never floating over a list), Search is the first row of More, and the small controls on the Cards, Journal, Groups and Templates screens are finger-sized with their full words. The phone audit now also catches clipped button text.',
      'The research and the rules behind this are in docs/ui-principles.md.',
    ],
  },
  {
    version: '0.3.2',
    date: '2026-11-25',
    title: 'Workspace (and Scripts) show up on older copies',
    items: [
      'A copy that had saved its add-on choice before Workspace ran by default (for example with only AI and OCR on) never showed Workspace, so documents, spreadsheets, presentations and scripts were missing. Workspace is now switched on once for such a copy; turning it off in Settings → Add-ons afterwards is respected.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-11-25',
    title: 'Move whole card folders between workspaces',
    items: [
      'A card folder or section’s ⋯ menu can move or copy it to another workspace together with every section inside it and all their cards. A section that is moved becomes a folder at the top of the other workspace; copies get new ids and share the pictures.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-11-25',
    title: 'Scripts, and cards that move between workspaces',
    items: [
      'A new kind of page for writing scripts: screenplay, multi-camera TV, stage play, two-column video | audio, audio drama / podcast, and a story manuscript. Each lays the page out the way that form is written (margins, capitals, centred speakers, double spacing, brackets for sound cues).',
      'Write like a screenwriting program: Enter picks the next element (cue → dialogue → action), Tab or Ctrl+1…9 changes the element, a type-ahead offers character names, places, times of day and transitions, and typing INT. or CUT TO: makes the heading or transition by itself.',
      'A side panel with the scene list (move a scene up or down with everything in it), scenes as index cards with a summary, who speaks (with a rename-everywhere), ten ready-made story structures (three acts, Save the Cat, eight sequences, Hero’s Journey, story circle, five acts, TV hour) added as an outline with the page each beat usually falls on, and the title page.',
      'Pages, running time and word count follow the form (a page a minute for a screenplay, spoken words for audio, about 250 words a page for a manuscript); long speeches continue on the next page with (MORE) and (CONT’D).',
      'Scripts are stored as Fountain text, the plain format that Highland, Fade In, WriterDuet, Celtx and others read, so they open anywhere; an older version of the app shows one as a readable text box. Export as PDF with real text, Fountain, or text as printed.',
      'On a phone the script is a reading and writing layout of its own, with the element types as a strip of pictures above the keyboard and the side panel as a full screen.',
      'Cards can be copied or cut and pasted into another workspace (from a card’s ⋯ button, right-click, or its detail window), and moved or copied directly with a Workspace button. Paste appears as a bar (or Ctrl+V, or the command palette) in the workspace you open.',
    ],
  },
  {
    version: '0.2.3',
    date: '2026-11-22',
    title: 'Pictures before words',
    items: [
      'Every menu now shows a small picture beside each entry, so you can pick by the picture.',
      'On a phone, a selected box’s buttons are pictures (its kind, style, header, colour, layer, link, copy, delete…), the text bar’s list, clear, insert and done buttons are pictures, and Sync and Select in the library are pictures; the words stay in the tooltip and for screen readers.',
      'The page’s ⋯ panel is a grid of picture tiles. A selected frame has its own strip of finger-sized buttons at the bottom instead of tiny icons in its heading, and a tap on a frame’s title only selects it (double-tap edits).',
      'Settings → Data buttons carry pictures too.',
    ],
  },
  {
    version: '0.2.2',
    date: '2026-11-22',
    title: 'A tidier phone',
    items: [
      'Every screen of the phone layout was walked through and fixed: the folder tree on Cards starts rolled up, dropdowns and headers no longer clip, the journal, library and cards headers are compact, and cards come two to a row.',
      'Menus open as a sheet from the bottom, messages sit above the tab bar, Settings fills the screen, and the pick bar, the box buttons and the 3D and graph views fit the screen.',
      'Documents and presentations fit the phone, a presentation’s slide list opens on request, and a tap on Done in the text bar closes the keyboard and brings back the box’s own buttons.',
      'The new Today strip, the Today and Find dialogs and the template picker are laid out properly (the picker showed blank rows).',
    ],
  },
  {
    version: '0.2.1',
    date: '2026-11-22',
    title: 'Pictures for card folders and sections',
    items: [
      'A card folder or section can have its own picture: shown small in its heading and as a banner at the top of it. Add, change or remove it from its menu or its edit form. It syncs to your phone and is kept in backups and archive files.',
      'Export a workspace as a small website, or as Markdown files with their pictures.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-11-22',
    title: 'Workspaces, the phone, and much more',
    items: [
      'Workspaces: separate desks inside one app (for example Student and Content creator), each with its own pages, groups, cards, journal and archive, in one library. Move, copy, link and search across them; switch with Ctrl+Alt+1–9; drop a page card on a workspace; quick notes into an Inbox (Ctrl+Alt+N); Today across all of them; archive or export one workspace.',
      'A phone layout of its own, with a bottom tab bar, a docked toolbar above the keyboard, and a touch way for every keyboard shortcut. `npm run phone` installs the current build on your phone and keeps its notes.',
      'The 3D page view: orbit, zoom to the pointer, named views, a depth grip, and the last view remembered per page.',
      'A / menu to insert boxes, turn a note into a list, page icons and cover pictures, favorites and recent pages, focus mode.',
      'Collapsible headers on text and sticky notes; GIFs and videos on pages and cards; box links between pages; frames you can colour.',
      'Archive pages you want out of the way; pick several pages at once; one dated .zip archive of everything (or of one workspace), with an optional automatic one.',
      'Pairing your phone with one link or QR code instead of typing an address and code.',
      'Fewer pauses: switching windows and syncing now read only what changed, and background tidying waits until the app has been open a while.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-09',
    title: 'The first release',
    items: [
      'A free canvas for notes (text, sticky and code in one box), pictures, checklists, code, tables, audio, PDFs, cards and frames, with arrows and a drawing layer.',
      'Finite pages with edges, plus the original endless canvas.',
      'Syncs between your computer and phone over your own network, encrypted, with no server or account.',
      'The Journal: a page for every day, a weekly review and attendance tracking.',
      'Right-click menus, align and spread, lock in place, Ctrl+drag to copy, Tab to branch, a map for big pages and a hand tool.',
      'One-letter keys you can change, and a shortcut sheet on the ? key.',
      'Tidy this page, layers above or below the drawing, undo that covers every change.',
      'Encrypted backups, PDF, PNG and Markdown export, colour themes.',
      'Optional AI assistant and picture-reading add-ons that only send what you choose, after you see it.',
    ],
  },
];

export const latestRelease = (): Release => CHANGELOG[0];
