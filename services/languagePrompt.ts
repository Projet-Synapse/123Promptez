// Consignes de langue du prompt général (bot / workspace) en mode roleplay.
//
// Le prompt général de l'appli (« Tu es un assistant… Réponds toujours en français… ») est
// écrit pour le chat ; en roleplay, il écraserait la règle LANGUE de la simulation (narration dans la
// langue de l'appli, répliques dans la langue de chaque personnage). On retire donc, dans le prompt
// ASSEMBLÉ pour ce tour seulement, les phrases qui imposent une langue de réponse. Les réglages de la
// joueuse ne sont jamais modifiés, et hors roleplay rien ne change.
//
// Module pur (testable sans React Native).

const LANGS = 'fran[cç]ais|french|anglais|english|espagnol|spanish|allemand|german|italien|italian|portugais|portuguese|chinois|chinese|japonais|japanese|arabe|arabic';
const VERBS = 'r[ée]pon(?:ds|dre|dez|se|ses|d)|[ée]cri(?:s|re|vez|t)|parl(?:e|es|er|ez)|communiqu(?:e|es|er|ez)|exprim(?:e|es|er|ez)|answer|respond|reply|write|speak|communicate';

const DIRECTIVES: RegExp[] = [
  // « Réponds (toujours) en français », « respond in English »
  new RegExp('(?<!\\p{L})(?:' + VERBS + ')(?!\\p{L})[^.!?\\n]{0,60}\\b(?:en|in)\\s+(?:' + LANGS + ')\\b', 'iu'),
  // « toujours en français », « always in English »
  new RegExp('\\b(?:toujours|always|uniquement|seulement|only|exclusivement)\\b[^.!?\\n]{0,30}\\b(?:en|in)?\\s*(?:' + LANGS + ')\\b', 'iu'),
  // « dans la langue de l'utilisateur », « in the user's language »
  new RegExp('(?<!\\p{L})(?:' + VERBS + ')(?!\\p{L})[^.!?\\n]{0,60}\\b(?:dans|in)\\s+(?:la\\s+|the\\s+|sa\\s+|his\\s+|her\\s+)?(?:m[eê]me\\s+|same\\s+)?(?:langue|language)\\b', 'iu'),
];

/** true si la phrase impose une langue de réponse. */
export function isLanguageDirective(sentence: string): boolean {
  return DIRECTIVES.some((re) => re.test(sentence));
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
