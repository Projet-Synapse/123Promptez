import { describe, expect, it } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { ROLEPLAY_RULES, getRuleDef } from '@/services/roleplayRules';
import { emptySimulationData } from '@/types/simulation';

describe('rappel du format en fin de prompt', () => {
  it('le bloc existe, est modifiable et placé juste avant la ligne de langue', () => {
    const def = getRuleDef('formatReminder');
    expect(def.placement).toBe('volatile');
    const { volatile } = buildRoleplayTurn(emptySimulationData(), { narrationLanguage: 'fr' });
    const f = volatile.indexOf('FORMAT (rappel)');
    expect(f).toBeGreaterThan(volatile.indexOf('RAPPEL DE NARRATION'));
    expect(volatile.indexOf('Langue : la narration')).toBeGreaterThan(f);
  });
  it('sans exemple de réplique', () => {
    expect(getRuleDef('formatReminder').defaultText).not.toMatch(/«[^»]*»/);
  });
  it('la joueuse peut le modifier', () => {
    const { volatile } = buildRoleplayTurn(emptySimulationData(), { ruleOverrides: { formatReminder: 'FORMAT : ma consigne.' } });
    expect(volatile).toContain('FORMAT : ma consigne.');
    expect(volatile).not.toContain('FORMAT (rappel)');
  });
  it('la phrase de repli « écris uniquement de la narration » a disparu de outputFormat', () => {
    expect(getRuleDef('outputFormat').defaultText).not.toContain('écris uniquement de la narration');
    expect(getRuleDef('outputFormat').defaultText).toContain('[/personnage NomExactDuPersonnage]');
    expect(buildRoleplayTurn(emptySimulationData(), {}).stable).not.toContain('sans marqueurs');
  });
  it('le registre compte un bloc de plus', () => {
    expect(ROLEPLAY_RULES.filter((r) => r.id === 'formatReminder')).toHaveLength(1);
  });
});
