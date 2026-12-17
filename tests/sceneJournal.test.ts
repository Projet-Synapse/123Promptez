import { describe, expect, it } from 'vitest';
import { journalDays } from '@/services/sceneJournal';

const ch = (id: string, clock: string | undefined, source: any, state: any) => ({ id, at: '', stateAt: '', clock, source, state, label: 'L' + id, kind: 'k', ops: [] });

describe('journal de la scène', () => {
  const log = [ch('1', '2026-03-14 21:30', 'auto', 'applied'), ch('2', '2026-03-14 23:00', 'command', 'undone'), ch('3', '2026-03-15 08:00', 'tag', 'suggested'), ch('4', undefined, 'tag', 'applied')] as any;
  it('du plus récent au plus ancien, par jour de l’histoire', () => {
    const d = journalDays(log);
    expect(d.map((x) => x.day)).toEqual(['Date de l’histoire inconnue', '15 mars 2026', '14 mars 2026']);
    expect(d[2].entries.map((e) => e.id)).toEqual(['2', '1']);
    expect(d[2].entries[0]).toMatchObject({ when: '23:00', source: 'Toi', stateLabel: 'annulé', action: 'Rétablir' });
  });
  it('action selon l’état, source lisible', () => {
    const all = journalDays(log).flatMap((x) => x.entries);
    expect(all.find((e) => e.id === '1')).toMatchObject({ action: 'Annuler', source: 'Application' });
    expect(all.find((e) => e.id === '3')).toMatchObject({ action: 'Appliquer', source: 'IA' });
  });
  it('filtres et journal vide', () => {
    expect(journalDays(log, 'suggested').flatMap((x) => x.entries).map((e) => e.id)).toEqual(['3']);
    expect(journalDays(undefined)).toEqual([]);
  });
});
