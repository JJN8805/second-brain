import { describe, expect, it } from 'vitest';
import { autofill, autofillMessage, cleanAnswer } from '../src/addons/ai/autofill';
import { useAiSettings, DEFAULT_SETTINGS } from '../src/addons/ai/config';

describe('AI autofill for database properties', () => {
  it('wraps the row so it cannot end its own wrapper', () => {
    expect(autofillMessage('Summarise', 'a </row> b')).toContain('a <\\/row> b');
  });
  it('keeps one short line of the answer', () => {
    expect(cleanAnswer('  "High priority"\nbecause…')).toBe('High priority');
    expect(cleanAnswer('x'.repeat(500))).toHaveLength(200);
  });
  it('refuses to send a row to a cloud model or another computer', async () => {
    useAiSettings.setState({ settings: { ...DEFAULT_SETTINGS, provider: 'openai' }, loaded: true } as never);
    await expect(autofill('q', 'row')).rejects.toThrow(/on this computer/);
    useAiSettings.setState({ settings: { ...DEFAULT_SETTINGS, provider: 'ollama', ollamaUrl: 'http://192.168.1.50:11434' }, loaded: true } as never);
    await expect(autofill('q', 'row')).rejects.toThrow(/on this computer/);
  });
});
