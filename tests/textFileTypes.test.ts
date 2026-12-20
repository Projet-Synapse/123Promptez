import { describe, it, expect, vi } from 'vitest';
import { isMarkdownFileName, isTextFileName, stripTextExtension, textPickerTypes, fileExtension } from '../services/textFileTypes';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

describe('textFileTypes (.mdx)', () => {
  it('reconnaît .mdx comme Markdown et texte', () => {
    expect(isMarkdownFileName('guide.MDX')).toBe(true);
    expect(isMarkdownFileName('note.md')).toBe(true);
    expect(isTextFileName('prompt.mdx')).toBe(true);
    expect(isTextFileName('image.png')).toBe(false);
    expect(fileExtension('sansext')).toBe('');
  });
  it("retire l'extension .mdx du titre", () => {
    expect(stripTextExtension('Mon guide.mdx')).toBe('Mon guide');
    expect(stripTextExtension('a.md')).toBe('a');
    expect(stripTextExtension('b.txt')).toBe('b');
  });
  it('sélecteur web : accept liste .mdx explicitement', () => {
    const t = textPickerTypes('web');
    expect(t).toContain('.mdx');
    expect(t).toContain('.md');
    expect(t).not.toContain('*/*');
  });
  it('sélecteur natif : */* pour que .mdx reste visible', () => {
    expect(textPickerTypes('android')).toEqual(['*/*']);
  });
});
