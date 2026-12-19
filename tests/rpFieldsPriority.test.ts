import { describe, expect, it } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData, buildSimulationPromptInjection } from '@/types/simulation';
import { ROLEPLAY_RULES, defaultRules, getRuleDef } from '@/services/roleplayRules';
import { fullSim } from './fixtures/promptBlocksScenarios';

// Audit « pas de contradiction avec les champs de la joueuse » (Murphy).
describe('page blanche : uniquement les champs de la joueuse', () => {
  it('les Règles du roleplay de la joueuse sont envoyées sous un en-tête neutre, sans consigne appli', () => {
    const sim = emptySimulationData();
    sim.world.rules = 'Règle perso.';
    const p = buildSimulationPromptInjection(sim);
    expect(p).toContain('### Règles du roleplay\nRègle perso.');
    expect(p).not.toContain('PRIORITÉ DES CHAMPS DE LA JOUEUSE');
    expect(p).not.toContain('NON NÉGOCIABLES');
    expect(buildSimulationPromptInjection(emptySimulationData())).not.toContain('PRIORITÉ DES CHAMPS DE LA JOUEUSE');
  });

  it('fieldsPriority est vide par défaut (page blanche)', () => {
    expect(getRuleDef('fieldsPriority').defaultText).toBe('');
  });

  it('le bloc volatile ne rajoute ni rappel de narration ni consigne de langue par défaut', () => {
    const { volatile } = buildRoleplayTurn(fullSim(), { narrationLanguage: 'fr', recentTexts: ['a'] });
    expect(volatile).not.toContain('RAPPEL DE NARRATION');
    expect(volatile).not.toContain('Langue : la narration');
  });
});

describe('aucune consigne n’impose contenu, ton ou comportement', () => {
  const all = ROLEPLAY_RULES.filter((r) => !['chat', 'memoire'].includes(r.group));
  it('aucun exemple de réplique ou de scène, aucune consigne impérative dans les blocs RP', () => {
    for (const r of all) {
      expect(r.defaultText, r.id).not.toMatch(/Léa|Tu ranges la clé|Ton téléphone vibre|clé rouillée|À RESPECTER|NON NÉGOCIABLES|Ne montre JAMAIS/i);
    }
  });
  it('les styles, besoins et narration sont vides par défaut', () => {
    expect(defaultRules('styleIntrigue')).toBe('');
    expect(defaultRules('styleEmotionnel')).toBe('');
    expect(defaultRules('needsRule')).toBe('');
    expect(defaultRules('narrationCore')).toBe('');
    expect(defaultRules('memoryHeader')).toBe('### Mémoire de partie');
  });
});
