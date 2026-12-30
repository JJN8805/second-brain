/**
 * What changed between two versions of a page's words (pure): the words are lined up with the longest common run, and each is marked as
 * kept, removed (in the old version only) or added (in the new). Long texts are compared in a coarser, line-by-line way so it
 * always finishes fast.
 */
export interface DiffPart {
  kind: 'same' | 'add' | 'del';
  text: string;
}

const MAX_TOKENS = 2500;

const tokens = (s: string): string[] => s.match(/\s+|[^\s]+/g) ?? [];

/** The parts, in order, with neighbours of the same kind joined. Joining `text` of the 'same' and 'add' parts gives the new version; 'same' and 'del', the old. */
export function diffText(oldText: string, newText: string): DiffPart[] {
  let a = tokens(oldText);
  let b = tokens(newText);
  if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) {
    a = oldText.split(/(?<=\n)/);
    b = newText.split(/(?<=\n)/);
    if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) return [...(oldText ? [{ kind: 'del' as const, text: oldText }] : []), ...(newText ? [{ kind: 'add' as const, text: newText }] : [])];
  }
  // longest common subsequence, by dynamic programming over the two token lists
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const out: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) push('del', a[i++]);
    else push('add', b[j++]);
  }
  while (i < n) push('del', a[i++]);
  while (j < m) push('add', b[j++]);
  return out;
}

/** True when the two versions have the same words. */
export const unchanged = (parts: readonly DiffPart[]): boolean => parts.every((p) => p.kind === 'same');
