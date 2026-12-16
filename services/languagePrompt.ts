// Consignes de langue du prompt général (bot / workspace) en mode roleplay.
//
// Le prompt général de l'appli (« Tu es un assistant… Réponds toujours en français… ») est
// écrit pour le chat ; en roleplay, il écraserait la règle LANGUE de la simulation (narration dans la
// langue de l'appli, répliques dans la langue de chaque personnage). On retire donc, dans le prompt
// ASSEMBLÉ pour ce tour seulement, les phrases qui imposent une langue de réponse. Les réglages de la
// joueuse ne sont jamais modifiés, et hors roleplay rien ne change.
//
// Module pur (testable sans React Native).

// Noms de langues (français et anglais), sans être exhaustif : une langue absente est quand même
// reconnue par sa forme quand elle suit « en » après un verbe de réponse (voir GENERIC plus bas).
const LANGS = [
  'fran[cç]ais', 'french', 'anglais', 'english', 'espagnol', 'spanish', 'allemand', 'german', 'italien', 'italian',
  'portugais', 'portuguese', 'chinois', 'chinese', 'japonais', 'japanese', 'arabe', 'arabic', 'russe', 'russian',
  'cor[ée]en', 'korean', 'n[ée]erlandais', 'dutch', 'polonais', 'polish', 'turc', 'turkish', 'grec', 'greek',
  'h[ée]breu', 'hebrew', 'hindi', 'suédois', 'swedish', 'norv[ée]gien', 'norwegian', 'danois', 'danish',
  'finnois', 'finnish', 'tchèque', 'czech', 'hongrois', 'hungarian', 'roumain', 'romanian', 'ukrainien', 'ukrainian',
  'vietnamien', 'vietnamese', 'tha[ïi]', 'thai', 'indon[ée]sien', 'indonesian', 'latin', 'persan', 'persian',
  'ourdou', 'urdu', 'bengali', 'swahili', 'catalan', 'espéranto', 'esperanto', 'vf', 'vo',
].join('|');
const VERBS = 'r[ée]pon(?:ds|dre|dez|se|ses|d)|[ée]cri(?:s|re|vez|t)|parl(?:e|es|er|ez)|communiqu(?:e|es|er|ez)|exprim(?:e|es|er|ez)|answer|respond|reply|write|speak|communicate';
// Mots qui suivent « en » sans être une langue (« réponds en détail », « écris en italique »…)
const NOT_LANG = /^(?:d[ée]tail|bref|g[ée]n[ée]ral|clair|claire|clairement|italique|gras|majuscules?|minuscules?|prose|vers|r[ée]sum[ée]|quelques|deux|trois|une?|ce|cet|cette|plus|moins|tant|sorte|fait|cons[ée]quence|r[ée]alit[ée]|principe|th[ée]orie|pratique|cours|route|ligne|forme|mode|style|ton|voix|silence|retour|tout|toute|toutes|tous|m[êe]me|premier|priorit[ée]|fonction|raison|effet|outre|accord|vigueur|cours|train|retard|avance|direct|continu|boucle|entier|entierement|partie|personne|priv[ée]|public|ligne|ligne|markdown|json|html|liste|listes|tableau|tableaux|phrase|phrases|mots?|caract[èe]res?|paragraphes?|bloc|blocs|anglais)$/i;
const W = "[\\p{L}][\\p{L}'’-]*";

const DIRECTIVES: RegExp[] = [
  // « Réponds (toujours) en français », « respond in English »
  new RegExp('(?<!\\p{L})(?:' + VERBS + ')(?!\\p{L})[^.!?\\n]{0,60}\\b(?:en|in)\\s+(?:' + LANGS + ')\\b', 'iu'),
  // « toujours en français », « always in English »
  new RegExp('\\b(?:toujours|always|uniquement|seulement|only|exclusivement)\\b[^.!?\\n]{0,30}\\b(?:en|in)?\\s*(?:' + LANGS + ')\\b', 'iu'),
  // « dans la langue de l'utilisateur », « in the user's language »
  new RegExp('(?<!\\p{L})(?:' + VERBS + ')(?!\\p{L})[^.!?\\n]{0,60}\\b(?:dans|in)\\s+(?:la\\s+|the\\s+|sa\\s+|his\\s+|her\\s+)?(?:m[eê]me\\s+|same\\s+)?(?:langue|language)\\b', 'iu'),
  // « La langue de réponse est le français », « langue : français », « default language: English »
  new RegExp('\\b(?:langue|language)\\b[^.!?\\n]{0,30}(?::|\\best\\b|\\bis\\b|=)[^.!?\\n]{0,15}\\b(?:' + LANGS + ')\\b', 'iu'),
  // « Utilise le français », « use English »
  new RegExp('\\b(?:utilise[zr]?|employer?|emploie|use)\\b\\s+(?:le\\s+|la\\s+|l[\'’]\\s*|the\\s+)?(?:' + LANGS + ')\\b', 'iu'),
];

// Verbe de réponse + « en » + un mot : langue inconnue de la liste (« Réponds en russe », « reply in Klingon »).
const GENERIC = new RegExp('(?<!\\p{L})(?:' + VERBS + ')(?!\\p{L})[^.!?\\n]{0,40}\\b(?:en|in)\\s+(' + W + ')', 'iu');

/** true si la phrase impose une langue de réponse. */
export function isLanguageDirective(sentence: string): boolean {
  if (DIRECTIVES.some((re) => re.test(sentence))) return true;
  const m = GENERIC.exec(sentence);
  if (m && !NOT_LANG.test(m[1]) && !/^(?:tant|cas|train)$/i.test(m[1])) return true;
  return false;
}

/**
 * Retire du prompt général les phrases qui imposent une langue de réponse.
 * Découpe par phrase (. ! ? ou fin de ligne) ; le reste du texte est conservé tel quel.
 */
export function stripLanguageDirectives(prompt: string): string {
  if (!prompt) return prompt;
  const out = prompt.split('\n').map((line) => {
    const parts = line.match(/[^.!?]+[.!?]*\s*/g) ?? [line];
    return parts.filter((p) => !isLanguageDirective(p)).join('');
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
