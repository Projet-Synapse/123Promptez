// sceneAutomation — ce que l'application déduit seule d'une réponse de l'IA et
// applique tout de suite (avec indicateur et bouton Annuler). Lot MJ-2.
//
// - Mort d'un personnage affirmée par la narration (services/deathDetection.ts) :
//   statut « mort » écrit dans la fiche. Une fiche modifiée à la main par la joueuse
//   n'est JAMAIS changée : le changement est seulement proposé (bouton « Appliquer »).
//
// Module pur.

import { detectDeaths } from '@/services/deathDetection';
import { diffSim, makeChange, recordChange, type SceneChange } from '@/services/sceneChanges';
import { markAiFields, normalizeLifeStatus } from '@/types/simulationMemory';

type SimLike = { memory?: { characters?: any[] }; sceneLog?: SceneChange[]; world?: { clock?: string } };

export interface AutoChangesResult<T> {
  sim: T;
  changes: SceneChange[];
}

/** Libellé d'indicateur pour une mort détectée. */
export function deathLabel(name: string, suggested: boolean): string {
  return suggested
    ? `${name} semble mort dans le récit — fiche modifiée à la main, non changée`
    : `Statut : mort — ${name} (déduit du récit)`;
}

/** Morts détectées dans une réponse de l'IA → changements enregistrés (et appliqués si possible). */
export function applyDeathDetection<T extends SimLike>(
  sim: T,
  replyText: string,
  opts: { messageId?: string; now?: string } = {},
): AutoChangesResult<T> {
  const chars = (sim.memory?.characters ?? []) as any[];
  const found = detectDeaths(replyText, chars.map((c) => ({
    id: String(c.id), name: String(c.name ?? ''), key: c.key, status: normalizeLifeStatus(c.status),
    isPlayerPersona: c.isPlayerPersona === true,
    aliases: String(c.aliases ?? '').split(',').map((s: string) => s.trim()).filter(Boolean),
  })));
  let next = sim;
  const changes: SceneChange[] = [];
  for (const d of found) {
    const cur = ((next.memory?.characters ?? []) as any[]).find((c) => String(c.id) === d.id);
    if (!cur) continue;
    const suggested = cur.userEdited === true;
    const after = { ...next, memory: { ...(next.memory ?? {}), characters: ((next.memory?.characters ?? []) as any[]).map((c) => (String(c.id) === d.id ? markAiFields({ ...c, status: 'mort' }, ['status']) : c)) } } as T;
    const ops = diffSim(next, after, ['memory.characters']);
    if (!ops.length) continue;
    const change = makeChange({
      ops, label: deathLabel(d.name, suggested), kind: 'mort', source: 'auto',
      state: suggested ? 'suggested' : 'applied', clock: next.world?.clock, messageId: opts.messageId, now: opts.now,
    });
    next = recordChange(next, change);
    changes.push(change);
  }
  return { sim: next, changes };
}
