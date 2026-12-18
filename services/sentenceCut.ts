// sentenceCut — coupe un texte en FIN DE PHRASE, jamais au milieu d'un mot.
//
// Sert à deux endroits du roleplay :
//   • réponse du modèle interrompue (marqueur d'historique imité, flux coupé) ;
//   • réponse qui dépasse nettement la limite de caractères réglée par
//     l'utilisatrice : on garde le début, jusqu'à la dernière phrase complète.
//
// Module PUR (aucun import React Native) : testé par vitest.

/** Fin de phrase : ponctuation forte, suivie d'éventuels guillemets / italique fermants. */
const SENTENCE_END = /[.!?…]["»”’)\]*_]*(?=\s|$)/g;
const ENDS_CLEAN = /[.!?…]["»”’)\]*_]*\s*$/;
/** En-tête de bloc roleplay resté seul en fin de texte (<<<narr>>>, <<<char:Nom>>>). */
const DANGLING_HEADER = /(?:\n|^)[ \t]*(?:<<<\s*(?:narr|char[^>]*)>>>|\[\s*\/\s*(?:narration|personnages?)\b[^\]\n]*\]?|\[\s*\/?)[ \t]*$/i;

/** Ferme ce qu'une coupe a laissé ouvert : italique *…*, gras **…**, « … », "…". */
export function closeOpenFormatting(text: string): string {
  let out = text;
  const withoutBold = out.replace(/\*\*/g, '');
  const stars = (withoutBold.match(/\*/g) ?? []).length;
  const boldCount = (out.match(/\*\*/g) ?? []).length;
  if (stars % 2 === 1) out += '*';
  if (boldCount % 2 === 1) out += '**';
  const opens = (out.match(/«/g) ?? []).length;
  const closes = (out.match(/»/g) ?? []).length;
  if (opens > closes) out += '»';
  const plain = (out.match(/"/g) ?? []).length;
  if (plain % 2 === 1) out += '"';
  return out;
}

export interface CutResult {
  text: string;
  /** Vrai si du texte a été retiré. */
  cut: boolean;
}

/**
 * Garde au plus `max` caractères (si fourni) et termine sur une phrase complète.
 * - Texte qui tient déjà et finit proprement : renvoyé tel quel.
 * - Sinon : recule jusqu'à la dernière fin de phrase ; sans fin de phrase
 *   utilisable, recule jusqu'au dernier espace (jamais au milieu d'un mot).
 * - `ellipsis` ajoute un unique « … » discret quand du texte a été retiré.
 */
export function cutAtSentenceEnd(text: string, opts: { max?: number; ellipsis?: boolean } = {}): CutResult {
  const source = String(text ?? '').replace(/\s+$/, '');
  const max = opts.max && opts.max > 0 ? Math.floor(opts.max) : Infinity;
  const overflow = source.length > max;
  if (!overflow && ENDS_CLEAN.test(source)) return { text: source, cut: false };

  const candidate = overflow ? source.slice(0, max) : source;
  // Si la coupe tombe pile avant une fin de phrase, on la garde.
  const fits = overflow && ENDS_CLEAN.test(candidate) && /\s/.test(source[max] ?? ' ');
  let end = -1;
  if (fits) {
    end = candidate.length;
  } else {
    for (const m of candidate.matchAll(SENTENCE_END)) end = (m.index ?? 0) + m[0].length;
  }
  let result: string;
  if (end >= Math.min(8, candidate.length) && end > 0) {
    result = candidate.slice(0, end);
  } else {
    // Aucune phrase complète : on s'arrête au dernier espace, hors mot entamé.
    const sp = candidate.search(/\s\S*$/);
    result = (sp > 0 ? candidate.slice(0, sp) : candidate).replace(/[\s,;:–—-]+$/, '');
  }
  result = result.replace(DANGLING_HEADER, '').replace(/\s+$/, '');
  result = closeOpenFormatting(result);
  const cut = result.length < source.length || overflow;
  if (cut && opts.ellipsis && !/…$/.test(result)) result += '…';
  return { text: result, cut };
}
