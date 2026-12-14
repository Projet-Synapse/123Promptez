import { describe, expect, it } from 'vitest';
import {
  DILEMMA_CHOICES_IN_PROMPT,
  DILEMMA_PREFIX,
  DILEMMA_PROMPT_RULE,
  buildDilemmaChoicesBlock,
  deriveDilemmaChoices,
  effectiveDilemmaChoices,
  normalizeDilemmaChoices,
  parseDilemma,
  recordDilemmaChoice,
  withDilemmaCard,
} from '@/types/simulationDilemma';
import { NARRATION_RULES } from '@/services/roleplayNarration';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData, normalizeSimulationData } from '@/types/simulation';
import { snapshotSimulation } from '@/types/simulationSaves';

const card = { question: 'Que fais-tu ?', options: ['Option A', 'Option B', 'Option C'] };
const msgs = [
  { role: 'assistant', content: 'Intro' },
  { role: 'user', content: 'Je regarde.' },
  { role: 'assistant', content: 'Suite.', dilemma: card },
  { role: 'user', content: DILEMMA_PREFIX + 'Option B' },
  { role: 'assistant', content: 'Conséquence.' },
];

describe('dilemmes durables — enregistrement', () => {
  it('la carte est toujours reconnue', () => {
    expect(parseDilemma('Texte\n[CHOIX: Q | a | b]').dilemma).toEqual({ question: 'Q', options: ['a', 'b'] });
  });

  it('enregistre { question, choix, tour } et remplace la branche abandonnée', () => {
    let list = recordDilemmaChoice(undefined, { question: 'Q1', choice: 'a', turn: 3 });
    list = recordDilemmaChoice(list, { question: 'Q2', choice: 'b', turn: 9 });
    expect(list.map((c) => [c.question, c.choice, c.turn])).toEqual([['Q1', 'a', 3], ['Q2', 'b', 9]]);
    expect(list[0].at).toBeTruthy();
    // Partie reprise avant le tour 9 : le nouveau choix au tour 7 efface celui du tour 9.
    list = recordDilemmaChoice(list, { question: 'Q2bis', choice: 'c', turn: 7 });
    expect(list.map((c) => c.turn)).toEqual([3, 7]);
  });

  it('migration : absent ou invalide → liste vide ; survit à la sauvegarde et à la relecture', () => {
    expect(normalizeSimulationData({}).dilemmaChoices).toEqual([]);
    expect(normalizeDilemmaChoices([{ choice: '' }, { choice: 'x', turn: -1 }, null, 'x'])).toEqual([]);
    const sim = emptySimulationData();
    sim.dilemmaChoices = recordDilemmaChoice([], { question: 'Q', choice: 'a', turn: 2 });
    const restored = normalizeSimulationData(snapshotSimulation(sim));
    expect(restored.dilemmaChoices?.[0]).toMatchObject({ question: 'Q', choice: 'a', turn: 2 });
  });

  it('retrouve les choix dans les messages (anciennes parties)', () => {
    expect(deriveDilemmaChoices(msgs)).toEqual([{ question: 'Que fais-tu ?', choice: 'Option B', turn: 3, options: card.options }]);
  });

  it('écarte un choix enregistré dont le message n’existe plus (reprise, réécriture)', () => {
    const stored = [{ question: 'Vieux', choice: 'x', turn: 1 }, { question: 'Que fais-tu ?', choice: 'Option B', turn: 3 }];
    expect(effectiveDilemmaChoices(stored, msgs).map((c) => c.turn)).toEqual([3]);
  });
});

describe('dilemmes durables — prompt', () => {
  it('la carte reste dans l’historique envoyé', () => {
    expect(withDilemmaCard('Suite.', card)).toBe('Suite.\n\n⟦Dilemme posé : Que fais-tu ? — Options : Option A / Option B / Option C⟧');
    expect(withDilemmaCard('Suite.', undefined)).toBe('Suite.');
  });

  it('rappelle les 5 derniers choix, une ligne chacun, et le choix de ce tour', () => {
    const list = Array.from({ length: 7 }, (_, i) => ({ question: 'Q' + i, choice: 'c' + i, turn: i * 2 + 1 }));
    const block = buildDilemmaChoicesBlock(list, { question: 'Q7', choice: 'c7' });
    expect(block).toContain('CHOIX DÉJÀ FAITS ET LEURS CONSÉQUENCES');
    expect(block.match(/^- /gm)?.length).toBe(DILEMMA_CHOICES_IN_PROMPT);
    expect(block).not.toContain('« Q0 »');
    expect(block).toContain('- « Q6 » → c6');
    expect(block).toContain('Choix de CE tour (dilemme « Q7 ») : c7.');
    expect(buildDilemmaChoicesBlock([], null)).toBe('');
  });

  it('le bloc est dans le volatile, après le rappel de scène et avant la fiche', () => {
    const sim = emptySimulationData();
    sim.world.currentScene = 'Scène.';
    const { volatile, stable } = buildRoleplayTurn(sim, {
      recentTexts: ['a'],
      dilemmaChoices: [{ question: 'Q', choice: 'Option B', turn: 3 }],
    });
    const iScene = volatile.indexOf('RAPPEL DE SCÈNE');
    const iChoices = volatile.indexOf('CHOIX DÉJÀ FAITS');
    const iGuard = volatile.indexOf('RAPPEL DE NARRATION');
    expect(iChoices).toBeGreaterThan(iScene);
    expect(iGuard).toBeGreaterThan(iChoices);
    expect(stable).not.toContain('CHOIX DÉJÀ FAITS');
  });

  it('plus de conflit entre la règle 2 et « joue-en les conséquences »', () => {
    expect(NARRATION_RULES).toContain('Exception : une option de dilemme qu’elle a choisie');
    expect(DILEMMA_PROMPT_RULE).toContain('c’est SON action');
    expect(DILEMMA_PROMPT_RULE).toContain('Un choix fait est définitif');
  });
});
