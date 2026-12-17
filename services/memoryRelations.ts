// Liens calculés entre fiches de la mémoire (lot MJ-8) : affichage seulement.
// Rien n'est écrit dans la mémoire ni envoyé à l'IA : on relit les champs des
// fiches et on relie celles qui se nomment (nom ou alias, mot entier).
// Module pur.
import { aliasList, normalizeMemoryKey, type MemorySectionId, type SimulationMemory, type SimulationMemoryItem } from '@/types/simulationMemory';

export interface MemoryRelation {
  section: MemorySectionId;
  id: string;
  name: string;
  /** D'où vient le lien, ex. « participants », « propriétaire », « cité » */
  via: string;
}

const SECTIONS: MemorySectionId[] = ['persona', 'characters', 'links', 'places', 'factions'];

/** Champs relus, avec leur libellé. Les champs « structurés » passent avant les textes libres. */
const FIELDS: { key: keyof SimulationMemoryItem; label: string }[] = [
  { key: 'interlocutors', label: 'interlocuteurs' },
  { key: 'from', label: 'relation' },
  { key: 'to', label: 'relation' },
  { key: 'participants', label: 'participants' },
  { key: 'owner', label: 'propriétaire' },
  { key: 'proposedBy', label: 'proposé par' },
  { key: 'location', label: 'emplacement' },
  { key: 'origin', label: 'origine' },
  { key: 'nationality', label: 'origines' },
  { key: 'summary', label: 'cité' },
  { key: 'extraInfo', label: 'cité' },
  { key: 'dynamics', label: 'cité' },
];

export const MEMORY_RELATIONS_MAX = 12;

function namesOf(it: SimulationMemoryItem): string[] {
  return [it.name, ...aliasList(it)]
    .map((n) => normalizeMemoryKey(n))
    .filter((k) => k.replace(/\s/g, '').length >= 3);
}

function fieldMentions(it: SimulationMemoryItem, names: string[]): string | null {
  for (const f of FIELDS) {
    const v = it[f.key];
    if (typeof v !== 'string' || !v.trim()) continue;
    const hay = ' ' + normalizeMemoryKey(v) + ' ';
    if (names.some((n) => hay.includes(' ' + n + ' '))) return f.label;
  }
  return null;
}

/** Fiches liées à « item » : celles qui le nomment, et celles qu'il nomme. */
export function relatedMemoryItems(memory: SimulationMemory | null | undefined, item: SimulationMemoryItem): MemoryRelation[] {
  if (!memory || !item) return [];
  const mine = namesOf(item);
  const out: MemoryRelation[] = [];
  for (const section of SECTIONS) {
    for (const other of memory[section] ?? []) {
      if (!other || other.id === item.id) continue;
      const via = (mine.length ? fieldMentions(other, mine) : null) ?? fieldMentions(item, namesOf(other));
      if (via) out.push({ section, id: other.id, name: other.name, via });
      if (out.length >= MEMORY_RELATIONS_MAX) return out;
    }
  }
  return out;
}
