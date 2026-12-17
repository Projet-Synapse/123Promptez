import { describe, it, expect } from 'vitest';
import { addUnknownSpeakersToMemory, collectSpeakerCandidates, namesCorrespond } from '@/services/unknownSpeakerMemory';
import { emptySimulationMemory, emptyMemoryItem } from '@/types/simulationMemory';

const ctx = { npcNames: ['Homelander'], personaNames: ['Lamina'] };
const scene = [
  'Assaillant principal: “This thing will fucking explode if I pull the trigger.”',
  "Seconde assaillante (tenant le bras de l'assaillant principal): “That was you !”",
  'Homelander: “…”',
  'Lamina: “Non.”',
].join('\n');

describe('locuteurs sans fiche → mémoire', () => {
  it('crée une fiche minimale par locuteur inconnu, jamais pour le persona ni une fiche existante', () => {
    const cands = collectSpeakerCandidates([scene], ctx);
    const mem = emptySimulationMemory({ characters: [emptyMemoryItem({ name: 'Homelander' })] });
    const { memory, created } = addUnknownSpeakersToMemory(mem, cands, ctx.personaNames);
    expect(created).toEqual(['Assaillant principal', 'Seconde assaillante']);
    const seconde = memory.characters.find((c) => c.name === 'Seconde assaillante')!;
    expect(seconde.extraInfo).toContain("tenant le bras de l'assaillant principal");
    expect(memory.characters.some((c) => c.name === 'Lamina')).toBe(false);
  });
  it('pas de doublon si la mise à jour est relancée, ni si la casse ou les accents diffèrent', () => {
    const cands = collectSpeakerCandidates([scene, 'SECONDE ASSAILLANTE : « Encore »'], ctx);
    const first = addUnknownSpeakersToMemory(emptySimulationMemory({}), cands, ctx.personaNames);
    const second = addUnknownSpeakersToMemory(first.memory, cands, ctx.personaNames);
    expect(second.created).toEqual([]);
    expect(second.memory.characters.filter((c) => /assaillante/i.test(c.name))).toHaveLength(1);
  });
  it('rapprochement avec une fiche existante dont le nom correspond', () => {
    expect(namesCorrespond('Homelander', 'John Homelander')).toBe(true);
    const mem = emptySimulationMemory({ characters: [emptyMemoryItem({ name: 'John Homelander' })] });
    const { created } = addUnknownSpeakersToMemory(mem, [{ name: 'Homelander', sample: '“…”' }], []);
    expect(created).toEqual([]);
  });
  it('ne modifie jamais une fiche modifiée à la main', () => {
    const manual = emptyMemoryItem({ name: 'Assaillant principal', summary: 'Ma version', userEdited: true });
    const mem = emptySimulationMemory({ characters: [manual] });
    const { memory, created } = addUnknownSpeakersToMemory(mem, collectSpeakerCandidates([scene], ctx), ctx.personaNames);
    expect(created).toEqual(['Seconde assaillante']);
    expect(memory.characters.find((c) => c.id === manual.id)).toEqual(manual);
  });
  it('ne crée jamais de fiche pour le persona, même nommé autrement dans la mémoire', () => {
    const mem = emptySimulationMemory({ persona: [emptyMemoryItem({ name: 'Kyani Morel' })] });
    const { created } = addUnknownSpeakersToMemory(mem, [{ name: 'Kyani', sample: '« Salut »' }], []);
    expect(created).toEqual([]);
  });
  it('« Note: » et « Lieu: » ne sont pas des locuteurs', () => {
    expect(collectSpeakerCandidates(['Note: « x »\nLieu: « y »'], ctx)).toEqual([]);
  });
});
