// roleplayNarration — lot 1 du mode « maître du jeu » (docs/rp-maitre-du-jeu.md).
//
// 1. Règles fixes du narrateur + un court exemple (bloc stable).
// 2. Garde-fou « version propre à cette fiche » : pour chaque PNJ présent, un
//    résumé condensé + « ce que ce personnage n'est PAS » + répliques modèles,
//    réinjectés à chaque tour dans le bloc volatile (juste avant la réponse).
// 3. Détection d'une scène tendue : pas de saut de temps [TEMPS:+…] à ce moment.
//
// Module pur (aucune dépendance React / réseau) : mêmes entrées, même sortie,
// quel que soit le moteur (Ollama local, xAI, etc.).
import { normalizeMemoryKey, type SimulationMemoryItem } from '@/types/simulationMemory';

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
  sampleLineChars: 200,
  /** Nombre de messages récents scrutés pour savoir qui est présent */
  recentMessages: 6,
} as const;

// ── 1. Règles fixes du narrateur ──────────────────────────────────────────

/** Rappel court, répété dans le bloc volatile à chaque tour. */
export const NARRATION_REMINDER =
  'Rappel : ne reformule pas le message de la joueuse ; n’écris ni pensée, ni geste, ni parole de son personnage ; fais agir ou parler au moins un PNJ ; ne répète aucune phrase déjà écrite ; termine sur une ouverture.';

export const NARRATION_RULES_AND_EXAMPLE = [
  '### RÈGLES DE NARRATION (fixes)',
  'Valables sauf contradiction avec les « Règles du roleplay » ci-dessus, qui priment.',
  '1. Ne reformule, ne résume et ne recopie JAMAIS le message de la joueuse : pars de ce qu’elle vient de faire et raconte ce qui se passe ENSUITE.',
  '2. N’écris JAMAIS les pensées, les gestes, les paroles ni les choix du persona joueur (même une seule réplique, même « tes mains tremblent »). Tu ne décris que le monde et les PNJ ; son personnage, c’est elle qui l’écrit.',
  '3. À chaque réponse, au moins un PNJ agit OU parle, de façon concrète et propre à sa personnalité. Un PNJ n’est jamais passif ni réduit à un état d’âme.',
  '4. Ne répète aucune phrase ni tournure déjà utilisée dans tes réponses précédentes : trouve un détail, un geste ou un mot nouveau.',
  '5. Termine TOUJOURS sur une ouverture : une menace qui approche, une question posée, un choix ou une décision laissée à la joueuse. Jamais sur une conclusion.',
  '6. Format : les actions et la narration en italique (*comme ceci*) ; les paroles entre « guillemets », attribuées au bon personnage (bloc <<<char:Nom>>>, ou à défaut « Nom : « réplique » »). Alterne actions et répliques par paragraphes courts.',
  'Exemple de bonne réponse (la joueuse vient d’écrire : « Je pose la lanterne par terre et je recule vers l’escalier. »). Le contenu est un exemple de structure : ne le recopie pas.',
  '<<<narr>>>',
  '*La lanterne racle la pierre. Dans le silence du phare, le bruit monte jusqu’au palier.*',
  '<<<char:Mira>>>',
  '*Elle s’arrête, une main sur la rampe, puis penche la tête vers le bas de l’escalier.*',
  '« Il y a quelqu’un ? Je jure que j’ai entendu quelque chose. »',
  '<<<narr>>>',
  '*Une marche, puis une autre. Le faisceau de sa lampe balaie le mur, à deux mètres de la lanterne.*',
  '<<<char:Mira>>>',
  '« Dernière chance. Montrez-vous. »',
].join('\n');

// ── 2. Garde-fou « version propre à cette fiche » ─────────────────────────

type GuardSource = Pick<
  SimulationMemoryItem,
  'id' | 'name' | 'key' | 'age' | 'personality' | 'coreTraits' | 'notThis' | 'sampleLines' | 'isPlayerPersona' | 'characterCategory' | 'pinned'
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
): T[] {
  const npcs = characters.filter((c) => !c.isPlayerPersona && c.name?.trim());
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
  return npcs.filter((c) => c.notThis?.trim() || c.coreTraits?.trim() || c.sampleLines?.trim()).slice(0, Math.min(2, max));
}

/**
 * Bloc volatile : rappel de narration + fiche condensée des PNJ présents.
 * Toujours non vide : le rappel de narration est répété à chaque tour.
 */
export function buildCharacterGuardBlock(characters: GuardSource[], recentTexts: string[]): string {
  const lines: string[] = [];
  for (const c of selectPresentCharacters(characters, recentTexts)) {
    const traits = condensedTraits(c);
    const not = clip(c.notThis ?? '', GUARD_LIMITS.notThis).replace(/[.\s]+$/, '');
    const samples = parseSampleLines(c.sampleLines);
    if (!traits && !not && samples.length === 0) continue;
    lines.push(`- ${c.name.trim()}${traits ? ` — ${traits}` : ''}`);
    if (not) lines.push(`  Ce personnage n’est PAS : ${not}. Même si tu connais une autre version de lui, ne l’écris jamais ainsi.`);
    if (samples.length) lines.push(`  Ton de voix (exemples, à ne pas recopier mot pour mot) : ${samples.map((s) => `« ${s} »`).join(' ; ')}`);
  }
  const out = ['### RAPPEL DE NARRATION (fourni par l’application)', NARRATION_REMINDER];
  if (lines.length) {
    out.push(
      'Personnages présents — joue-les d’après CETTE fiche, pas d’après une version connue d’une œuvre :',
      ...lines,
    );
  }
  return out.join('\n');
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

export const TENSE_SCENE_RULE =
  'SCÈNE TENDUE : le temps est continu, seconde après seconde. N’écris PAS de ligne [TEMPS:…] dans cette réponse et ne fais aucune ellipse ni saut dans le temps.';
