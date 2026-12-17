import { describe, expect, it } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData, buildSimulationPromptInjection } from '@/types/simulation';
import { ROLEPLAY_RULES, defaultRules, getRuleDef } from '@/services/roleplayRules';
import { fullSim } from './fixtures/promptBlocksScenarios';

// Audit « pas de contradiction avec les champs de la joueuse » (Murphy).
describe('priorité des champs de la joueuse', () => {
  it('la règle de priorité est toujours envoyée, juste après les Règles du roleplay', () => {
    const sim = emptySimulationData();
    sim.world.rules = 'Règle perso.';
    const p = buildSimulationPromptInjection(sim);
    const a = p.indexOf('RÈGLES DU ROLEPLAY');
    const b = p.indexOf('PRIORITÉ DES CHAMPS DE LA JOUEUSE');
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(buildSimulationPromptInjection(emptySimulationData())).toContain('PRIORITÉ DES CHAMPS DE LA JOUEUSE');
  });

  it('couvre capacités, état du persona et transitions, sans exemple de scène', () => {
    const t = getRuleDef('fieldsPriority').defaultText;
    for (const k of ['Capacités', 'Persona', 'Transitions', 'pense, ressent, perçoit ou fait', 'déclencheur']) expect(t).toContain(k);
    expect(t).not.toMatch(/«|»|"/);
  });

  it('le rappel de fin redit la priorité, et la langue arrive tout près de la fin', () => {
    const { volatile } = buildRoleplayTurn(fullSim(), { narrationLanguage: 'fr', recentTexts: ['a'] });
    expect(volatile).toContain('aucun pouvoir hors fiche');
    const lang = volatile.lastIndexOf('Langue : la narration');
    expect(lang).toBeGreaterThan(volatile.indexOf('RAPPEL DE NARRATION'));
    expect(volatile.slice(lang)).toContain('chaque personnage parle dans sa « Langue parlée »');
  });
});

describe('aucune consigne n’impose contenu, ton ou comportement', () => {
  const all = ROLEPLAY_RULES.filter((r) => !['chat', 'memoire'].includes(r.group));
  it('plus d’exemple de réplique ou de scène dans les blocs', () => {
    for (const r of all) {
      expect(r.defaultText, r.id).not.toMatch(/Léa|Tu ranges la clé|Ton téléphone vibre|clé rouillée/);
    }
  });
  it('plus de tension imposée par les styles, ni d’état du persona décidé par les besoins', () => {
    expect(defaultRules('styleIntrigue')).not.toMatch(/Termine souvent sur une tension/);
    expect(defaultRules('styleIntrigue')).toContain('sans inventer de menace');
    expect(defaultRules('styleEmotionnel')).toContain('que la scène et les fiches portent déjà');
    expect(defaultRules('needsRule')).toContain('Ne décide pas à la place de la joueuse');
    expect(defaultRules('narrationCore')).not.toMatch(/À chaque réponse, au moins un PNJ agit/);
  });
  it('la mémoire automatique passe sous les fiches et la scène écrites par la joueuse', () => {
    expect(defaultRules('memoryHeader')).toContain('les fiches des personnages et la scène en cours');
  });
});
