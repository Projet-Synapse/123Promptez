// roleplayProofread — relecture / mise au propre d'une réponse de roleplay.
//
// En roleplay, l'IA écrit d'abord un brouillon, puis le relit dans un second
// appel au même modèle (consigne « Relecture et mise au propre », bloc
// « Règles de l'IA » modifiable). L'appli n'affiche la réponse qu'une fois la
// relecture terminée. Ce module contient la partie PURE : préparation du
// brouillon envoyé, nettoyage de la réponse de relecture et garde-fous qui
// décident si la version relue remplace le brouillon. L'appel au modèle est
// dans chat.tsx (sendChatMessage avec l'option isolated).
//
// Garde-fous : si la relecture échoue, est vide ou suspecte (beaucoup plus
// courte ou plus longue que le brouillon, marqueurs techniques perdus,
// modifiés, ajoutés ou déplacés), on garde le brouillon nettoyé comme avant.

import { extractThinkingFromText } from '@/services/thinkingParser';
import { cleanModelReply } from '@/services/historyMarker';

/**
 * Marqueurs techniques lus par l'interface : balises [/…] (narration,
 * personnage, commandes de scène), <<<narr>>> / <<<char:…>>>, [CHOIX:…],
 * [FIN:…], [TEMPS:…], [x:task-…].
 */
const TECHNICAL_MARKER_RE = new RegExp(
  [
    String.raw`\[\s*\/[^\]\n]{1,240}\]`,
    String.raw`<<<\s*(?:narr|char)[^>]*>>>`,
    String.raw`\[\s*(?:CHOIX|FIN|TEMPS)\s*:[^\]\n]*\]`,
    String.raw`\[x:task-[a-zA-Z0-9-]+\]`,
  ].join('|'),
  'gi',
);

/** Marqueurs techniques d'un texte, dans l'ordre (espaces internes normalisés). */
export function technicalMarkers(text: string): string[] {
  return [...String(text ?? '').matchAll(TECHNICAL_MARKER_RE)].map((m) => m[0].replace(/\s+/g, ' ').trim());
}

export interface ProofreadContext {
  /** Nom de la langue de la narration choisie (ex. « français ») */
  narrationLanguage?: string;
  /** Nom du personnage joué par la joueuse */
  personaName?: string;
}

/** Consigne système (bloc éditable) + données factuelles du roleplay. */
export function buildProofreadSystem(instruction: string, ctx: ProofreadContext = {}): string {
  const lines = [String(instruction ?? '').trim()];
  const facts: string[] = [];
  if (ctx.narrationLanguage?.trim()) facts.push('Langue de la narration : ' + ctx.narrationLanguage.trim());
  if (ctx.personaName?.trim()) facts.push('Personnage de la joueuse : ' + ctx.personaName.trim());
  if (facts.length) lines.push(facts.join('\n'));
  return lines.filter(Boolean).join('\n\n');
}

/** Message utilisateur de la relecture : le brouillon, délimité. */
export function buildProofreadUser(draft: string): string {
  return '<<<BROUILLON>>>\n' + String(draft ?? '').trim() + '\n<<<FIN_BROUILLON>>>';
}

/** Retire l'emballage éventuel de la réponse de relecture (raisonnement balisé, délimiteurs, bloc de code, étiquette). */
export function cleanProofreadOutput(raw: string): string {
  let s = extractThinkingFromText(String(raw ?? '')).content;
  s = cleanModelReply(s).text.trim();
  const fenced = s.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  if (fenced) s = fenced[1].trim();
  const between = s.match(/<<<\s*BROUILLON\s*>>>([\s\S]*?)<<<\s*FIN_BROUILLON\s*>>>/i);
  if (between) s = between[1].trim();
  s = s.replace(/<<<\s*(?:FIN_)?BROUILLON\s*>>>/gi, '').trim();
  // Étiquette seule sur la première ligne (« Version corrigée : », « Texte mis au propre : »…)
  s = s.replace(/^(?:voici\s+)?(?:la\s+|le\s+)?(?:version|texte|brouillon|réponse)\s+(?:mise?\s+au\s+propre|corrigée?|relue?)\s*:\s*\n+/i, '').trim();
  return s;
}

export type ProofreadDecision =
  | { use: 'proofread'; text: string }
  | { use: 'draft'; text: string; reason: string };

/** Seuils des garde-fous de longueur (rapport relu / brouillon). */
export const PROOFREAD_MIN_RATIO = 0.3;
export const PROOFREAD_MAX_RATIO = 1.35;
/** Au-delà, un texte relu plus long que le brouillon de plus de 400 caractères est suspect. */
export const PROOFREAD_MAX_EXTRA_CHARS = 400;

/**
 * Choisit entre le brouillon et la version relue. `raw` = réponse brute du
 * second appel (null si l'appel a échoué).
 */
export function chooseProofreadResult(draft: string, raw: string | null | undefined): ProofreadDecision {
  const keep = (reason: string): ProofreadDecision => ({ use: 'draft', text: draft, reason });
  if (raw === null || raw === undefined) return keep('relecture en échec');
  const text = cleanProofreadOutput(raw);
  if (!text) return keep('relecture vide');
  const d = draft.trim().length;
  const p = text.length;
  if (d > 0 && p < d * PROOFREAD_MIN_RATIO) return keep('relecture beaucoup plus courte que le brouillon');
  if (p > d * PROOFREAD_MAX_RATIO && p > d + PROOFREAD_MAX_EXTRA_CHARS) return keep('relecture beaucoup plus longue que le brouillon');
  const dm = technicalMarkers(draft);
  const pm = technicalMarkers(text);
  if (dm.length !== pm.length || dm.some((m, i) => m.toLowerCase() !== pm[i].toLowerCase())) {
    return keep('marqueurs techniques modifiés ou perdus');
  }
  return { use: 'proofread', text };
}
