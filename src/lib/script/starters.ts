/** The ways to start a script (pure). A script is written as an ordinary Word-style document, so a starter is just text with headings, bold names and paragraphs. */
export interface ScriptStarter {
  id: string;
  title: string;
  description: string;
  /** The page's title. */
  pageTitle: string;
  html: string;
}

export const SCRIPT_STARTERS: ScriptStarter[] = [
  {
    id: 'script-screenplay',
    title: 'Blank script',
    description: 'A title and a first scene to write over.',
    pageTitle: 'Untitled script',
    html: '<h1>Untitled script</h1><p><em>Written by …</em></p><h2>Scene 1 — Where and when</h2><p>Say what we see and hear.</p><p><strong>NAME</strong></p><p>What they say.</p>',
  },
  {
    id: 'script-scene',
    title: 'Scene with dialogue',
    description: 'One finished scene to see how it can look.',
    pageTitle: 'Untitled script',
    html: '<h1>Untitled script</h1><p><em>Written by …</em></p><h2>Scene 1 — Kitchen, morning</h2><p>Grey light. A kettle ticks as it cools. Mara stands at the window with a letter she has not opened.</p><p><strong>MARA</strong> <em>(to herself)</em></p><p>Not today.</p><p>She slides the letter under the fruit bowl. The kettle clicks off.</p><p style="text-align: right">Cut to:</p><h2>Scene 2 — Street, continuing</h2><p></p>',
  },
  {
    id: 'script-outline',
    title: 'Story outline',
    description: 'Setup, conflict and resolution as headings to fill in.',
    pageTitle: 'Story outline',
    html: '<h1>Story outline</h1><h2>Setup</h2><p>Who we meet and what they want.</p><h2>Conflict</h2><p>What gets in the way, and how it gets worse.</p><h2>Turning point</h2><p>The moment everything changes.</p><h2>Resolution</h2><p>How it ends, and what is different.</p>',
  },
];

export const scriptStarterById = (id: string) => SCRIPT_STARTERS.find((s) => s.id === id);
