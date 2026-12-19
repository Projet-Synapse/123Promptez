// Message de bienvenue (« intro » affichée en tête de la conversation de roleplay).
//
// Le texte vit dans la fiche du monde (simulation.world.welcomeMessage) ; la
// conversation n'en garde qu'une COPIE, ajoutée comme premier message de l'IA.
// Ces fonctions pures recalent cette copie sur la dernière version sauvegardée :
// - après une réinitialisation du RP (conversation vidée, indicateurs ⟦SYSTÈME⟧
//   arrivés entre-temps compris) ;
// - quand le bienvenue est modifié alors que la partie n'a pas encore commencé
//   (seul le bienvenue d'origine est présent, aucun message de la joueuse).
// Module pur.

import { isSystemIndicator } from './systemIndicators';

export interface WelcomeMsgLike {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp?: Date;
}

const isMarker = (content: unknown) => {
  const c = String(content ?? '');
  return isSystemIndicator(c) || c.startsWith('⟦TEMPS⟧');
};

/** Messages « du récit » (hors indicateurs ⟦SYSTÈME⟧ / marqueurs ⟦TEMPS⟧). */
export function storyMessages<T extends { content?: unknown }>(messages: T[]): T[] {
  return (messages ?? []).filter((m) => !isMarker(m.content));
}

/** La partie n'a pas encore commencé : aucun message du récit. */
export function isStoryEmpty(messages: { content?: unknown }[]): boolean {
  return storyMessages(messages).length === 0;
}

let seq = 0;
export function makeWelcomeId(): string {
  seq = (seq + 1) % 100000;
  return `msg-${Date.now()}-w${seq}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Recale le message de bienvenue de la conversation sur nextWelcome (dernière
 * version sauvegardée). Renvoie null si rien ne change.
 * - Récit vide : le bienvenue est inséré en tête (avant d'éventuels indicateurs).
 * - Récit = uniquement l'ancien bienvenue (prevWelcome) : son texte est remplacé.
 * - Partie commencée (message de la joueuse ou autre réponse) : on ne touche à rien.
 */
export function syncWelcomeMessage<T extends WelcomeMsgLike>(
  messages: T[],
  prevWelcome: string | undefined,
  nextWelcome: string | undefined,
  makeId: () => string = makeWelcomeId,
): T[] | null {
  const next = String(nextWelcome ?? '').trim();
  const prev = String(prevWelcome ?? '').trim();
  const list = messages ?? [];
  const story = storyMessages(list);

  if (story.length === 0) {
    if (!next) return null;
    const welcome = { id: makeId(), role: 'assistant', content: next, timestamp: new Date() } as T;
    return [welcome, ...list];
  }

  if (story.length === 1) {
    const only = story[0];
    const isOldWelcome = only.role === 'assistant' && !!prev && String(only.content ?? '').trim() === prev;
    if (!isOldWelcome || prev === next) return null;
    if (!next) return list.filter((m) => m.id !== only.id);
    return list.map((m) => (m.id === only.id ? { ...m, content: next } : m));
  }

  return null;
}
