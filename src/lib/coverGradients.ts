/** Built-in cover pictures (pure): a name and the colour stops of a gradient. They are drawn to a picture and stored like any cover, so they sync and back up as files. */
export interface CoverGradient {
  id: string;
  name: string;
  stops: [string, string] | [string, string, string];
}

export const COVER_GRADIENTS: readonly CoverGradient[] = [
  { id: 'sunset', name: 'Sunset', stops: ['#ff9966', '#ff5e62'] },
  { id: 'ocean', name: 'Ocean', stops: ['#2193b0', '#6dd5ed'] },
  { id: 'forest', name: 'Forest', stops: ['#11998e', '#38ef7d'] },
  { id: 'lavender', name: 'Lavender', stops: ['#a18cd1', '#fbc2eb'] },
  { id: 'night', name: 'Night', stops: ['#0f2027', '#203a43', '#2c5364'] },
  { id: 'peach', name: 'Peach', stops: ['#ffecd2', '#fcb69f'] },
  { id: 'mist', name: 'Mist', stops: ['#e0eafc', '#cfdef3'] },
  { id: 'berry', name: 'Berry', stops: ['#8e2de2', '#4a00e0'] },
];

export const gradientById = (id: string): CoverGradient | undefined => COVER_GRADIENTS.find((g) => g.id === id);
