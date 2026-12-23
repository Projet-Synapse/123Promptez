import { describe, expect, it } from 'vitest';
import {
  emptySimulationData,
  normalizeSimulationData,
  normalizeSimulationDifficulty,
  SIMULATION_DIFFICULTIES,
} from '@/types/simulation';
import { makeSave, snapshotSimulation } from '@/types/simulationSaves';
import { buildReplaySimulation, buildBranchSimulation } from '@/services/simulationEndingActions';
import { resetSimulationForNewGame } from '@/services/simulationReset';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';

describe('difficulté du roleplay', () => {
  it('propose exactement Facile, Normal, Difficile, Ultra', () => {
    expect(SIMULATION_DIFFICULTIES.map((d) => d.label)).toEqual(['Facile', 'Normal', 'Difficile', 'Ultra']);
  });

  it('normalise : absente, vide ou inconnue → normal ; valeurs connues conservées', () => {
    expect(normalizeSimulationDifficulty(undefined)).toBe('normal');
    expect(normalizeSimulationDifficulty(null)).toBe('normal');
    expect(normalizeSimulationDifficulty('')).toBe('normal');
    expect(normalizeSimulationDifficulty('impossible')).toBe('normal');
    expect(normalizeSimulationDifficulty(42)).toBe('normal');
    expect(normalizeSimulationDifficulty('facile')).toBe('facile');
    expect(normalizeSimulationDifficulty(' Difficile ')).toBe('difficile');
    expect(normalizeSimulationDifficulty('ULTRA')).toBe('ultra');
    expect(normalizeSimulationDifficulty('easy')).toBe('facile');
    expect(normalizeSimulationDifficulty('hard')).toBe('difficile');
  });

  it('parties existantes sans difficulté : lues comme Normal, sans perte', () => {
    const s = normalizeSimulationData({ world: { title: 'T', introduction: 'Intro', rules: 'R', objectives: 'Gagner' } });
    expect(s.world.difficulty).toBe('normal');
    expect(s.world.introduction).toBe('Intro');
    expect(s.world.objectives).toBe('Gagner');
    expect(normalizeSimulationData(emptySimulationData()).world.difficulty).toBe('normal');
  });

  it('choix conservé après enregistrement et rechargement (JSON, sync)', () => {
    for (const d of ['facile', 'difficile', 'ultra'] as const) {
      const s = normalizeSimulationData({ world: { title: 'T', difficulty: d } });
      expect(s.world.difficulty).toBe(d);
      expect(normalizeSimulationData(JSON.parse(JSON.stringify(s))).world.difficulty).toBe(d);
    }
  });

  it('conservée dans les sauvegardes et leur restauration', () => {
    const s = normalizeSimulationData({ world: { title: 'T', difficulty: 'ultra' } });
    const save = makeSave(s, [{ id: 'm1' }]);
    expect(save.snapshot.world.difficulty).toBe('ultra');
    expect(normalizeSimulationData(save.snapshot).world.difficulty).toBe('ultra');
    const old = makeSave(normalizeSimulationData({ world: { title: 'Ancien' } }), []);
    expect(normalizeSimulationData(old.snapshot).world.difficulty).toBe('normal');
  });

  it('conservée dans les branches, « Recommencer » en nouvelle partie et la réinitialisation', () => {
    const s = normalizeSimulationData({ world: { title: 'T', difficulty: 'difficile' } });
    expect(buildBranchSimulation(s).world.difficulty).toBe('difficile');
    expect(buildBranchSimulation(s, { baseSnapshot: snapshotSimulation(s) }).world.difficulty).toBe('difficile');
    expect(buildReplaySimulation(s, { conversationId: 'c1' }).world.difficulty).toBe('difficile');
    expect(resetSimulationForNewGame(s).world.difficulty).toBe('difficile');
  });

  it('n’est pas transmise à l’IA', () => {
    const a = normalizeSimulationData({ world: { title: 'T', introduction: 'Intro', difficulty: 'normal' } });
    const b = normalizeSimulationData({ world: { title: 'T', introduction: 'Intro', difficulty: 'ultra' } });
    const ta = JSON.stringify(buildRoleplayTurn(a, {}));
    const tb = JSON.stringify(buildRoleplayTurn(b, {}));
    expect(tb).toBe(ta);
    expect(tb.toLowerCase()).not.toContain('difficult');
  });
});

