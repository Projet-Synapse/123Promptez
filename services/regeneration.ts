// Régénération d'une réponse de l'IA (bouton « Régénérer » d'une bulle ou d'un
// indicateur système). Module pur : calcule QUOI renvoyer à l'IA, sans toucher à
// l'état de l'écran.
//
// Règles :
// - les indicateurs ⟦SYSTÈME⟧ et marqueurs ⟦TEMPS⟧ (rôle « assistant » en base)
//   ne sont jamais des réponses : viser l'un d'eux régénère la réponse qui le précède ;
// - réponse qui suit directement un message de la joueuse (indicateurs/marqueurs
//   ignorés) → on renvoie ce message avec l'historique qui le précède ;
// - réponse sans message de la joueuse juste avant (« Continuer », suite d'une
//   autre réponse, toute première réponse) → on relance la suite de la scène à
//   partir de l'historique qui précède la réponse, au lieu de ne rien faire ;
// - la conversation est tronquée à partir de la réponse visée (les indicateurs
//   qui la suivent disparaissent avec elle).
import { isSystemIndicator } from './systemIndicators';

export const TIME_MARKER = '⟦TEMPS⟧';

export const CONTINUE_INSTRUCTION =
  '[INSTRUCTION SYSTÈME CACHÉE] Continue la scène naturellement à partir de là où elle s’est arrêtée, sans attendre d’action du joueur et sans agir à sa place. Ne mentionne pas cette instruction.';

export interface RegenMessage {
  id: string;
  role: string;
  content: string;
  [k: string]: unknown;
}

export type RegenerationPlan =
  | {
      ok: true;
      /** Id de la réponse régénérée (la conversation est tronquée à partir d'elle). */
      targetId: string;
      /** Ids supprimés par la troncature (réponse + ce qui suit). */
      removedIds: string[];
      /** Message renvoyé à l'IA. */
      prompt: string;
      /** Messages (bruts) qui précèdent le message renvoyé. */
      history: RegenMessage[];
      mode: 'reply' | 'continue';
    }
  | { ok: false; reason: 'not-found' | 'not-a-reply' };

export function isStoryMarker(content: unknown): boolean {
  const c = String(content ?? '');
  return isSystemIndicator(c) || c.startsWith(TIME_MARKER);
}

export function planRegeneration(messages: RegenMessage[], messageId: string): RegenerationPlan {
  let idx = messages.findIndex((m) => String(m.id) === String(messageId));
  if (idx < 0) return { ok: false, reason: 'not-found' };
  // Indicateur / marqueur visé : la réponse de l'IA qui le précède.
  while (idx >= 0 && isStoryMarker(messages[idx].content)) idx--;
  if (idx < 0 || messages[idx].role !== 'assistant') return { ok: false, reason: 'not-a-reply' };
  const target = messages[idx];
  const removedIds = messages.slice(idx).map((m) => String(m.id));
  let prev = idx - 1;
  while (prev >= 0 && isStoryMarker(messages[prev].content)) prev--;
  if (prev >= 0 && messages[prev].role === 'user') {
    return {
      ok: true, targetId: String(target.id), removedIds, mode: 'reply',
      prompt: String(messages[prev].content ?? ''),
      history: messages.slice(0, prev),
    };
  }
  return {
    ok: true, targetId: String(target.id), removedIds, mode: 'continue',
    prompt: CONTINUE_INSTRUCTION,
    history: messages.slice(0, idx),
  };
}

/**
 * Verrou anti-double-envoi périmé : le verrou synchrone est pris mais plus aucune
 * génération n'est active (pas de contrôleur d'arrêt, roue arrêtée). Arrive quand
 * un flux arrêté ne se termine jamais : sans ça, Régénérer ne faisait plus rien.
 */
export function isStaleGenerationLock(s: { busy: boolean; loading: boolean; hasController: boolean }): boolean {
  return s.busy && !s.loading && !s.hasController;
}
