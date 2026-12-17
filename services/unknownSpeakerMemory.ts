// Locuteurs sans fiche détectés dans les textes du RP (« Assaillant principal: “…” »)
// → fiches minimales ajoutées à la mémoire à la mise à jour suivante.
//
// - jamais de fiche pour le persona ;
// - pas de doublon : clé normalisée, et rapprochement si le nom correspond à une fiche existante ;
// - une fiche existante (modifiée à la main ou non) n'est jamais modifiée ;
//
// Module pur.

import type { SimulationMemory, SimulationMemoryItem } from '@/types/simulationMemory';
import { emptyMemoryItem, normalizeMemoryKey } from '@/types/simulationMemory';
import { detectUnknownSpeakers } from '@/services/roleplayBubbles';

export interface SpeakerMemoryContext {
  npcNames: string[];
  personaNames: string[];
}

const words = (k: string) => k.split(' ').filter(Boolean);

/** Deux noms correspondent si leurs clés sont égales, ou si l'un contient tous les mots de l'autre (mot entier). */
export function namesCorrespond(a: string, b: string): boolean {
  const ka = normalizeMemoryKey(a);
  const kb = normalizeMemoryKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const wa = words(ka);
  const wb = words(kb);
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  if (short.join('').length < 4) return false;
  return short.every((w) => long.includes(w));
}

export function collectSpeakerCandidates(texts: string[], ctx: SpeakerMemoryContext) {
  return detectUnknownSpeakers(texts, ctx);
}

export function addUnknownSpeakersToMemory(
  memory: SimulationMemory,
  candidates: ReturnType<typeof detectUnknownSpeakers>,
  personaNames: string[],
): { memory: SimulationMemory; created: string[] } {
  const created: string[] = [];
  const chars = [...(memory.characters ?? [])];
  const existingNames = () => [
    ...chars.map((c) => c.name),
    ...(memory.persona ?? []).map((c) => c.name),
    ...personaNames,
  ];
  for (const cand of candidates) {
    const key = normalizeMemoryKey(cand.name);
    if (!key) continue;
    if (personaNames.some((p) => namesCorrespond(p, cand.name))) continue;
    if (chars.some((c) => c.key === key || namesCorrespond(c.name, cand.name))) continue;
    if ((memory.persona ?? []).some((c) => namesCorrespond(c.name, cand.name))) continue;
    if (existingNames().some((n) => normalizeMemoryKey(n) === key)) continue;
    const details: string[] = [];
    if (cand.stage) details.push(`Dans la scène : ${cand.stage}.`);
    if (cand.sample) details.push(`Réplique : ${cand.sample}`);
    const item: SimulationMemoryItem = emptyMemoryItem({
      name: cand.name,
      key,
      summary: cand.stage ? cand.stage : '',
      extraInfo: details.join('\n') || undefined,
      characterCategory: 'anecdotiques',
      isNew: true,
      aiNew: true,
    });
    chars.push(item);
    created.push(item.name);
  }
  if (!created.length) return { memory, created };
  return { memory: { ...memory, characters: chars }, created };
}
