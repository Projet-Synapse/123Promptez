import { describe, expect, it } from 'vitest';
import { parsePlayerRpMessage } from '@/services/playerRpFormat';
import { getRuleDef } from '@/services/roleplayRules';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData } from '@/types/simulation';

describe('messages de la joueuse en roleplay', () => {
  it('réplique entre « » = bulle du persona, le reste = narration', () => {
    expect(parsePlayerRpMessage('Je m’approche. « Bonjour. » Il recule.')).toEqual([
      { kind: 'narr', content: 'Je m’approche.' },
      { kind: 'persona', content: '« Bonjour. »' },
      { kind: 'narr', content: 'Il recule.' },
    ]);
  });
  it('guillemets droits et courbes', () => {
    expect(parsePlayerRpMessage('"Salut."')).toEqual([{ kind: 'persona', content: '"Salut."' }]);
    expect(parsePlayerRpMessage('“Salut.”')).toEqual([{ kind: 'persona', content: '“Salut.”' }]);
  });
  it('astérisques conservés pour le markdown (italique / gras)', () => {
    const s = parsePlayerRpMessage('*Je pense à lui.* Je souris. **Jamais.**');
    expect(s).toEqual([{ kind: 'narr', content: '*Je pense à lui.* Je souris. **Jamais.**' }]);
  });
  it('guillemet droit collé à un mot (pouces) ignoré', () => {
    expect(parsePlayerRpMessage('Un écran de 6" de large')).toEqual([{ kind: 'narr', content: 'Un écran de 6" de large' }]);
  });
  it('paragraphes séparés et texte vide', () => {
    expect(parsePlayerRpMessage('')).toEqual([]);
    const s = parsePlayerRpMessage('Premier.\n\nSecond.');
    expect(s).toHaveLength(1);
  });
  it('le texte n’est pas modifié : tout est reconstituable', () => {
    const t = 'Je m’approche. « Bonjour. » *Je souris.*';
    const joined = parsePlayerRpMessage(t).map((s) => s.content).join(' ');
    expect(joined).toBe(t);
  });
});

describe('conventions de la joueuse dans le prompt', () => {
  it('bloc modifiable, présent dans la partie stable, sans exemple de réplique', () => {
    const def = getRuleDef('playerConventions');
    expect(def.placement).toBe('stable');
    expect(def.defaultText).toContain('astérisques');
    const { stable } = buildRoleplayTurn(emptySimulationData(), {});
    expect(stable).toContain('### MESSAGES DE LA JOUEUSE');
    const custom = buildRoleplayTurn(emptySimulationData(), { ruleOverrides: { playerConventions: 'Ma règle.' } });
    expect(custom.stable).toContain('Ma règle.');
  });
});
