import { describe, expect, it } from 'vitest';
import { detectDeaths, narrationOnly } from '@/services/deathDetection';
import { applyDeathDetection } from '@/services/sceneAutomation';
import { lineWithChangeRef, parseIndicatorLine } from '@/services/systemIndicators';

const chars = [
  { id: 'm', name: 'Murphy' },
  { id: 'h', name: 'Homelander' },
  { id: 's', name: 'Madelyn Stillwell' },
];
const names = (t: string, c: any[] = chars) => detectDeaths(t, c).map((d) => d.name);

describe('mort détectée dans la narration', () => {
  it.each([
    'Murphy est mort.',
    'Murphy s’effondre, mort.',
    'Murphy, le visage tuméfié, s’effondre sans vie sur le carrelage.',
    'Murphy meurt dans ses bras.',
    'Murphy a été abattu par les gardes.',
    'Le cadavre de Murphy gît au pied de l’escalier.',
    'Homelander abat Murphy d’un rayon.',
    'Stillwell rend son dernier souffle.',
  ])('positif : %s', (t) => {
    expect(names(t).length).toBe(1);
  });

  it.each([
    'Murphy n’est pas mort.',
    'Murphy est presque mort.',
    'Murphy semble mort.',
    'Murphy est mort de rire.',
    'Murphy est mort de peur à l’idée de parler.',
    'Murphy est-il mort ?',
    'Si Murphy meurt, tout est fini.',
    'Homelander menace de tuer Murphy.',
    'Homelander tente d’abattre Murphy.',
    'Murphy fait semblant d’être mort.',
    'Murphy reste immobile comme mort.',
    'Le corps de Murphy tremble.',
    'Murphy aurait pu mourir.',
  ])('négatif : %s', (t) => {
    expect(names(t)).toEqual([]);
  });

  it('les répliques entre guillemets ne comptent pas', () => {
    expect(names('Homelander hurle : « Murphy est mort ! »')).toEqual([]);
    expect(names('Assaillant: "Murphy est mort."')).toEqual([]);
    expect(narrationOnly('A « b » c')).not.toContain('b');
  });

  it('personnage déjà mort ou persona : ignoré', () => {
    expect(names('Murphy est mort.', [{ id: 'm', name: 'Murphy', status: 'mort' }])).toEqual([]);
    expect(names('Kyani est morte.', [{ id: 'k', name: 'Kyani', isPlayerPersona: true }])).toEqual([]);
  });

  it('nom partiel propre au personnage reconnu, pas un mot partagé', () => {
    expect(names('Stillwell est morte.')).toEqual(['Madelyn Stillwell']);
    const two = [{ id: 'a', name: 'Jean Dupont' }, { id: 'b', name: 'Marie Dupont' }];
    expect(names('Dupont est mort.', two)).toEqual([]);
  });
});

describe('application automatique', () => {
  const base = (userEdited = false) => ({
    world: { clock: '2026-03-14 21:30' },
    memory: { characters: [{ id: 'm', name: 'Murphy', userEdited }] },
  });

  it('fiche de l’IA : statut mort appliqué, changement annulable', () => {
    const r = applyDeathDetection(base(), 'Murphy meurt.', { messageId: 'r1' });
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0].state).toBe('applied');
    expect((r.sim.memory.characters[0] as any).status).toBe('mort');
    expect(r.changes[0].messageId).toBe('r1');
  });

  it('fiche modifiée à la main : jamais changée, seulement proposée', () => {
    const r = applyDeathDetection(base(true), 'Murphy meurt.');
    expect(r.changes[0].state).toBe('suggested');
    expect((r.sim.memory.characters[0] as any).status).toBeUndefined();
    expect(r.changes[0].label).toContain('modifiée à la main');
  });

  it('référence de changement : cachée à l’affichage', () => {
    const l = lineWithChangeRef('Statut : mort — Murphy', 'chg-1');
    expect(parseIndicatorLine(l)).toEqual({ text: 'Statut : mort — Murphy', changeId: 'chg-1' });
    expect(parseIndicatorLine('Mémoire mise à jour')).toEqual({ text: 'Mémoire mise à jour' });
  });
});
