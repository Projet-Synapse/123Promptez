import { describe, it, expect } from 'vitest';
import { normalizeSimulationMemory, migrateCharacterLocation, emptyMemoryItem, MEMORY_CHARACTER_FICHE_FIELDS, formatMemoryForPrompt, emptySimulationMemory } from '@/types/simulationMemory';

describe('Emplacement → Nationalité et origines', () => {
  it('le champ de la fiche personnage est remplacé', () => {
    const keys = MEMORY_CHARACTER_FICHE_FIELDS.map((f) => f.key as string);
    expect(keys).toContain('nationality');
    expect(keys).not.toContain('location');
    expect(MEMORY_CHARACTER_FICHE_FIELDS.find((f) => (f.key as string) === 'nationality')!.label).toBe('Nationalité et origines');
  });
  it('un emplacement déjà saisi est ajouté aux informations complémentaires, sans perte', () => {
    const m = normalizeSimulationMemory({ characters: [{ name: 'Homelander', extraInfo: 'Aime le lait.', location: 'Tour Vought' }] });
    expect(m.characters[0].extraInfo).toBe('Aime le lait.\nEmplacement : Tour Vought');
    expect(m.characters[0].location).toBeUndefined();
  });
  it('sans informations complémentaires, la ligne devient le contenu', () => {
    const it = migrateCharacterLocation(emptyMemoryItem({ name: 'A', location: 'Paris' }));
    expect(it.extraInfo).toBe('Emplacement : Paris');
  });
  it('idempotent (ancienne et nouvelle fiche synchronisées)', () => {
    const once = normalizeSimulationMemory({ characters: [{ name: 'A', location: 'Paris' }] });
    const twice = normalizeSimulationMemory(JSON.parse(JSON.stringify(once)));
    expect(twice.characters[0].extraInfo).toBe('Emplacement : Paris');
  });
  it('une fiche modifiée à la main garde son contenu', () => {
    const m = normalizeSimulationMemory({ characters: [{ name: 'A', userEdited: true, extraInfo: 'Ma note', location: 'Lyon', nationality: 'Française' }] });
    expect(m.characters[0].extraInfo).toBe('Ma note\nEmplacement : Lyon');
    expect(m.characters[0].nationality).toBe('Française');
    expect(m.characters[0].userEdited).toBe(true);
  });
  it('les évènements gardent leur emplacement', () => {
    const m = normalizeSimulationMemory({ links: [{ name: 'Combat', linkSubsection: 'evenements', location: 'Toit' }] });
    expect(m.links[0].location).toBe('Toit');
  });
  it('la mémoire envoyée à l’IA contient la nationalité et origines', () => {
    const mem = emptySimulationMemory({ initialized: true, characters: [emptyMemoryItem({ name: 'A', nationality: 'Japonaise, Kyoto' })] });
    expect(formatMemoryForPrompt(mem)).toContain('nationalité et origines: Japonaise, Kyoto');
  });
});
