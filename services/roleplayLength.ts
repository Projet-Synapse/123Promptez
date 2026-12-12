// roleplayLength — la limite « Max caractères — chatbot » (Paramètres ▸ Roleplay)
// doit être CONNUE du modèle, pas seulement subie.
//
//   • consigne explicite (nombre de caractères, mots, fourchette visée, obligation
//     de finir ses phrases), dans le prompt stable ET rappelée en fin de prompt ;
//   • max_tokens cohérent avec la limite, avec une marge (jamais un plafond qui
//     coupe en plein mot une réponse qui respectait la consigne) ;
//   • filet de sécurité : une réponse qui dépasse nettement la limite, ou qui
//     s'arrête en plein mot, est coupée en fin de phrase — jamais de marqueur.
//
// Module PUR : testé par vitest.
import { cutAtSentenceEnd } from '@/services/sentenceCut';

/** Caractères par jeton, hypothèse prudente pour du français (réel : ~3 à 4). */
const CHARS_PER_TOKEN = 2.5;
/** Marge sur le plafond de jetons, pour que le modèle finisse sa phrase. */
const TOKEN_MARGIN = 2;
const MIN_TOKENS = 512;
const MAX_TOKENS = 8192;
/** Au-delà de cette fraction de dépassement, l'application coupe en fin de phrase. */
export const OVERSHOOT_TOLERANCE = 1.25;

/** max_tokens à envoyer au modèle pour une limite de `maxChars` caractères. */
export function roleplayMaxTokens(maxChars: number): number {
  if (!Number.isFinite(maxChars) || maxChars <= 0) return MAX_TOKENS;
  return Math.min(MAX_TOKENS, Math.max(MIN_TOKENS, Math.ceil((maxChars / CHARS_PER_TOKEN) * TOKEN_MARGIN)));
}

/** Fourchette à viser : 60 % à 90 % de la limite. */
export function targetRange(maxChars: number): { min: number; max: number; words: number } {
  return {
    min: Math.round(maxChars * 0.6),
    max: Math.round(maxChars * 0.9),
    words: Math.round(maxChars / 6),
  };
}

/** Consigne complète (bloc stable du prompt). */
export function buildLengthRule(maxChars: number): string {
  const r = targetRange(maxChars);
  return [
    '### LIMITE DE LONGUEUR DES RÉPONSES — IMPÉRATIF',
    `Tu disposes de ${maxChars} caractères AU MAXIMUM (espaces compris, soit environ ${r.words} mots) pour CHAQUE réponse. L'application te le garantit : au-delà, ta réponse est coupée.`,
    `Vise entre ${r.min} et ${r.max} caractères. Ne reste pas en dessous de ce qu'exige la scène, mais ne dépasse jamais ${maxChars}.`,
    'Termine TOUJOURS ta dernière phrase (ferme guillemets et italiques) : mieux vaut une réponse plus courte et complète qu\'une réponse coupée. Quand tu approches de la limite, conclus la scène sur une ouverture.',
  ].join('\n');
}

/** Rappel court, placé en toute fin de prompt (ce que le modèle lit juste avant de répondre). */
export function buildLengthReminder(maxChars: number): string {
  const r = targetRange(maxChars);
  return `Rappel de longueur : ${maxChars} caractères maximum pour cette réponse (vise ${r.min}–${r.max}), et termine ta dernière phrase.`;
}

/** Réponse qui s'arrête sur une lettre ou une virgule : coupée en plein élan. */
export function endsMidSentence(text: string): boolean {
  return /[\p{L}\d,;:–-]\**$/u.test(text.trimEnd());
}

export interface LimitResult {
  text: string;
  /** Vrai si l'application a dû couper (ou finir proprement) la réponse. */
  trimmed: boolean;
}

/**
 * Filet de sécurité appliqué à la réponse du modèle :
 *  - dépasse la limite de plus de 25 % → coupée en fin de phrase, sous la limite,
 *    avec au plus un « … » discret ;
 *  - s'arrête en plein mot (flux coupé, max_tokens atteint) → on revient à la
 *    dernière phrase complète ;
 *  - sinon, inchangée : une réponse un peu longue mais complète est conservée.
 */
export function enforceReplyLimit(text: string, maxChars: number): LimitResult {
  const src = String(text ?? '');
  if (!src.trim()) return { text: src, trimmed: false };
  if (Number.isFinite(maxChars) && maxChars > 0 && src.length > maxChars * OVERSHOOT_TOLERANCE) {
    const r = cutAtSentenceEnd(src, { max: maxChars, ellipsis: true });
    return { text: r.text, trimmed: r.cut };
  }
  if (endsMidSentence(src)) {
    const r = cutAtSentenceEnd(src);
    return { text: r.text, trimmed: r.cut };
  }
  return { text: src, trimmed: false };
}
