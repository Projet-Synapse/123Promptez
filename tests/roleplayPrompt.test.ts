import { describe, expect, it } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { NARRATION_REMINDER, TENSE_SCENE_RULE } from '@/services/roleplayNarration';
import { CLOCK_MARKER_RULE, parseTimeMarker } from '@/types/simulationClock';
import { emptySimulationData } from '@/types/simulation';
import { emptyMemoryItem, emptySimulationMemory, mergeMemoryItems, normalizeSimulationMemory } from '@/types/simulationMemory';

function sim() {
  const s = emptySimulationData();
  s.memory = emptySimulationMemory({
    initialized: true,
    characters: [
      emptyMemoryItem({
        name: 'Homelander',
        age: '18',
        personality: 'Naïf, impulsif, se croit le héros.',
        notThis: 'Pas le Homelander adulte de la série',
        userEdited: true,
      }),
    ],
  });
  return s;
}

describe('buildRoleplayTurn — lot 1', () => {
  it('bloc stable : règles de narration + exemple, et la règle de temps interdit les sauts en scène tendue', () => {
    const { stable } = buildRoleplayTurn(sim(), {});
    expect(stable).toContain('RÈGLES DE NARRATION');
    expect(stable).toContain('Exemple de bonne réponse');
    expect(stable).toContain('JAMAIS pendant une scène tendue');
    expect(CLOCK_MARKER_RULE).toContain('JAMAIS pendant une scène tendue');
  });

  it('le bloc stable ne dépend pas des messages récents (cache du moteur préservé)', () => {
    const a = buildRoleplayTurn(sim(), { recentTexts: ['Homelander entre.'] }).stable;
    const b = buildRoleplayTurn(sim(), { recentTexts: ['Il fait beau.'] }).stable;
    expect(a).toBe(b);
  });

  it('bloc volatile : le garde-fou vient EN DERNIER, après les injections du tour', () => {
    const { volatile } = buildRoleplayTurn(sim(), { turnInjections: ['[MODE: COURT]'], recentTexts: ['Homelander entre.'] });
    const iMode = volatile.indexOf('[MODE: COURT]');
    const iGuard = volatile.indexOf('RAPPEL DE NARRATION');
    expect(iMode).toBeGreaterThan(-1);
    expect(iGuard).toBeGreaterThan(iMode);
    expect(volatile).toContain(NARRATION_REMINDER);
    expect(volatile).toContain('Ce personnage n’est PAS : Pas le Homelander adulte de la série');
  });

  it('scène tendue : le volatile interdit [TEMPS], placé tout à la fin', () => {
    const { volatile } = buildRoleplayTurn(sim(), {
      recentTexts: ['Je me cache derrière le meuble, j’ai peur.', 'Homelander cherche. Danger.'],
    });
    expect(volatile.trimEnd().endsWith(TENSE_SCENE_RULE)).toBe(true);
  });

  it('scène calme : pas de règle de scène tendue', () => {
    const { volatile } = buildRoleplayTurn(sim(), { recentTexts: ['Nous prenons le thé.'] });
    expect(volatile).not.toContain('SCÈNE TENDUE');
  });

  it('sans mémoire ni messages : fonctionne et rappelle quand même la narration', () => {
    const { volatile } = buildRoleplayTurn(emptySimulationData(), {});
    expect(volatile).toContain(NARRATION_REMINDER);
  });
});

describe('champs de fiche du garde-fou', () => {
  it('survivent à la sauvegarde / relecture de la mémoire', () => {
    const mem = normalizeSimulationMemory(JSON.parse(JSON.stringify(sim().memory)));
    const h = mem.characters[0];
    expect(h.notThis).toBe('Pas le Homelander adulte de la série');
  });

  it('ne sont pas écrasés par une mise à jour automatique de la mémoire', () => {
    const prev = [emptyMemoryItem({ name: 'Homelander', notThis: 'Pas sadique', coreTraits: 'naïf', sampleLines: 'Salut', userEdited: true })];
    const auto = [emptyMemoryItem({ name: 'Homelander', personality: 'nouveau trait détecté par l’IA' })];
    const merged = mergeMemoryItems(prev, auto)[0];
    expect(merged.notThis).toBe('Pas sadique');
    expect(merged.coreTraits).toBe('naïf');
    expect(merged.sampleLines).toBe('Salut');
    const prevAuto = [emptyMemoryItem({ name: 'Homelander', notThis: 'Pas sadique' })];
    expect(mergeMemoryItems(prevAuto, auto)[0].notThis).toBe('Pas sadique');
  });
});

describe('marqueur de temps', () => {
  it('le marqueur [TEMPS:+5min] est toujours reconnu (l’appli l’ignore en scène tendue, voir chat.tsx)', () => {
    expect(parseTimeMarker('[TEMPS:+5min]\nSuite')?.minutes).toBe(5);
  });
});
