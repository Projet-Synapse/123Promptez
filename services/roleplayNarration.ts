import { normalizeLifeStatus } from '@/types/simulationMemory';
// roleplayNarration — lot 1 du mode « maître du jeu » (docs/rp-maitre-du-jeu.md).
//
// 1. Règles fixes du narrateur + techniques d'écriture, sans exemple (bloc stable).
// 2. Garde-fou « version propre à cette fiche » : pour chaque PNJ présent, un
//    résumé condensé + « ce que ce personnage n'est PAS » + répliques modèles,
//    réinjectés à chaque tour dans le bloc volatile (juste avant la réponse).
// 3. Détection d'une scène tendue : pas de saut de temps [TEMPS:+…] à ce moment.
//
// Module pur (aucune dépendance React / réseau) : mêmes entrées, même sortie,
// quel que soit le moteur (Ollama local, xAI, etc.).
import { defaultRules, type RuleRender } from '@/services/roleplayRules';
import { aliasList, normalizeMemoryKey, type SimulationMemoryItem } from '@/types/simulationMemory';

/** Longueurs maximales (petit modèle local : le contexte est court). */
export const GUARD_LIMITS = {
  /** PNJ rappelés par tour */
  maxCharacters: 3,
  /** Traits clés, en caractères */
  coreTraits: 360,
  /** « N'est PAS », en caractères */
  notThis: 260,
  /** Répliques modèles retenues et longueur de chacune */
  sampleLines: 2,
  /** Langue parlée (fiche), en caractères */
  spokenLanguage: 60,
  sampleLineChars: 200,
  /** Nombre de messages récents scrutés pour savoir qui est présent */
  recentMessages: 6,
} as const;

// ── 1. Règles fixes du narrateur ──────────────────────────────────────────

/** Rappel court, répété dans le bloc volatile à chaque tour. */
export const NARRATION_REMINDER = defaultRules('narrationReminder').split('\n').slice(1).join('\n');

/**
 * Règles fixes du narrateur + techniques d’écriture (bloc stable).
 *
 * Principe : apprendre au modèle COMMENT écrire (outils, principes), jamais QUOI
 * dire. Aucun exemple de scène, de réplique ou de situation : un petit modèle
 * recopie un exemple au lieu d’appliquer une règle (constaté en 1.7.18 : la
 * réplique de l’ancien exemple ressortait presque mot pour mot, en
 * contradiction avec la scène de la joueuse). Un test vérifie que ce bloc ne
 * contient aucune réplique d’exemple.
 */
export function buildNarrationRules(rules: RuleRender = defaultRules): string {
  return `${[rules('narrationCore'), rules('ending'), rules('dialogueFormat'), rules('playerConventions'), rules('tone'), rules('continuity'), rules('deadCharacters')].join('\n')}\n\n${rules('techniques')}`;
}

/** Textes par défaut (sans surcharge) — voir services/roleplayRules.ts. */
export const NARRATION_RULES = buildNarrationRules();

// ── Langue : narration dans la langue de l’appli, répliques dans la langue
// d’origine de chaque personnage (règle de la joueuse). ───────────────────

const LANGUAGE_NAMES: Record<string, string> = {
  fr: 'français', en: 'anglais', es: 'espagnol', de: 'allemand', it: 'italien',
  pt: 'portugais', zh: 'chinois', ja: 'japonais', ar: 'arabe',
};

/** Nom (en français) de la langue de l’appli ; « français » par défaut. */
export function narrationLanguageName(code?: string | null): string {
  return LANGUAGE_NAMES[String(code ?? '').toLowerCase()] ?? LANGUAGE_NAMES.fr;
}

/** Règle de langue du bloc stable (remplace la consigne « réponds toujours en … » en roleplay). */
export function buildLanguageRule(code?: string | null, rules: RuleRender = defaultRules): string {
  return rules('language', { langue: narrationLanguageName(code) });
}

/** Rappel court de la règle de langue (bloc volatile). */
export function buildLanguageReminder(code?: string | null, rules: RuleRender = defaultRules): string {
  return rules('languageReminder', { langue: narrationLanguageName(code) });
}

// ── 2. Garde-fou « version propre à cette fiche » ─────────────────────────

type GuardSource = Pick<
  SimulationMemoryItem,
  'id' | 'name' | 'key' | 'aliases' | 'age' | 'personality' | 'coreTraits' | 'notThis' | 'sampleLines' | 'spokenLanguage' | 'nationality' | 'status' | 'isPlayerPersona' | 'characterCategory' | 'pinned'
>;

/** Coupe proprement : fin de phrase si possible, sinon fin de mot + « … ». */
export function clip(text: string, max: number): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('; '));
  if (sentence >= max * 0.5) return cut.slice(0, sentence + 1).trim();
  const word = cut.lastIndexOf(' ');
  return `${(word > max * 0.5 ? cut.slice(0, word) : cut).replace(/[,;:\s]+$/, '')}…`;
}

/** Résumé condensé d'une fiche : traits clés saisis, sinon extrait de la personnalité. */
export function condensedTraits(c: GuardSource): string {
  const manual = clip(c.coreTraits ?? '', GUARD_LIMITS.coreTraits);
  const base = manual || clip(c.personality ?? '', GUARD_LIMITS.coreTraits);
  const ageNum = String(c.age ?? '').match(/\d+/)?.[0];
  const age = ageNum ? `${ageNum} ans` : '';
  if (age && base && !new RegExp(`\\b${ageNum}\\s*ans\\b`, 'i').test(base)) return `${age}. ${base}`;
  return base || age;
}

/** Répliques modèles : 1 par ligne dans la fiche, 2 retenues, sans guillemets. */
export function parseSampleLines(raw?: string): string[] {
  return String(raw ?? '')
    .split('\n')
    .map((l) => l.trim().replace(/^[-•*]\s*/, '').replace(/^[«"“]\s*/, '').replace(/\s*[»"”]$/, '').trim())
    .filter(Boolean)
    .slice(0, GUARD_LIMITS.sampleLines)
    .map((l) => clip(l, GUARD_LIMITS.sampleLineChars));
}

const nameTokens = (name: string): string[] =>
  normalizeMemoryKey(name).split(' ').filter((t) => t.length >= 4);

/** true si le nom du PNJ (nom complet ou un mot de 4+ lettres) apparaît dans le texte normalisé. */
function isMentioned(c: GuardSource, haystack: string): boolean {
  const key = c.key || normalizeMemoryKey(c.name);
  if (!key) return false;
  const padded = ` ${haystack} `;
  if (padded.includes(` ${key} `)) return true;
  if (aliasList(c).some((a) => { const k = normalizeMemoryKey(a); return !!k && padded.includes(` ${k} `); })) return true;
  return nameTokens(c.name).some((t) => padded.includes(` ${t} `));
}

/**
 * PNJ « présents » : cités dans les derniers messages (le plus récemment cité
 * d'abord). Sans aucune citation (début de partie), on retombe sur les PNJ qui
 * ont un garde-fou saisi, pour qu'il serve dès le premier tour.
 */
export function selectPresentCharacters<T extends GuardSource>(
  characters: T[],
  recentTexts: string[],
  max: number = GUARD_LIMITS.maxCharacters,
  presentNames: string[] = [],
): T[] {
  const npcs = characters.filter((c) => !c.isPlayerPersona && c.name?.trim());
  // Présents suivis par l'application (commandes /entre, /sort) : en tête, dans leur ordre.
  const present: T[] = [];
  for (const n of presentNames) {
    const k = normalizeMemoryKey(n);
    const c = npcs.find((x) => !present.includes(x) && (normalizeMemoryKey(x.name) === k || isMentioned(x, k)));
    if (c) present.push(c);
  }
  if (present.length) {
    const texts = recentTexts.slice(-GUARD_LIMITS.recentMessages).map((t) => normalizeMemoryKey(t));
    const mentioned = selectPresentCharacters(npcs.filter((c) => !present.includes(c)), recentTexts, max)
      .filter((c) => texts.some((t) => isMentioned(c, t)));
    return [...present, ...mentioned].slice(0, max);
  }
  const texts = recentTexts.slice(-GUARD_LIMITS.recentMessages).map((t) => normalizeMemoryKey(t));
  const scored: { c: T; recency: number }[] = [];
  for (const c of npcs) {
    let recency = -1;
    texts.forEach((t, i) => { if (isMentioned(c, t)) recency = i; });
    if (recency >= 0) scored.push({ c, recency });
  }
  if (scored.length > 0) {
    return scored
      .sort((a, b) => b.recency - a.recency || Number(b.c.characterCategory === 'principal') - Number(a.c.characterCategory === 'principal'))
      .slice(0, max)
      .map((s) => s.c);
  }
  return npcs.filter((c) => c.notThis?.trim() || c.coreTraits?.trim() || c.sampleLines?.trim() || c.spokenLanguage?.trim() || c.nationality?.trim()).slice(0, Math.min(2, max));
}

/**
 * Bloc volatile : rappel de narration + fiche condensée des PNJ présents.
 * Toujours non vide : le rappel de narration est répété à chaque tour.
 */
export function buildCharacterGuardBlock(characters: GuardSource[], recentTexts: string[], rules: RuleRender = defaultRules, presentNames: string[] = []): string {
  const lines: string[] = [];
  for (const c of selectPresentCharacters(characters, recentTexts, GUARD_LIMITS.maxCharacters, presentNames)) {
    const traits = condensedTraits(c);
    const not = clip(c.notThis ?? '', GUARD_LIMITS.notThis).replace(/[.\s]+$/, '');
    const samples = parseSampleLines(c.sampleLines);
    const spoken = clip(c.spokenLanguage ?? '', GUARD_LIMITS.spokenLanguage).replace(/[.\s]+$/, '');
    const nationality = clip(c.nationality ?? '', 80).replace(/[.\s]+$/, '');
    if (!traits && !not && samples.length === 0 && !spoken && !nationality) continue;
    lines.push(`- ${c.name.trim()}${traits ? ` — ${traits}` : ''}`);
    if (spoken) lines.push(`  ${rules('guardLanguage', { langue_parlee: spoken })}`);
    if (nationality) lines.push(`  Nationalité et origines : ${nationality}`);
    if (normalizeLifeStatus(c.status) === 'mort') lines.push('  Statut : mort');
    if (not) lines.push(`  ${rules('guardNotThis', { pas_ca: not })}`);
    if (samples.length) lines.push(`  ${rules('guardSamples', { repliques: samples.map((s) => `« ${s} »`).join(' ; ') })}`);
  }
  const out = [rules('narrationReminder')];
  if (lines.length) out.push(rules('guardIntro'), ...lines);
  return out.join('\n');
}

// ── 2 bis. Rappel de scène ─────────────────────────────────────────────────

export const SCENE_RECALL_LIMITS = {
  /** Champ « Scène en cours » saisi par la joueuse, en caractères */
  scene: 700,
  /** Repli : fin de l'introduction, en caractères (une intro courte passe en entier) */
  introTail: 900,
  /** Le repli sur l'introduction ne vaut qu'en début de partie (messages) */
  introMaxMessages: 8,
} as const;

/** Principe de cohérence des connaissances (une règle, pas une scène). */
export const KNOWLEDGE_RULE = defaultRules('knowledge');

/** Dernières phrases d'un texte, dans la limite de max caractères. */
export function textTail(text: string, max: number): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const parts = t.match(/[^.!?…]+[.!?…]+["»”]?\s*|[^.!?…]+$/g) ?? [t];
  let out = '';
  for (let i = parts.length - 1; i >= 0; i--) {
    const next = parts[i] + out;
    if (next.trim().length > max) break;
    out = next;
  }
  return out.trim() || clip(t.slice(-max), max);
}

/**
 * Rappel de scène, placé en fin de prompt : la situation en cours (saisie par
 * la joueuse ; à défaut, en début de partie, la fin de l'introduction) et le
 * principe de cohérence des connaissances. Vide si aucune situation connue.
 */
export function buildSceneRecallBlock(opts: {
  currentScene?: string;
  introduction?: string;
  /** Nombre de messages de la partie (y compris celui de ce tour) */
  messageCount: number;
}, rules: RuleRender = defaultRules): string {
  const scene = clip(opts.currentScene ?? '', SCENE_RECALL_LIMITS.scene);
  let line = '';
  if (scene) {
    line = rules('sceneLine', { scene });
  } else if (opts.introduction?.trim() && opts.messageCount <= SCENE_RECALL_LIMITS.introMaxMessages) {
    line = rules('introLine', { intro: textTail(opts.introduction, SCENE_RECALL_LIMITS.introTail) });
  }
  if (!line) return '';
  return [rules('sceneRecall', { situation: line }), rules('knowledge')].join('\n');
}

// ── 3. Scène tendue : pas de saut de temps ────────────────────────────────

/**
 * Indices de tension (radicaux, sur texte sans accents). Estimation provisoire
 * en attendant la jauge de risque du lot 4. Il en faut au moins 2 différents
 * dans les derniers messages pour éviter les faux positifs.
 */
const TENSION_PATTERNS: RegExp[] = [
  /\bcach(e|ee|er|es|ent|ant|ette)\b|\bse cache\b/,
  /\bfui(r|s|t|te|ent|ir)\b|\benfui/,
  /\bcour(s|ir|t|ez|ent|u)\b|\bcourse\b|\bpoursuit|\bpoursuite\b|\btraqu/,
  /\bdanger/,
  /\bmenac/,
  /\bcri(e|er|s|ent)\b|\bhurl/,
  /\bsang\b|\bensanglant/,
  /\barme\b|\bcouteau\b|\bpistolet\b|\bfusil\b/,
  /\battaqu|\bcombat|\bbagarre\b|\bfrapp/,
  /\bretien[st]? (mon|ton|son|sa) (souffle|respiration)\b|\bretient (son|sa) (souffle|respiration)\b|\bsouffle coupe\b/,
  /\brepere|\bdecouvert (par|en)\b|\bse faire reperer\b/,
  /\bpieg|\bpaniq|\bterreur\b|\bhorreur\b|\bpeur\b/,
  /\bcoeur (bat|cogne|s emballe)/,
  /\bpas de (pas|bruit)\b|\bbruit de pas\b|\bpas qui (approch|resonn)/,
];

const stripAccents = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');

export function isTenseScene(recentTexts: string[], minHits = 2): boolean {
  const text = recentTexts.slice(-3).map(stripAccents).join('\n');
  let hits = 0;
  for (const re of TENSION_PATTERNS) {
    if (re.test(text) && ++hits >= minHits) return true;
  }
  return false;
}

export const TENSE_SCENE_RULE = defaultRules('tenseScene');
