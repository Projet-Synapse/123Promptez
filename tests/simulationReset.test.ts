import { describe, it, expect } from 'vitest';
import { emptySimulationData, emptyPersona, normalizeSimulationData } from '@/types/simulation';
import { emptySimulationMemory } from '@/types/simulationMemory';
import { emptyFeatureContent } from '@/types/simulationFeatureContent';
import { resetSimulationForNewGame } from '@/services/simulationReset';

function playedSim() {
  const base = emptySimulationData();
  const persona = emptyPersona({ id: 'p1', name: 'Kyani', background: 'Espionne' });
  return {
    ...base,
    world: {
      ...base.world,
      title: 'The Boys: Diabolical',
      introduction: 'Intro canonique',
      welcomeMessage: 'Bienvenue',
      backgroundContext: 'Contexte du monde',
      rules: 'Règles',
      currentScene: 'Salle des otages',
    },
    personas: [persona],
    activePersonaId: 'p1',
    characters: [{ id: 'c1', name: 'Homelander' } as any],
    notes: 'mes notes',
    setupComplete: true,
    narrationStyleId: 'intrigue',
    theme: 'default' as const,
    features: { ...base.features, inventory: true, messages: true },
    memory: emptySimulationMemory({
      initialized: true,
      lastUpdatedAt: '2026-12-15T10:00:00Z',
      messageCountAtLastUpdate: 42,
      updateEveryN: 7,
      entries: [{ id: 'e1' } as any],
      persona: [{ id: 'm0', name: 'fait' } as any],
      characters: [{ id: 'm1', name: 'Homelander' } as any],
      links: [{ id: 'm2', name: 'Relation Homelander - Kyani', summary: 'dépendance émotionnelle' } as any],
      places: [{ id: 'm3', name: 'Salle' } as any],
      factions: [{ id: 'm4', name: 'Vought' } as any],
    }),
    ending: { result: 'lost', at: '2026-12-15T10:00:00Z' } as any,
    dilemmaChoices: [{ id: 'd1' } as any],
    sceneLog: [{ id: 's1' } as any],
    liveScene: { place: 'Salle', present: ['Homelander'] },
    featureContent: emptyFeatureContent({
      inventory: [{ id: 'i1' } as any],
      skills: [{ id: 'k1' } as any],
      lifeStages: [{ id: 'l1' } as any],
      messages: [{ id: 'msg1' } as any],
      knownNumbers: [{ id: 'n1' } as any],
      pendingNumberGivenTo: ['Homelander'],
      album: [{ id: 'a1' } as any],
      contacts: [{ id: 'ct1' } as any],
      personaNumber: '555-0101',
    }),
    saves: [{ id: 'save1' } as any],
  };
}

describe('resetSimulationForNewGame', () => {
  it('vide toute la mémoire de la partie', () => {
    const out = resetSimulationForNewGame(playedSim() as any);
    expect(out.memory.initialized).toBe(false);
    expect(out.memory.lastUpdatedAt).toBeUndefined();
    expect(out.memory.messageCountAtLastUpdate).toBe(0);
    for (const k of ['entries', 'persona', 'characters', 'links', 'places', 'factions'] as const) {
      expect(out.memory[k]).toEqual([]);
    }
    expect(out.setupComplete).toBe(false);
    expect(out.ending).toBeUndefined();
    expect(out.dilemmaChoices).toEqual([]);
    expect(out.sceneLog).toEqual([]);
    expect(out.liveScene).toBeUndefined();
  });

  it('vide le contenu des modules rempli par la partie', () => {
    const fc = resetSimulationForNewGame(playedSim() as any).featureContent;
    expect(fc.inventory).toEqual([]);
    expect(fc.skills).toEqual([]);
    expect(fc.lifeStages).toEqual([]);
    expect(fc.messages).toEqual([]);
    expect(fc.knownNumbers).toEqual([]);
    expect(fc.pendingNumberGivenTo).toEqual([]);
    expect(fc.needs).toBeUndefined();
  });

  it('conserve les fiches du monde, des personas, des personnages et les réglages', () => {
    const sim = playedSim();
    const out = resetSimulationForNewGame(sim as any);
    expect(out.world).toEqual(sim.world);
    expect(out.personas).toEqual(sim.personas);
    expect(out.activePersonaId).toBe('p1');
    expect(out.characters).toEqual(sim.characters);
    expect(out.notes).toBe('mes notes');
    expect(out.features).toEqual(sim.features);
    expect(out.narrationStyleId).toBe('intrigue');
    expect(out.saves).toEqual(sim.saves);
    expect(out.memory.updateEveryN).toBe(7);
    expect(out.featureContent.album).toEqual(sim.featureContent.album);
    expect(out.featureContent.contacts).toEqual(sim.featureContent.contacts);
    expect(out.featureContent.personaNumber).toBe('555-0101');
  });

  it('ne modifie pas l’objet d’origine', () => {
    const sim = playedSim();
    const before = JSON.stringify(sim);
    resetSimulationForNewGame(sim as any);
    expect(JSON.stringify(sim)).toBe(before);
  });

  it('reste vide après normalisation (ce qui est enregistré et synchronisé)', () => {
    const out = normalizeSimulationData(JSON.parse(JSON.stringify(resetSimulationForNewGame(playedSim() as any))));
    expect(out.setupComplete).toBe(false);
    expect(out.memory.links).toEqual([]);
    expect(out.memory.characters).toEqual([]);
    expect(out.memory.initialized).toBe(false);
    expect(out.ending).toBeUndefined();
    expect(out.liveScene).toBeUndefined();
    expect(out.world.introduction).toBe('Intro canonique');
    expect(out.personas[0].name).toBe('Kyani');
  });
});
