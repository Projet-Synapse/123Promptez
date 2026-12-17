// Journal de la scène (lot MJ-9) : vue lisible de sim.sceneLog, du plus récent au
// plus ancien, regroupée par jour de l'histoire. Module pur ; l'annulation passe par
// les fonctions existantes (undoChange / confirmChange), jamais par ce module.
import type { SceneChange } from '@/services/sceneChanges';
import { formatClockFr } from '@/types/simulationClock';

export type JournalFilter = 'all' | 'applied' | 'undone' | 'suggested';

export interface JournalEntry {
  id: string;
  label: string;
  source: string;
  stateLabel: string;
  /** Action proposée : Annuler (appliqué), Appliquer (proposé), Rétablir (annulé) */
  action: 'Annuler' | 'Appliquer' | 'Rétablir';
  state: SceneChange['state'];
  when: string;
}

export interface JournalDay { day: string; entries: JournalEntry[] }

const SOURCE_LABEL: Record<string, string> = { command: 'Toi', tag: 'IA', auto: 'Application' };
const STATE_LABEL: Record<string, string> = { applied: 'appliqué', undone: 'annulé', suggested: 'proposé' };

export function journalDays(log: SceneChange[] | null | undefined, filter: JournalFilter = 'all'): JournalDay[] {
  const list = [...(log ?? [])]
    .filter((c) => filter === 'all' || c.state === filter)
    .reverse();
  const days: JournalDay[] = [];
  for (const c of list) {
    const full = formatClockFr(c.clock);
    const day = full ? full.split(' - ')[0] : 'Date de l’histoire inconnue';
    const hour = full ? full.split(' - ')[1] ?? '' : '';
    let d = days[days.length - 1];
    if (!d || d.day !== day) { d = { day, entries: [] }; days.push(d); }
    d.entries.push({
      id: c.id,
      label: c.label,
      source: SOURCE_LABEL[c.source] ?? 'Application',
      stateLabel: STATE_LABEL[c.state] ?? c.state,
      action: c.state === 'applied' ? 'Annuler' : c.state === 'suggested' ? 'Appliquer' : 'Rétablir',
      state: c.state,
      when: hour,
    });
  }
  return days;
}
