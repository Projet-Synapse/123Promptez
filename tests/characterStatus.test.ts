import { describe, it, expect } from 'vitest';
import {
  normalizeSimulationMemory, normalizeLifeStatus, mergeLifeStatus, mergeMemoryItems, emptyMemoryItem,
  emptySimulationMemory, formatMemoryForPrompt,
} from '@/types/simulationMemory';
import { buildCharacterGuardBlock } from '@/services/roleplayNarration';
import { statusChangeIndicatorLines } from '@/services/systemIndicators';
import { ROLEPLAY_RULES, defaultRules } from '@/services/roleplayRules';

describe('statut vivant / mort', () => {
  it('valeur absente ou inconnue = vivant', () => {
    expect(normalizeLifeStatus(undefined)).toBe('vivant');
    expect(normalizeLifeStatus('')).toBe('vivant');
    expect(normalizeLifeStatus('???')).toBe('vivant');
    expect(normalizeLifeStatus('Mort')).toBe('mort');
    expect(normalizeLifeStatus('décédée')).toBe('mort');
  });
  it('migration sans perte des fiches existantes et synchronisées', () => {
    const m = normalizeSimulationMemory({ characters: [
      { name: 'A', extraInfo: 'Note', userEdited: true },
      { name: 'B', statut: 'mort' },
      { name: 'C', status: 'vivant' },
    ] });
    expect(m.characters.map((c) => normalizeLifeStatus(c.status))).toEqual(['vivant', 'mort', 'vivant']);
    expect(m.characters[0].extraInfo).toBe('Note');
    expect(m.characters[0].userEdited).toBe(true);
  });
  it('mise à jour auto : passe à mort, ne revient pas à vivant sauf résurrection explicite', () => {
    expect(mergeLifeStatus('vivant', 'mort')).toBe('mort');
    expect(mergeLifeStatus('mort', 'vivant')).toBe('mort');
    expect(mergeLifeStatus('mort', undefined)).toBe('mort');
    expect(mergeLifeStatus('mort', 'vivant', true)).toBe('vivant');
    const prev = [emptyMemoryItem({ name: 'B', status: 'mort' })];
    expect(mergeMemoryItems(prev, [emptyMemoryItem({ name: 'B', status: 'vivant' })])[0].status).toBe('mort');
    expect(mergeMemoryItems(prev, [{ ...emptyMemoryItem({ name: 'B', status: 'vivant' }), resurrection: true }])[0].status).toBe('vivant');
    expect(mergeMemoryItems([emptyMemoryItem({ name: 'A' })], [emptyMemoryItem({ name: 'A', status: 'mort' })])[0].status).toBe('mort');
  });
  it('une fiche modifiée à la main n’est jamais écrasée par la mise à jour auto', () => {
    const manual = emptyMemoryItem({ name: 'B', status: 'vivant', userEdited: true });
    const out = mergeMemoryItems([manual], [emptyMemoryItem({ name: 'B', status: 'mort' })])[0];
    expect(normalizeLifeStatus(out.status)).toBe('vivant');
    expect(out.userEdited).toBe(true);
  });
  it('le statut figure dans la mémoire envoyée à l’IA', () => {
    const mem = emptySimulationMemory({ initialized: true, characters: [emptyMemoryItem({ name: 'A' }), emptyMemoryItem({ name: 'B', status: 'mort' })] });
    const txt = formatMemoryForPrompt(mem);
    expect(txt).toContain('statut: vivant');
    expect(txt).toContain('statut: mort');
  });
  it('la fiche condensée est vide par défaut et signale un personnage mort si la joueuse active le bloc', () => {
    const chars = [emptyMemoryItem({ name: 'B', status: 'mort', personality: 'Calme' })];
    expect(buildCharacterGuardBlock(chars, ['B arrive.'])).toBe('');
    const customRules: typeof defaultRules = (id, vars) => (id === 'guardIntro' ? 'Personnages :' : defaultRules(id, vars));
    expect(buildCharacterGuardBlock(chars, ['B arrive.'], customRules)).toContain('Statut : mort');
    const alive = [emptyMemoryItem({ name: 'B', personality: 'Calme' })];
    expect(buildCharacterGuardBlock(alive, ['B arrive.'], customRules)).not.toContain('Statut : mort');
  });
  it('règle « Personnages morts » vide par défaut (page blanche) et modifiable', () => {
    const rule = ROLEPLAY_RULES.find((r) => r.id === 'deadCharacters')!;
    expect(rule).toBeTruthy();
    expect(defaultRules('deadCharacters')).toBe('');
  });
  it('indicateurs de changement de statut', () => {
    const before = [{ name: 'B', key: 'b', status: 'vivant' }];
    expect(statusChangeIndicatorLines(before, [{ name: 'B', key: 'b', status: 'mort' }])).toEqual(['B : mort']);
    expect(statusChangeIndicatorLines([{ name: 'B', key: 'b', status: 'mort' }], before, true)).toEqual(['B : vivant (par toi)']);
    expect(statusChangeIndicatorLines(before, [{ name: 'B', key: 'b' }])).toEqual([]);
    expect(statusChangeIndicatorLines([], [{ name: 'N', key: 'n', status: 'mort' }])).toEqual([]);
  });
});
