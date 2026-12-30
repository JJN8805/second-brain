import { describe, expect, it } from 'vitest';
import { bindCommand, comboOf, comboProblem, commandFor, parseCommandKeys, showCombo } from '../src/lib/commandKeys';

const ev = (code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}, key = '') => ({ key: key || code.replace(/^Key|^Digit/, ''), code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe('command shortcuts', () => {
  it('writes a key press as a combination', () => {
    expect(comboOf(ev('KeyJ', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+J');
    expect(comboOf(ev('KeyJ', { metaKey: true, altKey: true }))).toBe('Ctrl+Alt+J');
    expect(comboOf(ev('Digit4', { altKey: true }))).toBe('Alt+4');
    expect(comboOf(ev('F6', {}, 'F6'))).toBe('F6');
    expect(comboOf(ev('ShiftLeft', { shiftKey: true }, 'Shift'))).toBeNull();
    expect(comboOf(ev('Enter', { ctrlKey: true }, 'Enter'))).toBeNull();
  });
  it('refuses combinations that would break typing or are taken', () => {
    expect(comboProblem('J')).toMatch(/Ctrl/);
    expect(comboProblem('Shift+J')).toMatch(/Ctrl/);
    expect(comboProblem('Ctrl+J')).toMatch(/Shift or Alt/);
    expect(comboProblem('Ctrl+Alt+3')).toMatch(/workspace/);
    expect(comboProblem('Ctrl+Shift+Z')).toMatch(/already used/);
    expect(comboProblem('F5')).toMatch(/already used/);
    expect(comboProblem('Ctrl+Alt+J')).toBeNull();
    expect(comboProblem('Alt+J')).toBeNull();
    expect(comboProblem('F8')).toBeNull();
  });
  it('binds, rebinds, unbinds and refuses a combination twice', () => {
    let k = {};
    const a = bindCommand(k, 'tidy', 'Ctrl+Alt+T');
    expect(a.ok && (k = a.keys)).toBeTruthy();
    expect(bindCommand(k, 'undo', 'Ctrl+Alt+T').ok).toBe(false);
    expect(bindCommand(k, 'tidy', 'Ctrl+Alt+T').ok).toBe(true); // the same command may keep its own
    const moved = bindCommand(k, 'tidy', 'Ctrl+Alt+Y');
    expect(moved.ok && moved.keys).toEqual({ tidy: 'Ctrl+Alt+Y' });
    const gone = bindCommand(k, 'tidy', null);
    expect(gone.ok && gone.keys).toEqual({});
  });
  it('finds the command for a key press', () => {
    expect(commandFor({ tidy: 'Ctrl+Alt+T' }, ev('KeyT', { ctrlKey: true, altKey: true }))).toBe('tidy');
    expect(commandFor({ tidy: 'Ctrl+Alt+T' }, ev('KeyT', { ctrlKey: true }))).toBeNull();
  });
  it('repairs stored data', () => {
    expect(parseCommandKeys('garbage')).toEqual({});
    expect(parseCommandKeys('[1]')).toEqual({});
    expect(parseCommandKeys({ a: 'Ctrl+Alt+J', b: 'Ctrl+Alt+J', c: 'J', 'bad id!': 'Ctrl+Alt+K', d: 5 })).toEqual({ a: 'Ctrl+Alt+J' });
  });
  it('shows Cmd on a Mac', () => {
    expect(showCombo('Ctrl+Alt+J', true)).toBe('Cmd+Opt+J');
    expect(showCombo('Ctrl+Alt+J', false)).toBe('Ctrl+Alt+J');
  });
});
