import { describe, expect, it } from 'vitest';
import { normalizePerThemePalettes } from '@/constants/theme';

describe('normalizePerThemePalettes', () => {
  it('accepte le format par-thème', () => {
    const input = { dark: { accent: '#00FF88', bg: '#0A0C10' }, light: { accent: '#00A85A' } };
    const result = normalizePerThemePalettes(input);
    expect(result.dark).toEqual({ accent: '#00FF88', bg: '#0A0C10' });
    expect(result.light).toEqual({ accent: '#00A85A' });
  });

  it('applique l’ancienne palette unique aux deux thèmes (migration v1)', () => {
    const legacy = { accent: '#FF6B35', primary: '#3D7EFF' };
    const result = normalizePerThemePalettes(legacy);
    expect(result.dark).toEqual(legacy);
    expect(result.light).toEqual(legacy);
  });

  it('renvoie des palettes vides pour une entrée invalide', () => {
    expect(normalizePerThemePalettes(null)).toEqual({ dark: {}, light: {} });
    expect(normalizePerThemePalettes('oops')).toEqual({ dark: {}, light: {} });
    expect(normalizePerThemePalettes(['#FF0000'])).toEqual({ dark: {}, light: {} });
  });

  it('tolère un objet partiellement formé (un seul thème défini)', () => {
    const result = normalizePerThemePalettes({ dark: { accent: '#00FF88' } });
    expect(result.dark).toEqual({ accent: '#00FF88' });
    expect(result.light).toEqual({});
  });
});
