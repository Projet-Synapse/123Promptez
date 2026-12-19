import { describe, it, expect, vi } from 'vitest';
import { applyManualMemoryEdit, memoryItemContentChanged } from '@/services/simulationMemory';
import { emptyMemoryItem, emptySimulationMemory } from '@/types/simulationMemory';

vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const base = () => emptySimulationMemory({
  places: [emptyMemoryItem({ id: 'p1', name: 'Usine', summary: 'Vieille usine', kind: 'villes', updatedAt: '2026-01-01T00:00:00.000Z' } as any)],
  factions: [emptyMemoryItem({ id: 'f1', name: 'The Seven', summary: '', kind: 'teams', members: ['Homelander'] } as any)],
  characters: [emptyMemoryItem({ id: 'c1', name: 'Starlight', summary: 'Héroïne', status: 'alive' } as any)],
} as any);

const item = (m: any, s: string, id: string) => m[s].find((x: any) => x.id === id);

describe('édition manuelle sans effet', () => {
  it('renvoie la même mémoire pour une valeur identique (aucune notification)', () => {
    const m = base();
    expect(applyManualMemoryEdit(m, 'places', 'p1', { name: 'Usine', summary: 'Vieille usine', kind: 'villes' })).toBe(m);
    expect(applyManualMemoryEdit(m, 'factions', 'f1', { members: ['Homelander'], kind: 'teams' })).toBe(m);
    expect(applyManualMemoryEdit(m, 'characters', 'c1', { status: 'alive' as any })).toBe(m);
  });
  it('ne marque ni userEdited ni updatedAt sur un no-op', () => {
    const m = base();
    const p = item(applyManualMemoryEdit(m, 'places', 'p1', { summary: 'Vieille usine' }), 'places', 'p1');
    expect(p.userEdited).toBeFalsy();
    expect(p.updatedAt).toBe('2026-01-01T00:00:00.000Z');
  });
  it('détecte une vraie modification (nom, résumé, type, membres, statut)', () => {
    const m = base();
    const cases: [string, string, any][] = [
      ['places', 'p1', { name: 'Usine 2' }], ['places', 'p1', { summary: 'Neuve' }], ['places', 'p1', { kind: 'zones' }],
      ['factions', 'f1', { members: ['Homelander', 'Starlight'] }], ['characters', 'c1', { status: 'dead' }],
    ];
    for (const [s, id, patch] of cases) {
      const next = applyManualMemoryEdit(m, s as any, id, patch);
      expect(next).not.toBe(m);
      expect(memoryItemContentChanged(item(m, s, id), item(next, s, id))).toBe(true);
      expect(item(next, s, id).userEdited).toBe(true);
    }
  });
  it('modification annulée avant la fin du délai : pas de changement par rapport à la base', () => {
    const m = base();
    const baseline = item(m, 'places', 'p1');
    const typed = applyManualMemoryEdit(m, 'places', 'p1', { summary: 'Vieille usinex' });
    const reverted = applyManualMemoryEdit(typed, 'places', 'p1', { summary: 'Vieille usine' });
    expect(memoryItemContentChanged(baseline, item(typed, 'places', 'p1'))).toBe(true);
    expect(memoryItemContentChanged(baseline, item(reverted, 'places', 'p1'))).toBe(false);
  });
  it('ignore updatedAt / isNew / userEdited et vide vs absent', () => {
    expect(memoryItemContentChanged({ name: 'A', updatedAt: 'x', isNew: true, userEdited: false } as any, { name: 'A', aliases: '', updatedAt: 'y', isNew: false, userEdited: true } as any)).toBe(false);
  });
});
