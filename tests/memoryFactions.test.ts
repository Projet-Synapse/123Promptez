import { describe, expect, it, vi } from 'vitest';
import {
  emptySimulationMemory,
  mergeMemoryItems,
  emptyMemoryItem,
  normalizeFactionKind,
  normalizeFactionMembers,
  toggleFactionMember,
  formatMemoryForPrompt,
} from '@/types/simulationMemory';
import { addManualMemoryItem, applyManualMemoryEdit } from '@/services/simulationMemory';
import { clipAtWord } from '@/services/memoryText';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

function withFaction() {
  return addManualMemoryItem(emptySimulationMemory({ initialized: true }), 'factions', 'The Seven');
}

describe('factions — type modifiable', () => {
  it('le type choisi à la main est bien sauvegardé (plus bloqué sur Populations)', () => {
    const m = withFaction();
    const f = m.factions[0];
    expect(f.kind).toBe('populations');
    const next = applyManualMemoryEdit(m, 'factions', f.id, { kind: 'teams' });
    expect(next.factions[0].kind).toBe('teams');
    expect(next.factions[0].userEdited).toBe(true);
    const inst = applyManualMemoryEdit(next, 'factions', f.id, { kind: 'institutions' });
    expect(inst.factions[0].kind).toBe('institutions');
  });

  it('une MAJ auto ne réécrase pas le type choisi à la main', () => {
    const m = withFaction();
    const edited = applyManualMemoryEdit(m, 'factions', m.factions[0].id, { kind: 'teams' });
    const merged = mergeMemoryItems(edited.factions, [emptyMemoryItem({ name: 'The Seven', kind: 'populations' })]);
    expect(merged[0].kind).toBe('teams');
  });

  it('reconnaît les synonymes FR/EN renvoyés par l’IA', () => {
    expect(normalizeFactionKind('Équipe')).toBe('teams');
    expect(normalizeFactionKind('team')).toBe('teams');
    expect(normalizeFactionKind('super héros')).toBe('teams');
    expect(normalizeFactionKind('Entreprise')).toBe('institutions');
    expect(normalizeFactionKind('gouvernement')).toBe('institutions');
    expect(normalizeFactionKind('organisation')).toBe('institutions');
    expect(normalizeFactionKind('famille')).toBe('lignees');
    expect(normalizeFactionKind('Lignée')).toBe('lignees');
    expect(normalizeFactionKind('peuple')).toBe('populations');
    expect(normalizeFactionKind('???')).toBe('populations');
    expect(normalizeFactionKind('', 'teams')).toBe('teams');
  });
});

describe('factions — membres', () => {
  it('normalise : tableau ou texte, trim, sans doublon accents/casse', () => {
    expect(normalizeFactionMembers(['Homelander', ' homelander ', 'Queen Maeve', '', 'Stormfront'])).toEqual([
      'Homelander', 'Queen Maeve', 'Stormfront',
    ]);
    expect(normalizeFactionMembers('A-Train, The Deep ;Black Noir')).toEqual(['A-Train', 'The Deep', 'Black Noir']);
    expect(normalizeFactionMembers([{ name: 'Éloïse' }, 'eloise'])).toEqual(['Éloïse']);
    expect(normalizeFactionMembers([])).toBeUndefined();
    expect(normalizeFactionMembers(undefined)).toBeUndefined();
  });

  it('ajoute puis retire un membre', () => {
    let list = toggleFactionMember(undefined, 'Homelander');
    expect(list).toEqual(['Homelander']);
    list = toggleFactionMember(list, 'Queen Maeve');
    expect(list).toEqual(['Homelander', 'Queen Maeve']);
    list = toggleFactionMember(list, 'HOMELANDER');
    expect(list).toEqual(['Queen Maeve']);
  });

  it('persiste via l’édition manuelle et passe dans le prompt', () => {
    const m = withFaction();
    const id = m.factions[0].id;
    const a = applyManualMemoryEdit(m, 'factions', id, { kind: 'teams', members: ['Homelander', 'homelander', 'Queen Maeve'] });
    expect(a.factions[0].members).toEqual(['Homelander', 'Queen Maeve']);
    const block = formatMemoryForPrompt(a);
    expect(block).toContain('The Seven [Équipes / Teams]');
    expect(block).toContain('membres: Homelander, Queen Maeve');
    const b = applyManualMemoryEdit(a, 'factions', id, { members: [] });
    expect(b.factions[0].members).toBeUndefined();
  });

  it('fusion IA : union des membres sans doublon ; fiche manuelle préservée', () => {
    const ai = mergeMemoryItems([emptyMemoryItem({ name: 'Vought', members: ['Stan Edgar'] })], [
      emptyMemoryItem({ name: 'Vought', members: ['stan edgar', 'Ashley'] }),
    ]);
    expect(ai[0].members).toEqual(['Stan Edgar', 'Ashley']);
    const manual = mergeMemoryItems([emptyMemoryItem({ name: 'Vought', members: ['Stan Edgar'], userEdited: true })], [
      emptyMemoryItem({ name: 'Vought', members: ['Ashley'] }),
    ]);
    expect(manual[0].members).toEqual(['Stan Edgar']);
  });
});

describe('aperçu du persona de base', () => {
  it('ne coupe jamais au milieu d’un mot', () => {
    const txt = 'Particularités biologiques: Corps plus fragile, mais plus électrique qu’un humain ordinaire. Pouvant déclencher des instabilités sur les objets électriques';
    const r = clipAtWord(txt, 130);
    expect(r.clipped).toBe(true);
    expect(r.text.endsWith('…')).toBe(true);
    const words = txt.split(/\s+/);
    const shown = r.text.slice(0, -1).split(/\s+/);
    expect(shown.every((w, i) => w === words[i])).toBe(true);
  });
  it('texte court : inchangé', () => {
    expect(clipAtWord('Court', 100)).toEqual({ text: 'Court', clipped: false });
  });
});

describe('normalizeSimulationMemory — persistance des factions', () => {
  it('préserve kind et members après sérialisation + normalisation', async () => {
    const { normalizeSimulationMemory } = await import('@/types/simulationMemory');
    const mem = emptySimulationMemory();
    mem.factions = [emptyMemoryItem({ name: 'The Seven', kind: 'teams', members: ['Homelander', 'Starlight'] })];
    const once = normalizeSimulationMemory(JSON.parse(JSON.stringify(mem)));
    const twice = normalizeSimulationMemory(JSON.parse(JSON.stringify(once)));
    expect(twice.factions[0].kind).toBe(mem.factions[0].kind);
    expect(twice.factions[0].kind).not.toBe('populations');
    expect(twice.factions[0].members).toEqual(['Homelander', 'Starlight']);
  });
});
