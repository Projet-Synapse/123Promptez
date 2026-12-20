import { describe, expect, it } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { ROLEPLAY_RULES, getRuleDef } from '@/services/roleplayRules';
import { emptySimulationData } from '@/types/simulation';

describe('rappel du format en fin de prompt', () => {
  it('le bloc existe, est vide par défaut (page blanche) et placé juste avant la ligne de langue si surchargé', () => {
    const def = getRuleDef('formatReminder');
    expect(def.placement).toBe('volatile');
    expect(def.defaultText).toBe('');
    const { volatile } = buildRoleplayTurn(emptySimulationData(), {
      narrationLanguage: 'fr',
      ruleOverrides: {
        narrationReminder: 'RAPPEL PERSO',
        formatReminder: 'FORMAT PERSO',
        narrationLanguageLine: 'Langue : {langue}',
      },
    });
    const f = volatile.indexOf('FORMAT PERSO');
    expect(f).toBeGreaterThan(volatile.indexOf('RAPPEL PERSO'));
    expect(volatile.indexOf('Langue : français')).toBeGreaterThan(f);
  });
  it('sans exemple de réplique', () => {
    expect(getRuleDef('formatReminder').defaultText).not.toMatch(/«[^»]*»/);
  });
  it('la joueuse peut le modifier', () => {
    const { volatile } = buildRoleplayTurn(emptySimulationData(), { ruleOverrides: { formatReminder: 'FORMAT : ma consigne.' } });
    expect(volatile).toContain('FORMAT : ma consigne.');
    expect(volatile).not.toContain('FORMAT (rappel)');
  });
  it('outputFormat ne contient que la syntaxe technique lue par l’interface', () => {
    expect(getRuleDef('outputFormat').defaultText).toContain('[/narration]');
    expect(buildRoleplayTurn(emptySimulationData(), {}).stable).not.toContain('sans marqueurs');
  });
  it('le registre compte un bloc de plus', () => {
    expect(ROLEPLAY_RULES.filter((r) => r.id === 'formatReminder')).toHaveLength(1);
  });
});
