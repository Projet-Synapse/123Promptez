import { describe, expect, it } from 'vitest';
import { emptySimulationData, normalizeSimulationData, type SimulationData } from '@/types/simulation';
import { normalizeOriginLink } from '@/types/simulationEnding';
import { DILEMMA_PREFIX } from '@/types/simulationDilemma';
import {
  clearSimulationEnding,
  computeRewindBeforeEnding,
  shouldClearEndingOnDelete,
  buildReplaySimulation,
  buildBranchSimulation,
  findConversationLocation,
  extractObjectiveTracks,
  buildAlternativeEndingRecommendations,
  type EndingMsgLike,
} from '@/services/simulationEndingActions';
import { SYSTEM_INDICATOR_PREFIX } from '@/services/systemIndicators';
import { TIME_MARKER_PREFIX } from '@/types/simulationClock';

function wonSim(overrides?: Partial<SimulationData>): SimulationData {
  const base = emptySimulationData();
  return {
    ...base,
    setupComplete: true,
    world: {
      ...base.world,
      title: 'La Tour d’Obsidienne',
      introduction: 'Une tour mystérieuse domine la vallée.',
      welcomeMessage: 'Tu arrives devant la grande porte.',
    },
    ending: { result: 'won', at: '2026-12-23T15:00:00Z' },
    ...overrides,
  };
}

describe('normalizeOriginLink & SimulationData.originConversation', () => {
  it('normalise un lien valide et rejette les valeurs incomplètes', () => {
    expect(normalizeOriginLink(null)).toBeUndefined();
    expect(normalizeOriginLink({ conversationId: '   ' })).toBeUndefined();
    expect(
      normalizeOriginLink({
        conversationId: 'conv-1',
        title: '  Partie gagnée ',
        endingResult: 'won',
        kind: 'replay',
      }),
    ).toEqual({
      conversationId: 'conv-1',
      title: 'Partie gagnée',
      endingResult: 'won',
      kind: 'replay',
    });
  });

  it('préserve originConversation dans normalizeSimulationData', () => {
    const sim = wonSim({
      originConversation: {
        conversationId: 'conv-prev',
        title: 'La Tour',
        endingResult: 'won',
        kind: 'continuation',
      },
    });
    const out = normalizeSimulationData(JSON.parse(JSON.stringify(sim)));
    expect(out.originConversation).toEqual({
      conversationId: 'conv-prev',
      title: 'La Tour',
      endingResult: 'won',
      kind: 'continuation',
    });
  });
});

describe('clearSimulationEnding, computeRewindBeforeEnding & shouldClearEndingOnDelete', () => {
  it('retire ending sans muter l’objet initial', () => {
    const sim = wonSim();
    const unlocked = clearSimulationEnding(sim);
    expect(unlocked.ending).toBeUndefined();
    expect(sim.ending?.result).toBe('won');
  });

  it('rembobine juste avant le dernier message assistant réel en ignorant indicateurs et marqueurs de temps', () => {
    const msgs: EndingMsgLike[] = [
      { id: 'm0', role: 'assistant', content: 'Bienvenue.' },
      { id: 'm1', role: 'user', content: 'J’ouvre le coffre.' },
      { id: 'm2', role: 'assistant', content: 'Tu trouves la clé et gagnes !' },
      { id: 'm3', role: 'assistant', content: `${SYSTEM_INDICATOR_PREFIX}Mémoire mise à jour` },
      { id: 'm4', role: 'assistant', content: `${TIME_MARKER_PREFIX}2026-12-23 16:00` },
    ];
    const plan = computeRewindBeforeEnding(msgs);
    expect(plan).toEqual({
      keepMessageId: 'm1',
      keptCount: 2,
      removedIds: ['m2', 'm3', 'm4'],
    });
  });

  it('retourne keepMessageId: null si seul le message d’accueil existe', () => {
    const msgs: EndingMsgLike[] = [{ id: 'm0', role: 'assistant', content: 'Fin immédiate.' }];
    expect(computeRewindBeforeEnding(msgs)).toEqual({
      keepMessageId: null,
      keptCount: 1,
      removedIds: [],
    });
  });

  it('détecte si la suppression d’un message retire le dernier message assistant réel', () => {
    const msgs: EndingMsgLike[] = [
      { id: 'm0', role: 'assistant', content: 'Début' },
      { id: 'm1', role: 'user', content: 'Action' },
      { id: 'm2', role: 'assistant', content: 'Victoire' },
      { id: 'm3', role: 'assistant', content: `${SYSTEM_INDICATOR_PREFIX}Note` },
    ];
    expect(shouldClearEndingOnDelete(msgs, 'm2')).toBe(true);
    expect(shouldClearEndingOnDelete(msgs, 'm1')).toBe(false);
    expect(shouldClearEndingOnDelete(msgs, 'm3')).toBe(false);
  });
});

describe('buildReplaySimulation, buildBranchSimulation & findConversationLocation', () => {
  it('buildReplaySimulation repart d’une partie vierge tout en liant l’ancienne conversation terminée', () => {
    const sim = wonSim({
      dilemmaChoices: [{ question: 'Porte ?', choice: 'Gauche', options: ['Gauche', 'Droite'], turn: 2 }],
      saves: [{ id: 's1', label: 'Avant boss', createdAt: '2026-12-23T14:00:00Z', messageId: 'm1', messageCount: 2, snapshot: {} }],
    });
    const replay = buildReplaySimulation(sim, {
      conversationId: 'conv-ended',
      title: 'La Tour d’Obsidienne',
      endingResult: 'won',
    });
    expect(replay.ending).toBeUndefined();
    expect(replay.setupComplete).toBe(false);
    expect(replay.dilemmaChoices).toEqual([]);
    expect(replay.saves).toEqual([]);
    expect(replay.world.title).toBe('La Tour d’Obsidienne');
    expect(replay.originConversation).toEqual({
      conversationId: 'conv-ended',
      title: 'La Tour d’Obsidienne',
      endingResult: 'won',
      kind: 'replay',
    });
  });

  it('buildBranchSimulation retire toujours ending même depuis une partie terminée', () => {
    const sim = wonSim();
    const branch = buildBranchSimulation(sim, {
      origin: { conversationId: 'conv-ended', title: 'La Tour', endingResult: 'won' },
    });
    expect(branch.ending).toBeUndefined();
    expect(branch.saves).toEqual([]);
    expect(branch.originConversation).toEqual({
      conversationId: 'conv-ended',
      title: 'La Tour',
      endingResult: 'won',
      kind: 'branch',
    });
  });

  it('findConversationLocation retrouve une conversation dans n’importe quel workspace', () => {
    const workspaces = [
      { id: 'ws-1', conversations: [{ id: 'c-1', title: 'A' }] },
      { id: 'ws-2', conversations: [{ id: 'c-2', title: 'B', simulation: wonSim() }] },
    ];
    expect(findConversationLocation(workspaces, 'c-2')).toEqual({
      workspaceId: 'ws-2',
      conversation: workspaces[1].conversations[0],
    });
    expect(findConversationLocation(workspaces, 'c-missing')).toBeNull();
  });
});

describe('extractObjectiveTracks & buildAlternativeEndingRecommendations', () => {
  it('extrait proprement les pistes d’objectifs distinctes', () => {
    const tracks = extractObjectiveTracks(
      '- Fin principale : vaincre le gardien\n- Fin secrète : conclure un pacte avec la tour\n3. Fin alternative : fuir avant l’aube',
    );
    expect(tracks).toEqual([
      'Fin principale : vaincre le gardien',
      'Fin secrète : conclure un pacte avec la tour',
      'Fin alternative : fuir avant l’aube',
    ]);
  });

  it('ne renvoie aucune recommandation si la partie n’est pas gagnée', () => {
    const lost = wonSim({ ending: { result: 'lost', at: '2026-12-23T15:00:00Z' } });
    const ongoing = wonSim({ ending: undefined });
    expect(buildAlternativeEndingRecommendations(lost, [])).toEqual([]);
    expect(buildAlternativeEndingRecommendations(ongoing, [])).toEqual([]);
  });

  it('propose en priorité les dilemmes non choisis avec action branch-dilemma', () => {
    const msgs: EndingMsgLike[] = [
      {
        id: 'm0',
        role: 'assistant',
        content: 'Deux chemins s’offrent à toi.',
        dilemma: { question: 'Quel pacte ?', options: ['Allier les mages', 'Trahir le conseil'] },
      },
      { id: 'm1', role: 'user', content: `${DILEMMA_PREFIX}Allier les mages` },
      { id: 'm2', role: 'assistant', content: 'Tu gagnes grâce à l’alliance.' },
    ];
    const sim = wonSim({
      dilemmaChoices: [
        { question: 'Quel pacte ?', choice: 'Allier les mages', options: ['Allier les mages', 'Trahir le conseil'], turn: 1 },
      ],
      world: {
        ...wonSim().world,
        objectives: '- Fin héroïque : unir le conseil\n- Fin secrète : prendre le trône seul',
      },
    });
    const recs = buildAlternativeEndingRecommendations(sim, msgs);
    expect(recs.length).toBeGreaterThanOrEqual(2);
    expect(recs[0].badge).toBe('Dilemme');
    expect(recs[0].title).toContain('Trahir le conseil');
    expect(recs[0].action).toEqual({
      type: 'branch-dilemma',
      turn: 1,
      question: 'Quel pacte ?',
      chosenOption: 'Allier les mages',
      suggestedOption: 'Trahir le conseil',
    });
    expect(recs.some((r) => r.badge === 'Objectif du scénario')).toBe(true);
  });

  it('propose un repli propre et concis lorsqu’il n’y a ni dilemme ni objectif alternatif', () => {
    const msgs: EndingMsgLike[] = [
      { id: 'm0', role: 'assistant', content: 'Intro.' },
      { id: 'm1', role: 'user', content: 'Je réussis.' },
      { id: 'm2', role: 'assistant', content: 'Victoire !' },
    ];
    const sim = wonSim();
    const recs = buildAlternativeEndingRecommendations(sim, msgs);
    expect(recs.length).toBe(2);
    expect(recs.map((r) => r.action.type)).toEqual(['rewind-before-ending', 'replay-new-game']);
  });
});
