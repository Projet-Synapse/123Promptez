// historyMarker — le marqueur « [… N car. tronqués dans l'historique] ».
//
// Ce marqueur n'est PAS produit par l'application : on l'a vu apparaître à la
// fin de réponses de modèles servis par Open WebUI (« Murphy », « rig latest »).
// Quand un serveur ou un filtre raccourcit les anciens messages avec ce
// marqueur, le modèle le prend pour un format à reproduire : il écrit quelques
// mots, s'arrête, puis recopie le marqueur (avec un nombre inventé). Le message
// affiché et enregistré est alors coupé net, et le marqueur reste dans
// l'historique : les réponses suivantes l'imitent encore plus.
//
// Défenses de l'application :
//   1. jamais de marqueur dans l'historique envoyé au modèle (`stripHistoryMarkers`) ;
//   2. jamais de marqueur dans ce qui est affiché, copié ou enregistré (`cleanModelReply`) ;
//   3. une consigne explicite (`NO_MARKER_RULE`) pour que le modèle ne l'imite pas.
//
// Module PUR : testé par vitest.
import { cutAtSentenceEnd } from '@/services/sentenceCut';

/**
 * « [... 1638 car. tronques dans l'historique] » et variantes : points ou « … »,
 * « car. » / « caractères » / « chars », « tronqué(e)(s) » avec ou sans accent,
 * texte libre court avant le crochet fermant.
 */
const MARKER_SRC = String.raw`\[\s*(?:\.{2,}|…)?\s*\d[\d\s.,\u00a0\u202f]*\s*(?:car(?:act[eè]res?)?\.?|chars?\.?)\s*tronqu[a-zéèê]*[^\]\n]{0,60}\]`;
/** Marqueur encore en train de s'écrire (flux), ou fermé de travers, en toute fin de texte. */
const PARTIAL_SRC = String.raw`\[\s*(?:\.{2,}|…)\s*\d[^\]\n]{0,70}$`;

export function containsHistoryMarker(text: string): boolean {
  return new RegExp(MARKER_SRC, 'i').test(text) || new RegExp(PARTIAL_SRC, 'i').test(text);
}

/** Retire tout marqueur (complet ou en cours d'écriture) ; ne touche à rien d'autre. */
export function stripHistoryMarkers(text: string): string {
  const s = String(text ?? '');
  if (!s.includes('[')) return s;
  return s
    .replace(new RegExp(`[ \\t]*${MARKER_SRC}`, 'gi'), '')
    .replace(new RegExp(`[ \\t]*${PARTIAL_SRC}`, 'i'), '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

export interface CleanedReply {
  text: string;
  /** Le modèle avait écrit (ou imité) le marqueur : sa réponse était donc coupée. */
  hadMarker: boolean;
}

/**
 * Nettoie une réponse du modèle. Si elle contenait le marqueur, elle s'arrêtait
 * au milieu d'une phrase (« … est *enorm ») : on revient à la dernière phrase
 * complète, sans mot coupé ni italique resté ouvert.
 */
export function cleanModelReply(text: string): CleanedReply {
  const hadMarker = containsHistoryMarker(String(text ?? ''));
  if (!hadMarker) return { text: String(text ?? ''), hadMarker: false };
  return { text: cutAtSentenceEnd(stripHistoryMarkers(text)).text, hadMarker: true };
}

/** Historique envoyé au modèle : sans marqueur ; un message devenu vide disparaît. */
export function sanitizeHistory<T extends { content: string }>(history: T[]): T[] {
  const out: T[] = [];
  for (const m of history) {
    if (typeof m.content !== 'string' || !containsHistoryMarker(m.content)) { out.push(m); continue; }
    const content = stripHistoryMarkers(m.content);
    if (content.trim()) out.push({ ...m, content });
  }
  return out;
}

/** Consigne à donner au modèle (stable ET rappelée en fin de prompt). */
export const NO_MARKER_RULE =
  'Écris toujours ta réponse COMPLÈTE, jusqu’à une vraie fin de phrase. N’écris JAMAIS de marqueur du type « [… N car. tronqués dans l’historique] » : si d’anciens messages te paraissent abrégés, c’est un artefact du serveur, pas un format à reproduire.';

/** Note ajoutée à la relance automatique quand la 1re réponse s'est coupée sur le marqueur. */
export const RETRY_AFTER_MARKER_NOTE =
  'Ta réponse précédente s’est interrompue sur un marqueur « tronqués dans l’historique ». Recommence-la en entier, sans aucun marqueur ni crochet de ce genre, en terminant tes phrases.';
