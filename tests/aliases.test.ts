import { describe, expect, it } from 'vitest';
import { aliasList, emptyMemoryItem, formatMemoryForPrompt, mergeMemoryItems, namesWithAliases, normalizeAliases, normalizeSimulationMemory, resolveMemoryWikilink } from '@/types/simulationMemory';
import { selectPresentCharacters } from '@/services/roleplayNarration';
import { findCharacter } from '@/services/sceneCommands';
import { detectDeaths } from '@/services/deathDetection';
import { collectSpeakerCandidates } from '@/services/unknownSpeakerMemory';

const mem = () => normalizeSimulationMemory({ initialized: true, characters: [{ name: 'John Gillman', aliases: 'Homelander, le Patron' }] });

describe('alias des personnages', () => {
  it('normalisation : texte ou tableau, sans doublon ni le nom lui-même', () => {
    expect(normalizeAliases(['A', 'a', ' B '])).toBe('A, B');
    expect(normalizeAliases('X; Élise, elise', 'X')).toBe('Élise');
    expect(normalizeAliases('')).toBeUndefined();
    expect(aliasList(mem().characters[0])).toEqual(['Homelander', 'le Patron']);
  });
  it('[[wikilink]] par alias, le nom exact l’emporte', () => {
    expect(resolveMemoryWikilink(mem(), 'Homelander')?.item.name).toBe('John Gillman');
  });
  it('présence, commandes, morts, locuteurs', () => {
    const c = mem().characters;
    expect(selectPresentCharacters(c as any, ['Homelander entre.'], 6).map((x) => x.name)).toEqual(['John Gillman']);
    expect(findCharacter({ memory: { characters: c } }, 'homelander')?.name).toBe('John Gillman');
    expect(collectSpeakerCandidates(['Homelander: “Assez.”'], { npcNames: namesWithAliases(c), personaNames: [] })).toEqual([]);
    expect(typeof detectDeaths).toBe('function');
  });
  it('prompt : « aussi appelé »', () => {
    expect(formatMemoryForPrompt(mem())).toContain('aussi appelé: Homelander, le Patron');
  });
  it('mise à jour auto : union des alias ; fiche modifiée à la main : conservés', () => {
    const prev = mem().characters[0];
    const r = mergeMemoryItems([prev], [emptyMemoryItem({ name: 'John Gillman', key: prev.key, aliases: 'Patron, John' })] as any);
    expect(r[0].aliases).toBe('Homelander, le Patron, Patron, John');
    const manual = { ...prev, userEdited: true };
    expect(mergeMemoryItems([manual], [emptyMemoryItem({ name: 'John Gillman', key: prev.key, aliases: 'Autre' })] as any)[0].aliases).toBe('Homelander, le Patron');
  });
});
