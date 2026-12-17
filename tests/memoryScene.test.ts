import { describe, expect, it } from 'vitest';
import { formatMemoryForPrompt, normalizeSimulationMemory, orderMemoryForPrompt } from '@/types/simulationMemory';
import { selectPresentCharacters } from '@/services/roleplayNarration';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { normalizeSimulationData } from '@/types/simulation';

const ch = (name: string, extra: any = {}) => ({ id: name, key: name.toLowerCase(), name, ...extra });

describe('mémoire selon la scène', () => {
  it('ordre stable : épinglées, puis catégories, puis ordre d’origine', () => {
    const r = orderMemoryForPrompt([ch('A', { characterCategory: 'anecdotiques' }), ch('B'), ch('C', { characterCategory: 'principal' }), ch('D', { pinned: true, characterCategory: 'anecdotiques' }), ch('E', { characterCategory: 'anecdotiques' })]);
    expect(r.map((x) => x.name)).toEqual(['D', 'C', 'A', 'E', 'B']);
  });
  it('débordement : les entrées en trop sont nommées, pas coupées en silence', () => {
    const memory = normalizeSimulationMemory({ initialized: true, characters: Array.from({ length: 5 }, (_, i) => ({ name: 'Perso' + i, summary: 's' })) });
    const out = formatMemoryForPrompt(memory, 3);
    expect(out).toContain('- Perso2:');
    expect(out).not.toContain('- Perso3:');
    expect(out).toContain('Aussi dans « Personnages », sans détail ici : Perso3, Perso4.');
  });
  it('présents suivis : en tête de la fiche condensée, même non cités', () => {
    const chars = [ch('Murphy'), ch('Ashley'), ch('Homelander')];
    const r = selectPresentCharacters(chars as any, ['Ashley sourit.'], 6, ['Homelander']);
    expect(r.map((c) => c.name)).toEqual(['Homelander', 'Ashley']);
    expect(selectPresentCharacters(chars as any, ['Ashley sourit.'], 6).map((c) => c.name)).toEqual(['Ashley']);
  });
  it('fiche du lieu actuel dans l’état du monde (partie volatile)', () => {
    const sim = normalizeSimulationData({
      world: { title: 'T' },
      liveScene: { place: 'Le hall', present: [] },
      memory: { initialized: true, places: [{ name: 'Le hall', summary: 'Grand, froid, une seule sortie.' }] },
    });
    const t = buildRoleplayTurn(sim, {});
    expect(t.volatile).toContain('Ce que l’on sait de ce lieu : Grand, froid, une seule sortie.');
    expect(t.stable).not.toContain('Ce que l’on sait de ce lieu');
  });
  it('lieu sans fiche : seulement son nom', () => {
    const sim = normalizeSimulationData({ world: { title: 'T' }, liveScene: { place: 'Ailleurs', present: [] }, memory: { initialized: true } });
    expect(buildRoleplayTurn(sim, {}).volatile).not.toContain('Ce que l’on sait');
  });
});
