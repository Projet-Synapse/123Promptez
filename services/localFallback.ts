// Repli cloud (Gemini) quand l'IA locale / auto-hébergée échoue.
//
// Le repli se déclenche sur TOUTE erreur du serveur local sauf un arrêt demandé
// par l'utilisatrice : erreur réseau (TypeError « Failed to fetch », contenu
// mixte, CORS, serveur éteint), délai dépassé, erreur HTTP, réponse vide.
// Constaté en 1.7.18 (version web) : « Failed to fetch » sans repli, parce que la
// clé Gemini (gardée pour la session seulement sur le web) était absente → le
// code relançait l'erreur d'origine sans rien dire. Désormais l'erreur explique
// pourquoi le repli n'a pas pu partir.
//
// Module pur (testable sans React Native).

export type LocalErrorKind = 'aborted' | 'network' | 'timeout' | 'http' | 'other';

const NETWORK_RE = /failed to fetch|networkerror|network request failed|load failed|fetch failed|mixed content|contenu mixte|cors|err_connection|econnrefused|enotfound|ehostunreach|err_address_unreachable|err_name_not_resolved|private network/i;

export function classifyLocalError(e: unknown, userAborted: boolean): LocalErrorKind {
  if (userAborted) return 'aborted';
  const err = e as { name?: string; message?: string; kind?: string } | null;
  if (err?.kind === 'network' || err?.kind === 'timeout') return err.kind as LocalErrorKind;
  const name = String(err?.name ?? '');
  const msg = String(err?.message ?? e ?? '');
  if (name === 'AbortError' || name === 'TimeoutError' || /timed? ?out|délai/i.test(msg)) return 'timeout';
  if (name === 'TypeError' || NETWORK_RE.test(msg)) return 'network';
  if (/HTTP \d{3}/.test(msg)) return 'http';
  return 'other';
}

/**
 * Une page HTTPS (site web) ne peut pas appeler un serveur HTTP du réseau local :
 * le navigateur bloque la requête (contenu mixte) avant même de l'envoyer.
 * localhost / 127.0.0.1 restent autorisés par les navigateurs récents.
 */
export function isMixedContentBlocked(pageProtocol: string | undefined, targetUrl: string): boolean {
  if (pageProtocol !== 'https:') return false;
  try {
    const u = new URL(targetUrl);
    if (u.protocol !== 'http:') return false;
    return !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

export class LocalAIError extends Error {
  kind: LocalErrorKind;
  constructor(kind: LocalErrorKind, message: string) {
    super(message);
    this.name = 'LocalAIError';
    this.kind = kind;
  }
}

export function describeLocalError(e: unknown, kind: LocalErrorKind): string {
  // Message déjà complet (écrit par l'appli) : jamais enrobé une seconde fois.
  if (e instanceof LocalAIError) return e.message;
  const raw = String((e as any)?.message ?? e ?? 'erreur inconnue');
  switch (kind) {
    case 'network': return 'IA locale injoignable (' + raw + ') — serveur éteint, adresse erronée, contenu mixte (site HTTPS → serveur HTTP) ou CORS.';
    case 'timeout': return 'IA locale : délai dépassé (' + raw + ').';
    default: return raw;
  }
}

/** Proposition ajoutée au message de délai quand le repli Gemini est désactivé (comportement inchangé : pas de repli). */
export const GEMINI_FALLBACK_HINT = ' Si tu préfères qu’une réponse arrive malgré tout, tu peux activer « Repli Gemini en cas d’échec » (Paramètres ▸ Config IA ▸ IA locale) : au prochain délai dépassé, la réponse sera demandée à Gemini. Il faut ta clé Gemini, et le texte est alors envoyé à Google ; c’est désactivé par défaut.';

export interface FallbackDecision {
  fallback: boolean;
  /** Erreur à afficher si le repli ne part pas (null = relancer l'erreur d'origine) */
  error: Error | null;
}

export function decideCloudFallback(e: unknown, ctx: { userAborted: boolean; fallbackEnabled: boolean; apiKey?: string | null }): FallbackDecision {
  const kind = classifyLocalError(e, ctx.userAborted);
  if (kind === 'aborted') return { fallback: false, error: null };
  if (!ctx.fallbackEnabled) {
    if (kind === 'timeout') return { fallback: false, error: new LocalAIError(kind, describeLocalError(e, kind) + GEMINI_FALLBACK_HINT) };
    return { fallback: false, error: kind === 'network' ? new LocalAIError(kind, describeLocalError(e, kind)) : null };
  }
  if (!ctx.apiKey?.trim()) {
    return {
      fallback: false,
      error: new LocalAIError(kind, describeLocalError(e, kind) + ' Repli Gemini activé, mais aucune clé Gemini disponible : colle-la dans Paramètres ▸ Config IA (sur le site web, elle est effacée à la fermeture de l’onglet).'),
    };
  }
  return { fallback: true, error: null };
}

/**
 * Exécute l'appel local ; en cas d'échec (hors arrêt demandé) et si le repli est
 * autorisé avec une clé, exécute l'appel cloud.
 */
export async function withCloudFallback<T>(opts: {
  local: () => Promise<T>;
  cloud: () => Promise<T>;
  fallbackEnabled: boolean;
  apiKey?: string | null;
  signal?: AbortSignal;
  onFallback?: (reason: string) => void;
  /**
   * Texte déjà reçu de l'IA locale avant l'échec (flux coupé en cours de route).
   * S'il n'est pas vide, il est conservé : ni relance par le repli cloud (qui
   * effacerait le texte affiché et repartirait de zéro), ni erreur qui le jetterait.
   */
  partialText?: () => T | undefined;
  onPartialKept?: (reason: string) => void;
}): Promise<T> {
  try {
    return await opts.local();
  } catch (e) {
    if (!opts.signal?.aborted && opts.partialText) {
      const partial = opts.partialText();
      if (typeof partial === 'string' && partial.trim()) {
        opts.onPartialKept?.(describeLocalError(e, classifyLocalError(e, false)));
        return partial;
      }
    }
    const d = decideCloudFallback(e, { userAborted: !!opts.signal?.aborted, fallbackEnabled: opts.fallbackEnabled, apiKey: opts.apiKey });
    if (!d.fallback) throw d.error ?? e;
    opts.onFallback?.(describeLocalError(e, classifyLocalError(e, false)));
    return opts.cloud();
  }
}
