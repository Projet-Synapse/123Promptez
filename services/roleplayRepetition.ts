// roleplayRepetition — lot 2 du mode « maître du jeu » (docs/rp-maitre-du-jeu.md).
//
// Détecte, côté appli, les tics du modèle :
//  - phrases ou tournures reprises (mot pour mot ou presque) des 3 réponses
//    précédentes ;
//  - clichés de la liste noire de la joueuse.
// L'appli en tire UNE consigne de réécriture (« évite : … »). Module pur : aucune
// dépendance réseau ou React, même comportement pour Ollama et xAI.

/** Réponses précédentes comparées. */
import { defaultRules, type RuleRender } from '@/services/roleplayRules';

export const REPEAT_HISTORY_DEPTH = 3;
/** Taille des n-grammes de mots (une tournure répétée = 6 mots identiques de suite). */
export const REPEAT_NGRAM = 6;
/** Similarité minimale (0-1) pour dire que deux phrases sont « presque » les mêmes. */
export const SENTENCE_SIMILARITY = 0.75;
/** Phrases trop courtes pour être jugées (mots). */
export const SENTENCE_MIN_WORDS = 6;
/** Nombre maximal de tournures citées dans la consigne de réécriture. */
export const MAX_AVOID_ITEMS = 6;

/** Clichés par défaut (modifiables dans Réglages › Roleplay). `*` = 0 à 3 mots quelconques. */
export const DEFAULT_BANNED_PHRASES: string[] = [
  'comme un prédateur',
  'tel un prédateur',
  'tu ne peux pas me fuir pour toujours',
  'tu ne peux pas t’échapper',
  'petite proie',
  'jeu du chat et de la souris',
  'sourire carnassier',
  'un frisson * l’échine',
  'un souffle que * ne savais pas * retenais',
  'tension palpable',
  'chargé d’électricité',
  'le temps semble suspendu',
  'éclat dangereux',
  'd’une voix rauque',
  'ne fait que commencer',
  'plus profond de ton être',
  // Équivalents anglais (personnages qui parlent leur langue d’origine)
  'little mouse',
  'like a predator',
  'predatory smile',
  'cat and mouse',
  'you can’t hide from me',
  'you can’t run forever',
  'come out come out',
  'ready or not',
  'a shiver * spine',
  'a breath * didn’t know * holding',
  'hear your heart',
  'i know you’re here',
  // Version 3 : équivalents français des clichés anglais (narration et PNJ francophones)
  'petite souris',
  'sourire prédateur',
  'tu ne peux pas te cacher',
  'tu ne peux pas fuir',
  'sors de ta cachette',
  'prête ou pas',
  'entendre ton cœur battre',
  'je sais que tu es là',
  'je sais que vous êtes là',
];

/**
 * Version de la liste par défaut. Les profils enregistrés avec une version plus
 * ancienne reçoivent UNE fois les entrées ajoutées depuis (sans écraser leurs
 * retraits ni leurs ajouts) ; ensuite, la liste est entièrement la leur.
 */
export const BANNED_DEFAULTS_VERSION = 3;

/** Entrées ajoutées à la liste par défaut, par version. */
export const BANNED_DEFAULTS_ADDED: Record<number, string[]> = {
  2: DEFAULT_BANNED_PHRASES.slice(DEFAULT_BANNED_PHRASES.indexOf('little mouse'), DEFAULT_BANNED_PHRASES.indexOf('a breath * didn’t know * holding') + 1),
  3: DEFAULT_BANNED_PHRASES.slice(DEFAULT_BANNED_PHRASES.indexOf('hear your heart')),
};

/** Complète une liste enregistrée avec les entrées par défaut apparues après la version fromVersion. */
export function upgradeBannedPhrases(list: string[], fromVersion: number): string[] {
  let out = list;
  for (let v = fromVersion + 1; v <= BANNED_DEFAULTS_VERSION; v++) {
    out = normalizeBannedPhrases([...out, ...(BANNED_DEFAULTS_ADDED[v] ?? [])]);
  }
  return out;
}

/** Réglages de génération en roleplay : température plancher et pénalité de répétition (moteurs locaux). */
export const RP_MIN_TEMPERATURE = 0.85;
export const RP_REPEAT_PENALTY = 1.15;

const MAX_BANNED = 100;
const MAX_BANNED_CHARS = 120;

/** Texte → liste de mots comparables : minuscules, sans accents ni ponctuation. */
export function words(text: string): string[] {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Retire ce qui n'est pas du texte de la scène (marqueurs de format, de temps, de fin, de choix). */
export function stripMarkup(text: string): string {
  return String(text ?? '')
    .replace(/<<<[^>]*>>>/g, '\n')
    .replace(/\[(?:TEMPS|FIN|CHOIX)\s*:[^\]]*\]/gi, ' ')
    .replace(/⟦[^⟧]*⟧/g, ' ')
    .replace(/[*_]/g, ' ');
}

/** Découpe en phrases (fin de phrase ou de ligne). */
export function sentences(text: string): string[] {
  // Sans assertion « lookbehind » (support inégal des moteurs JS mobiles).
  return (stripMarkup(text).match(/[^.!?…\n]+(?:[.!?…]+["»”]?|$)/g) ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
}

// Mots-outils qui ne suffisent pas à faire une « tournure » répétée.
const STOP = new Set(
  'le la les un une des de du et en au aux ce cet cette ces se sa son ses mon ma mes ton ta tes il elle ils elles on nous vous je tu me te lui leur leurs qui que quoi dont ou ne pas plus pour par sur sous dans avec sans comme mais donc car est sont etait etaient fut a ont avait y ça cela ci la est tout tous toute toutes si'.split(' '),
);
const isContent = (w: string) => w.length >= 4 && !STOP.has(w);

/** Une suite de mots est une « tournure » si elle contient au moins 2 mots porteurs de sens. */
const hasSubstance = (gram: string[]) => gram.filter(isContent).length >= 2;

export interface RepetitionIssue {
  kind: 'repeat' | 'banned';
  /** Extrait lisible à citer dans la consigne (« évite : … ») */
  text: string;
}

export interface RepetitionReport {
  issues: RepetitionIssue[];
  /** Nombre de problèmes distincts (sert à comparer deux versions d'une réponse) */
  score: number;
}

function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  A.forEach((w) => { if (B.has(w)) inter++; });
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** Nettoie la liste noire saisie : ligne vide, doublon, trop long, trop de lignes. */
export function normalizeBannedPhrases(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split('\n') : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const p = String(item ?? '').trim().slice(0, MAX_BANNED_CHARS);
    const key = words(p.replace(/\*/g, ' ')).join(' ');
    if (!p || !key || seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= MAX_BANNED) break;
  }
  return out;
}

/** Une entrée de la liste noire → expression régulière sur texte normalisé (mots séparés par un espace). */
function bannedRegex(phrase: string): RegExp | null {
  const parts = phrase.split('*').map((p) => words(p).join(' ')).filter(Boolean);
  if (parts.length === 0) return null;
  const esc = parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?:^| )${esc.join('(?: [a-z0-9]+){0,3} ')}(?: |$)`);
}

/** Entrées de la liste noire présentes dans le texte. */
export function findBannedPhrases(text: string, banned: string[]): string[] {
  const hay = words(stripMarkup(text)).join(' ');
  if (!hay) return [];
  const hits: string[] = [];
  for (const phrase of banned) {
    const re = bannedRegex(phrase);
    if (re && re.test(hay)) hits.push(phrase.trim());
  }
  return hits;
}

/**
 * Compare `response` aux réponses précédentes (les plus récentes d'abord ou
 * non : l'ordre est sans importance) et à la liste noire.
 */
export function analyzeRepetition(
  response: string,
  previousResponses: string[],
  banned: string[] = [],
): RepetitionReport {
  const issues: RepetitionIssue[] = [];
  const prev = previousResponses.slice(-REPEAT_HISTORY_DEPTH).map(stripMarkup).filter((t) => t.trim());

  // 1. Tournures reprises (n-grammes de mots)
  const prevGrams = new Set<string>();
  for (const p of prev) {
    const w = words(p);
    for (let i = 0; i + REPEAT_NGRAM <= w.length; i++) {
      const g = w.slice(i, i + REPEAT_NGRAM);
      if (hasSubstance(g)) prevGrams.add(g.join(' '));
    }
  }
  const sentenceList = sentences(response);
  const flagged = new Set<number>();
  sentenceList.forEach((s, idx) => {
    const w = words(s);
    for (let i = 0; i + REPEAT_NGRAM <= w.length; i++) {
      if (prevGrams.has(w.slice(i, i + REPEAT_NGRAM).join(' '))) { flagged.add(idx); break; }
    }
  });

  // 2. Phrases presque identiques à une phrase précédente
  const prevSentences = prev.flatMap(sentences).map(words).filter((w) => w.length >= SENTENCE_MIN_WORDS);
  sentenceList.forEach((s, idx) => {
    if (flagged.has(idx)) return;
    const w = words(s);
    if (w.length < SENTENCE_MIN_WORDS) return;
    if (prevSentences.some((p) => jaccard(w, p) >= SENTENCE_SIMILARITY)) flagged.add(idx);
  });
  flagged.forEach((idx) => {
    const s = sentenceList[idx];
    issues.push({ kind: 'repeat', text: s.length > 90 ? `${s.slice(0, 87).trim()}…` : s });
  });

  // 3. Clichés de la liste noire
  for (const hit of findBannedPhrases(response, banned)) {
    issues.push({ kind: 'banned', text: hit });
  }
  return { issues, score: issues.length };
}

/**
 * Consigne ajoutée au tour de réécriture.
 * Ne cite JAMAIS les tournures repérées : les nommer les remettrait en tête du
 * modèle (effet « éléphant rose »). On guide uniquement par du positif.
 */
export function buildAvoidInstruction(report: RepetitionReport, rules: RuleRender = defaultRules): string {
  const hasRepeat = report.issues.some((i) => i.kind === 'repeat');
  const hasBanned = report.issues.some((i) => i.kind === 'banned');
  const why = hasRepeat && hasBanned
    ? 'Ta réponse précédente reprenait ses propres formulations et des images trop attendues.'
    : hasRepeat
      ? 'Ta réponse précédente reprenait ses propres formulations.'
      : 'Ta réponse précédente utilisait des images trop attendues.';
  return rules('rewrite', { raison: why });
}

/** Règle de choix entre la réponse initiale et la réécriture : jamais pire que l'initiale. */
export function pickBetter(first: string, second: string, firstReport: RepetitionReport, secondReport: RepetitionReport): string {
  if (!second.trim()) return first;
  return secondReport.score < firstReport.score ? second : first;
}
