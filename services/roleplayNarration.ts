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
  'Rappel : ne reformule pas le message de la joueuse ; n’écris ni pensée, ni geste, ni parole de son personnage ; fais agir ou parler au moins un PNJ selon son état du moment ; ne répète aucune phrase déjà écrite ; garde le ton établi par la scène et les fiches ; laisse la main à la joueuse.';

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
export const NARRATION_RULES = [
  '### RÈGLES DE NARRATION (fixes)',
  'Valables sauf contradiction avec les « Règles du roleplay » ci-dessus, qui priment.',
  '1. Ne reformule, ne résume et ne recopie JAMAIS le message de la joueuse : pars de ce qu’elle vient de faire et raconte ce qui se passe ENSUITE.',
  '2. N’écris JAMAIS les pensées, les gestes, les paroles ni les choix du persona joueur (même une seule réplique, même une sensation de son corps). Tu ne décris que le monde et les PNJ ; son personnage, c’est elle qui l’écrit. Exception : une option de dilemme qu’elle a choisie (message « ➤ Choix : ») est SON action, décidée par elle ; raconte comment elle s’accomplit et ce qu’elle entraîne, sans rien lui ajouter.',
  '3. À chaque réponse, au moins un PNJ agit OU parle, de façon concrète, propre à sa personnalité ET à son état du moment tel que la scène l’a établi.',
  '4. Ne répète aucune phrase ni tournure déjà utilisée dans tes réponses précédentes : trouve un détail, un geste ou un mot nouveau.',
  '5. Termine sur une ouverture qui laisse la main à la joueuse : une question, un geste, un silence, une pensée, une décision en suspens. Jamais sur une conclusion qui ferme la scène.',
  '6. Format : les actions et la narration en italique (*comme ceci*) ; les paroles entre « guillemets », attribuées au bon personnage (bloc <<<char:Nom>>>, ou à défaut le nom suivi de deux-points). Alterne actions et répliques par paragraphes courts.',
  '7. Ton : il vient de la scène et des fiches, jamais d’un genre ou d’une version connue d’un personnage. La tension n’est pas obligatoire : une scène peut être calme, intime, maladroite, triste ou confuse. Ne fais jamais d’un personnage une menace si sa fiche ou la scène établit un autre état. Les consignes de tension (style de narration, temps continu) ne valent jamais contre la fiche d’un personnage ni contre l’état établi de la scène.',
  '8. Continuité : reprends chaque personnage dans l’état où la scène l’a laissé. Un état fort ne disparaît pas d’une réponse à l’autre sans une cause racontée.',
  '',
  '### TECHNIQUES D’ÉCRITURE DES DIALOGUES (des outils, pas des modèles à recopier)',
  '- Voix propre : chaque personnage a sa manière de parler (vocabulaire, longueur des phrases, tics, registre). Deux personnages ne sont jamais interchangeables. Invente des répliques qui n’appartiennent qu’à lui ; fuis les formules toutes faites.',
  '- Imperfection : sous l’émotion, on parle mal. Phrases inachevées, reprises, hésitations, mots qui manquent, fautes assumées.',
  '- Ponctuation expressive : point d’exclamation pour le cri, points de suspension pour le non-dit et le suspense, point d’interrogation pour la confusion ou le choc, tiret long pour l’interruption ou l’hésitation. Varie-la ; tu peux en abuser pour un effet théâtral.',
  '- Rythme : alterne réplique courte, réplique longue et silence (une pause, un geste raconté).',
  '- Typographie dans les répliques : italique pour une pensée ou un texte lu ; gras pour un mot appuyé ou une voix intimidante ; crochets pour un murmure ; parenthèses pour un aparté ; barre oblique pour des paroles qui se chevauchent ; barre verticale pour une coupure brutale ; mots collés pour la panique, la colère ou l’excitation ; lettres espacées pour la lenteur, la fatigue ou la dissociation ; sons du corps (toux, souffle, sanglot) intégrés à la réplique.',
  '- Types de communication : dialogue, monologue (pensée intérieure, discours), échange serré à deux, conversation croisée à plusieurs. Choisis selon la scène.',
  '- Registre : il dépend du personnage et de qui est en face, et il évolue avec l’émotion (le vouvoiement poli peut céder au tutoiement sous la peur ou la colère).',
  '- Montre, ne dis pas : l’émotion passe par le corps, la voix, le geste et la ponctuation plutôt que par une explication.',
].join('\n');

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
export function buildLanguageRule(code?: string | null): string {
  const lang = narrationLanguageName(code);
  return [
    '### LANGUE',
    `- Narration (descriptions, actions, ambiance) : toujours en ${lang}.`,
    '- Répliques : chaque personnage parle sa langue d’origine, celle de son pays et de sa culture, même si elle diffère de la langue de la narration ; sauf si sa fiche, les règles du roleplay ou la joueuse en décident autrement. Ne traduis pas ses répliques et n’ajoute pas de traduction, sauf demande.',
    `- La langue dans laquelle écrit la joueuse ne change ni la langue de la narration (toujours en ${lang}) ni celle des personnages.`,
  ].join('\n');
}

/** Rappel court de la règle de langue (bloc volatile). */
export function buildLanguageReminder(code?: string | null): string {
  return `Langue : narration en ${narrationLanguageName(code)} ; chaque personnage parle sa langue d’origine, sauf indication contraire de sa fiche ou de la joueuse.`;
}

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
export const KNOWLEDGE_RULE =
  'Cohérence : un personnage n’agit que sur ce qu’il sait ou perçoit. Il ignore ce qu’il n’a ni vu, ni entendu, ni appris : une présence qu’il n’a pas repérée, les pensées des autres, ce qui s’est passé en son absence. Son état émotionnel reste celui établi ici tant que la scène ne l’a pas changé.';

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
}): string {
  const scene = clip(opts.currentScene ?? '', SCENE_RECALL_LIMITS.scene);
  let line = '';
  if (scene) {
    line = `Scène en cours et état des personnages (tenu à jour par la joueuse) : ${scene}`;
  } else if (opts.introduction?.trim() && opts.messageCount <= SCENE_RECALL_LIMITS.introMaxMessages) {
    line = `Situation de départ (fin de l’introduction) : ${textTail(opts.introduction, SCENE_RECALL_LIMITS.introTail)}`;
  }
  if (!line) return '';
  return ['### RAPPEL DE SCÈNE (fourni par l’application — prioritaire sur tes habitudes et sur toute version connue des personnages)', line, KNOWLEDGE_RULE].join('\n');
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
  'TEMPS CONTINU : la scène se déroule seconde après seconde. N’écris PAS de ligne [TEMPS:…] dans cette réponse et ne fais aucune ellipse ni saut dans le temps. (Cela ne dit rien du ton : suis la fiche et l’état établi de la scène.)';
