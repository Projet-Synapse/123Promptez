// Interrupteurs de format du roleplay : [/narration] et [/personnage Nom]
// (aussi [/personnage: Nom]), insensibles à la casse, espaces souples.
// Ils cohabitent avec les anciens marqueurs <<<narr>>> / <<<char:Nom>>>.
// Module pur.

/** Contenu d'une balise [/…] qui est un interrupteur (pas une commande de scène). */
export const SWITCH_INNER_RE = /^\s*\/\s*(?:narration|personnages?)\b[^\]\n]*$/i;

/** Interrupteur complet, où qu'il soit (seul ou en ligne). */
export const SWITCH_ANY_RE = /\[\s*\/\s*(narration|personnages?)\b\s*:?\s*([^\]\n]*?)\s*\]/gi;

/** true si le contenu d'une balise [/…] est un interrupteur de format. */
export function isSwitchInner(inner: string): boolean {
  return SWITCH_INNER_RE.test('/' + String(inner ?? '').replace(/^\s*\/\s*/, ''));
}

/**
 * Réécrit [/narration] → <<<narr>>> et [/personnage Nom] → <<<char:Nom>>>,
 * pour que tous les lecteurs des anciens marqueurs comprennent les nouveaux.
 */
export function normalizeSwitches(text: string): string {
  const s = String(text ?? '');
  if (!s.includes('[')) return s;
  return s.replace(SWITCH_ANY_RE, (_m, kind: string, name: string) =>
    kind.toLowerCase() === 'narration' ? '<<<narr>>>' : `<<<char:${String(name ?? '').replace(/[<>]/g, '').trim()}>>>`);
}

/**
 * Masque un interrupteur incomplet en fin de texte (flux en cours, réponse
 * coupée) : « [/personn », « [/narration », « [ ». Ne touche pas au reste.
 */
export function hidePartialSwitch(text: string): string {
  return String(text ?? '').replace(/\[\s*(?:\/\s*[\p{L}:]*[^\]\n]*)?$/u, (m) => {
    // « [ » seul ou « [/… » : masqué seulement si ça peut devenir un interrupteur ou une balise.
    return m.length >= 1 ? '' : m;
  });
}
