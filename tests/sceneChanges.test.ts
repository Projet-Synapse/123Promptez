import { describe, expect, it } from 'vitest';
import {
  diffSim, makeChange, recordChange, undoChange, confirmChange, undoChangesForMessages, reconcileChanges,
  normalizeSceneLog, applyOps, revertOps, stateOfChange,
} from '@/services/sceneChanges';
import { normalizeSimulationData } from '@/types/simulation';

const sim = (chars: any[], inv: any[] = [], extra: any = {}) => ({
  memory: { characters: chars }, featureContent: { inventory: inv }, world: { clock: '2026-03-14 21:30' }, ...extra,
});

describe('journal des changements', () => {
  it('diff : seuls les éléments touchés sont gardés', () => {
    const a = sim([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    const b = sim([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', status: 'mort' }]);
    const ops = diffSim(a, b, ['memory.characters', 'featureContent.inventory']);
    expect(ops).toHaveLength(1);
    expect((ops[0] as any).before).toEqual([{ id: 'b', name: 'B' }]);
    expect((ops[0] as any).after).toEqual([{ id: 'b', name: 'B', status: 'mort' }]);
  });

  it('appliquer puis annuler remet l’état d’avant', () => {
    const a = sim([{ id: 'b', name: 'B' }]);
    const b = sim([{ id: 'b', name: 'B', status: 'mort' }]);
    const c = makeChange({ ops: diffSim(a, b, ['memory.characters']), label: 'B mort', kind: 'mort', source: 'auto' });
    const applied = recordChange(a as any, c);
    expect(applied.memory.characters[0].status).toBe('mort');
    expect(stateOfChange(applied.sceneLog, c.id)).toBe('applied');
    const undone = undoChange(applied, c.id);
    expect(undone.memory.characters[0].status).toBeUndefined();
    expect(stateOfChange(undone.sceneLog, c.id)).toBe('undone');
    const again = confirmChange(undone, c.id);
    expect(again.memory.characters[0].status).toBe('mort');
  });

  it('annuler ne touche pas un élément modifié depuis', () => {
    const a = sim([], []);
    const b = sim([], [{ id: 'i1', name: 'Clé', quantity: 1 }]);
    const c = makeChange({ ops: diffSim(a, b, ['featureContent.inventory']), label: '+Clé', kind: 'objet', source: 'command' });
    let s: any = recordChange(a as any, c);
    s = { ...s, featureContent: { inventory: [{ id: 'i1', name: 'Clé', quantity: 3 }] } };
    s = undoChange(s, c.id);
    expect(s.featureContent.inventory).toEqual([{ id: 'i1', name: 'Clé', quantity: 3 }]);
  });

  it('valeur (horloge) et objet (besoins, clé par clé)', () => {
    const a = { world: { clock: '2026-03-14 21:30' }, featureContent: { needs: { hunger: 50, energy: 50 } } };
    const b = { world: { clock: '2026-03-14 23:30' }, featureContent: { needs: { hunger: 30, energy: 50 } } };
    const ops = diffSim(a, b, ['world.clock', 'featureContent.needs']);
    const applied: any = applyOps(a, ops);
    expect(applied.world.clock).toBe('2026-03-14 23:30');
    const later = { ...applied, featureContent: { needs: { hunger: 30, energy: 10 } } };
    const back: any = revertOps(later, ops);
    expect(back.world.clock).toBe('2026-03-14 21:30');
    expect(back.featureContent.needs).toEqual({ hunger: 50, energy: 10 });
  });

  it('changement proposé : rien n’est écrit tant qu’il n’est pas confirmé', () => {
    const a = sim([{ id: 'b', name: 'B', userEdited: true }]);
    const b = sim([{ id: 'b', name: 'B', userEdited: true, status: 'mort' }]);
    const c = makeChange({ ops: diffSim(a, b, ['memory.characters']), label: 'B ?', kind: 'mort', source: 'auto', state: 'suggested' });
    const s = recordChange(a as any, c);
    expect(s.memory.characters[0].status).toBeUndefined();
    expect(confirmChange(s, c.id).memory.characters[0].status).toBe('mort');
  });

  it('régénération : les changements automatiques du message retiré sont annulés, pas ceux des commandes', () => {
    const a = sim([{ id: 'b', name: 'B' }], []);
    const c1 = makeChange({ ops: diffSim(a, sim([{ id: 'b', name: 'B', status: 'mort' }]), ['memory.characters']), label: 'x', kind: 'mort', source: 'auto', messageId: 'm2' });
    let s: any = recordChange(a as any, c1);
    const c2 = makeChange({ ops: diffSim(s, { ...s, featureContent: { inventory: [{ id: 'k', name: 'K', quantity: 1 }] } }, ['featureContent.inventory']), label: 'y', kind: 'objet', source: 'command', messageId: 'm2' });
    s = recordChange(s, c2);
    s = undoChangesForMessages(s, ['m2']);
    expect(s.memory.characters[0].status).toBeUndefined();
    expect(s.featureContent.inventory).toHaveLength(1);
  });

  it('passe mémoire partie d’un état ancien : les changements faits pendant sont ré-appliqués', () => {
    const before = sim([{ id: 'b', name: 'B', summary: 'x' }]);
    const t0 = '2026-12-17T01:00:00.000Z';
    const c = makeChange({ ops: diffSim(before, sim([{ id: 'b', name: 'B', summary: 'x', status: 'mort' }]), ['memory.characters']), label: 'x', kind: 'mort', source: 'auto', now: '2026-12-17T01:00:05.000Z' });
    const live: any = recordChange(before as any, c);
    const passResult = { ...live, memory: { characters: [{ id: 'b', name: 'B', summary: 'nouveau résumé' }] } };
    const out: any = reconcileChanges(passResult, live.sceneLog, t0);
    expect(out.memory.characters[0].status).toBe('mort');
    expect(out.memory.characters[0].summary).toBe('x');
  });

  it('normalisation : journal gardé par normalizeSimulationData, entrées invalides retirées', () => {
    const c = makeChange({ ops: [], label: 'x', kind: 'k', source: 'auto' });
    expect(normalizeSceneLog([c, null, { id: 'z' }])).toHaveLength(1);
    const n = normalizeSimulationData({ world: { title: 'T' }, sceneLog: [c] });
    expect(n.sceneLog).toHaveLength(1);
    expect(normalizeSimulationData({ world: { title: 'T' } }).sceneLog).toBeUndefined();
  });
});
