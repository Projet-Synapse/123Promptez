import { describe, expect, it, vi } from 'vitest';
import { applyManualMemoryEdit, addManualMemoryItem, itemsFromLlmArray } from '@/services/simulationMemory';
import { emptySimulationMemory, mergeMemoryItems, normalizePlaceKind } from '@/types/simulationMemory';
import { defaultRules } from '@/services/roleplayRules';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

describe('normalizePlaceKind', () => {
  it('reconnaît les types exacts et leurs synonymes', () => {
    expect(normalizePlaceKind('villes')).toBe('villes');
    expect(normalizePlaceKind('Ville')).toBe('villes');
    expect(normalizePlaceKind('city')).toBe('villes');
    expect(normalizePlaceKind('Pays')).toBe('pays');
    expect(normalizePlaceKind('country')).toBe('pays');
    expect(normalizePlaceKind('Royaume')).toBe('pays');
    expect(normalizePlaceKind('Région')).toBe('zones');
    expect(normalizePlaceKind('quartier')).toBe('zones');
    expect(normalizePlaceKind('Zone')).toBe('zones');
    expect(normalizePlaceKind('Bâtiment')).toBe('lieux');
    expect(normalizePlaceKind('lieu')).toBe('lieux');
  });
  it('renvoie undefined pour vide / inconnu (pas de « lieux » forcé)', () => {
    expect(normalizePlaceKind('')).toBeUndefined();
    expect(normalizePlaceKind(undefined)).toBeUndefined();
    expect(normalizePlaceKind('paysage')).toBeUndefined();
  });
});

describe('extraction auto des lieux', () => {
  it('garde le type donné par l’IA (ville, pays, zone, lieu)', () => {
    const items = itemsFromLlmArray([
      { name: 'New York', summary: 'x', kind: 'villes' },
      { name: 'États-Unis', summary: 'x', kind: 'pays' },
      { name: 'Manhattan', summary: 'x', type: 'quartier' },
      { name: 'Tour Vought', summary: 'x', kind: 'lieux' },
    ], 'places');
    const byName = Object.fromEntries(items.map((i) => [i.name, i.kind]));
    expect(byName).toEqual({ 'New York': 'villes', 'États-Unis': 'pays', Manhattan: 'zones', 'Tour Vought': 'lieux' });
  });
  it('une mise à jour IA sans type n’écrase plus le type existant', () => {
    const first = mergeMemoryItems([], itemsFromLlmArray([{ name: 'New York', summary: 'a', kind: 'villes' }], 'places'));
    const next = mergeMemoryItems(first, itemsFromLlmArray([{ name: 'New York', summary: 'b' }], 'places'));
    expect(next[0].kind).toBe('villes');
    expect(next[0].summary).toBe('b');
  });
  it('une mise à jour IA peut retyper un lieu non édité', () => {
    const first = mergeMemoryItems([], itemsFromLlmArray([{ name: 'Gotham', summary: 'a', kind: 'lieux' }], 'places'));
    const next = mergeMemoryItems(first, itemsFromLlmArray([{ name: 'Gotham', summary: 'a', kind: 'ville' }], 'places'));
    expect(next[0].kind).toBe('villes');
  });
  it('la consigne d’extraction détaille les types de lieux', () => {
    const t = defaultRules('memoryExtractRules');
    expect(t).toMatch(/villes \(ville/);
    expect(t).toMatch(/pays \(pays/);
  });
});

describe('édition manuelle du type de lieu', () => {
  it('change et conserve le type choisi dans la fiche', () => {
    let m = addManualMemoryItem(emptySimulationMemory(), 'places', 'Paris');
    const id = m.places[0].id;
    expect(m.places[0].kind).toBe('lieux');
    for (const k of ['villes', 'zones', 'pays', 'lieux', 'villes']) {
      m = applyManualMemoryEdit(m, 'places', id, { kind: k });
      expect(m.places[0].kind).toBe(k);
    }
    // persistance : un aller-retour JSON garde le type
    m = JSON.parse(JSON.stringify(m));
    expect(m.places[0].kind).toBe('villes');
    // une passe IA ultérieure ne réécrase pas le choix manuel
    const merged = mergeMemoryItems(m.places, itemsFromLlmArray([{ name: 'Paris', summary: 'capitale', kind: 'lieux' }], 'places'));
    expect(merged[0].kind).toBe('villes');
  });
  it('ignore un type de lieu invalide', () => {
    let m = addManualMemoryItem(emptySimulationMemory(), 'places', 'Paris', { kind: 'zones' } as any);
    const id = m.places[0].id;
    m = applyManualMemoryEdit(m, 'places', id, { kind: 'n’importe quoi' });
    expect(m.places[0].kind).toBe('zones');
  });
});

describe('normalizeSimulationMemory — persistance du type de lieu', () => {
  it('préserve kind après sérialisation + normalisation', async () => {
    const { normalizeSimulationMemory, emptyMemoryItem } = await import('@/types/simulationMemory');
    const mem = emptySimulationMemory();
    mem.places = [
      emptyMemoryItem({ name: 'France', kind: 'pays' }),
      emptyMemoryItem({ name: 'Paris', kind: 'villes' }),
      emptyMemoryItem({ name: 'Les Marais', kind: 'zones' }),
    ];
    const once = normalizeSimulationMemory(JSON.parse(JSON.stringify(mem)));
    const twice = normalizeSimulationMemory(JSON.parse(JSON.stringify(once)));
    expect(twice.places.map((p) => p.kind)).toEqual(['pays', 'villes', 'zones']);
  });
});
