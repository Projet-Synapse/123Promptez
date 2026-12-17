import { describe, expect, it, vi } from 'vitest';
import { changedMemoryFields, emptyMemoryItem, markMemoryItemSeen, mergeMemoryItems, normalizeSimulationMemory } from '@/types/simulationMemory';
import { applyManualMemoryEdit as updateMemoryItem } from '@/services/simulationMemory';
import { executeSceneCommand, parseSceneCommandLine } from '@/services/sceneCommands';
import { applyDeathDetection } from '@/services/sceneAutomation';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const base = () => emptyMemoryItem({ name: 'Murphy', key: 'murphy', age: '24', summary: 'Un gamin.' });

describe('détail du 🔴 : champs changés par l’IA', () => {
  it('fiche créée par l’IA', () => {
    const r = mergeMemoryItems([], [emptyMemoryItem({ name: 'Ashley', key: 'ashley' })]);
    expect(r[0]).toMatchObject({ isNew: true, aiNew: true });
  });
  it('MAJ auto : seuls les champs réellement changés, cumulés jusqu’à la consultation', () => {
    let r = mergeMemoryItems([base()], [emptyMemoryItem({ name: 'Murphy', key: 'murphy', age: '25', summary: 'Un gamin.' })]);
    expect(r[0].aiChangedFields).toEqual(['age']);
    r = mergeMemoryItems(r, [emptyMemoryItem({ name: 'Murphy', key: 'murphy', age: '25', summary: 'Un gamin.', nationality: 'Américain' })]);
    expect(r[0].aiChangedFields).toEqual(['age', 'nationality']);
  });
  it('rien de changé : pas de 🔴 ajouté', () => {
    const r = mergeMemoryItems([base()], [emptyMemoryItem({ name: 'Murphy', key: 'murphy', age: '24', summary: 'Un gamin.' })]);
    expect(r[0].isNew).toBe(false);
    expect(r[0].aiChangedFields).toBeUndefined();
  });
  it('fiche modifiée à la main : un champ vide rempli par l’IA est signalé', () => {
    const r = mergeMemoryItems([{ ...base(), userEdited: true }], [emptyMemoryItem({ name: 'Murphy', key: 'murphy', physique: 'Grand' })]);
    expect(r[0]).toMatchObject({ isNew: true, aiChangedFields: ['physique'], age: '24' });
  });
  it('consultation (ouverture) : 🔴 et détail effacés ensemble, comme avant', () => {
    const mem = normalizeSimulationMemory({ initialized: true, characters: [{ ...base(), isNew: true, aiChangedFields: ['age'] }] });
    const seen = markMemoryItemSeen(mem, 'characters', mem.characters[0].id);
    expect(seen.characters[0].isNew).toBe(false);
    expect(seen.characters[0].aiChangedFields).toBeUndefined();
  });
  it('modification à la main : détail effacé', () => {
    const mem = normalizeSimulationMemory({ initialized: true, characters: [{ ...base(), isNew: true, aiChangedFields: ['age'] }] });
    const r = updateMemoryItem(mem, 'characters', mem.characters[0].id, { age: '30' });
    expect(r.characters[0].aiChangedFields).toBeUndefined();
  });
  it('migration : un ancien 🔴 sans détail est conservé ; champs inconnus ignorés', () => {
    const mem = normalizeSimulationMemory({ initialized: true, characters: [{ name: 'A', isNew: true }, { name: 'B', isNew: true, aiChangedFields: ['age', 'pirate'] }, { name: 'C', aiChangedFields: ['age'] }] });
    expect(mem.characters[0]).toMatchObject({ isNew: true });
    expect(mem.characters[0].aiChangedFields).toBeUndefined();
    expect(mem.characters[1].aiChangedFields).toEqual(['age']);
    expect(mem.characters[2].aiChangedFields).toBeUndefined();
  });
  it('balise de l’IA et détection de mort : statut signalé ; commande de la joueuse : non', () => {
    const sim: any = { memory: { characters: [{ ...base(), id: 'm' }] } };
    const cmd = parseSceneCommandLine('/mort Murphy')!;
    const tag: any = executeSceneCommand(sim, cmd, { source: 'tag', features: {} });
    const after = tag.change.ops[0];
    expect(JSON.stringify(after)).toContain('aiChangedFields');
    const mine: any = executeSceneCommand(sim, cmd, { source: 'command', features: {} });
    expect(JSON.stringify(mine.change.ops)).not.toContain('aiChangedFields');
    const auto = applyDeathDetection(sim, 'Murphy est mort.', {});
    expect(auto.sim.memory.characters[0]).toMatchObject({ status: 'mort', isNew: true, aiChangedFields: ['status'] });
  });
  it('comparaison des champs', () => {
    expect(changedMemoryFields({ age: '24' }, { age: '24 ' })).toEqual([]);
    expect(changedMemoryFields({ completed: false }, { completed: true })).toEqual(['completed']);
  });
});
