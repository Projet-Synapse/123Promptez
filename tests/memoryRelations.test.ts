import { describe, expect, it } from 'vitest';
import { relatedMemoryItems, MEMORY_RELATIONS_MAX } from '@/services/memoryRelations';
import { normalizeSimulationMemory } from '@/types/simulationMemory';

const memory = normalizeSimulationMemory({
  initialized: true,
  characters: [{ name: 'Murphy', aliases: 'Le Gamin' }, { name: 'Ashley', summary: 'Travaille avec le gamin.' }, { name: 'Al' }],
  links: [
    { name: 'Clé rouillée', linkSubsection: 'objets', owner: 'Murphy' },
    { name: 'Nuit du hall', linkSubsection: 'evenements', participants: 'Ashley, Murphy', location: 'Le hall' },
    { name: 'Alliance', linkSubsection: 'rapports', interlocutors: 'Ashley' },
  ],
  places: [{ name: 'Le hall' }],
});
const by = (n: string) => [...memory.characters, ...memory.links, ...memory.places].find((x) => x.name === n)!;

describe('liens calculés (affichage seulement)', () => {
  it('fiches qui nomment le personnage (nom ou alias), avec la provenance', () => {
    const r = relatedMemoryItems(memory, by('Murphy'));
    expect(r.map((x) => x.name + ':' + x.via)).toEqual(['Ashley:cité', 'Clé rouillée:propriétaire', 'Nuit du hall:participants']);
  });
  it('dans les deux sens : un évènement voit ses participants et son lieu', () => {
    const r = relatedMemoryItems(memory, by('Nuit du hall')).map((x) => x.name);
    expect(r).toEqual(expect.arrayContaining(['Murphy', 'Ashley', 'Le hall']));
  });
  it('mot entier, noms trop courts ignorés', () => {
    expect(relatedMemoryItems(memory, by('Al'))).toEqual([]);
    expect(relatedMemoryItems(memory, by('Alliance')).map((x) => x.name)).toEqual(['Ashley']);
  });
  it('plafond et mémoire absente', () => {
    expect(relatedMemoryItems(null, by('Murphy'))).toEqual([]);
    const big = normalizeSimulationMemory({ initialized: true, characters: [{ name: 'Murphy' }, ...Array.from({ length: 20 }, (_, i) => ({ name: 'P' + i + 'xx', summary: 'voit Murphy' }))] });
    expect(relatedMemoryItems(big, big.characters[0]).length).toBe(MEMORY_RELATIONS_MAX);
  });
  it('ne modifie pas la mémoire', () => {
    const before = JSON.stringify(memory);
    relatedMemoryItems(memory, by('Murphy'));
    expect(JSON.stringify(memory)).toBe(before);
  });
});
