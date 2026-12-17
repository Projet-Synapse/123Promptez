// Cohérence après la réponse de l'IA (lot MJ-10) : un personnage mort ou sorti de
// la scène qui PARLE est signalé par un indicateur avec un bouton « Régénérer ».
// La bulle n'est jamais masquée ni modifiée : la joueuse décide.
// Module pur.
import { layoutRoleplayBubbles } from '@/services/roleplayBubbles';
import { findCharacter, type ParsedSceneCommand } from '@/services/sceneCommands';
import { namesWithAliases, normalizeLifeStatus, normalizeMemoryKey } from '@/types/simulationMemory';

export interface CoherenceIssue { name: string; kind: 'mort' | 'sorti' }

/**
 * À appeler avec l'état d'AVANT la réponse (avant ses balises et la détection de
 * mort) : un personnage qui meurt pendant la réponse peut parler avant de mourir.
 * Les balises /entre et /vivant de la même réponse lèvent l'alerte pour ce nom.
 */
export function checkReplyCoherence(sim: any, reply: string, aiCommands: ParsedSceneCommand[] = []): CoherenceIssue[] {
  const chars = (sim?.memory?.characters ?? []).filter((c: any) => !c.isPlayerPersona);
  const npcNames = [...(sim?.characters ?? []).map((c: any) => String(c?.name ?? '')), ...namesWithAliases(chars)].filter(Boolean);
  const personaNames = (sim?.personas ?? []).map((p: any) => String(p?.name ?? '')).filter(Boolean);
  const speakers = new Set<string>();
  for (const seg of layoutRoleplayBubbles(String(reply ?? ''), { npcNames, personaNames })) {
    if (seg.kind === 'char' && seg.name?.trim()) speakers.add(seg.name.trim());
  }
  const cleared = (c: any, cmd: string) => aiCommands.some((x) => x.name === cmd && findCharacter(sim, x.args.replace(/\s*r[ée]surrection\s*$/i, ''))?.id === c.id);
  const left = (sim?.liveScene?.left ?? []).map((n: string) => normalizeMemoryKey(n));
  const present = (sim?.liveScene?.present ?? []).map((n: string) => normalizeMemoryKey(n));
  const out: CoherenceIssue[] = [];
  const seen = new Set<string>();
  for (const s of speakers) {
    const c = findCharacter(sim, s);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id);
    if (normalizeLifeStatus(c.status) === 'mort') {
      if (!cleared(c, 'vivant')) out.push({ name: c.name, kind: 'mort' });
      continue;
    }
    const k = normalizeMemoryKey(c.name);
    if (left.includes(k) && !present.includes(k) && !aiCommands.some((x) => x.name === 'entre' && x.args.split(/[,;]/).some((n) => findCharacter(sim, n.trim())?.id === c.id))) {
      out.push({ name: c.name, kind: 'sorti' });
    }
  }
  return out;
}

export function coherenceLine(i: CoherenceIssue): string {
  return i.kind === 'mort'
    ? 'Incohérence possible : ' + i.name + ' parle, mais sa fiche indique « mort ».'
    : 'Incohérence possible : ' + i.name + ' parle, mais a quitté la scène.';
}
