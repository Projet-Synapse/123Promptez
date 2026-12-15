// File d'attente d'un serveur local : la mémoire automatique ne tourne JAMAIS en
// même temps qu'une narration sur le même serveur.
//
// Un serveur local (Ollama / Open WebUI) traite les requêtes à la suite et, si le
// modèle de mémoire diffère du modèle du récit, les décharge/recharge à tour de rôle.
// Constaté sur Murphy : la passe mémoire du tour N occupait le GPU pendant que le
// message N+1 attendait → « délai dépassé » côté récit.
//
//   - la narration est prioritaire : beginNarration() ANNULE les passes de fond en cours ;
//   - une passe de fond (mémoire, résumé) attend en file que plus aucune narration ne tourne ;
//   - serveurs différents = files indépendantes ; serveur cloud (xAI) = pas de file.
//
// Module pur (testable sans React Native).
import { localBaseUrl, type LocalAIConfig } from '@/services/localAI';

export class LocalQueueCancelled extends Error {
  constructor() {
    super('Mémoire interrompue : un nouveau message est parti vers le même serveur local (le récit est prioritaire). Elle sera retentée au prochain tour ou via « Rafraîchir ».');
    this.name = 'LocalQueueCancelled';
  }
}

interface ServerState { narrations: number; waiters: (() => void)[]; background: Set<{ ctl: AbortController; cancelled: boolean }>; }
const servers = new Map<string, ServerState>();
function state(key: string): ServerState {
  let s = servers.get(key);
  if (!s) { s = { narrations: 0, waiters: [], background: new Set() }; servers.set(key, s); }
  return s;
}

/** Identifiant du serveur (URL de base normalisée) ; '' = pas de file (désactivé, invalide, cloud xAI). */
export function serverKey(config?: Pick<LocalAIConfig, 'enabled' | 'url' | 'protocol'> | null): string {
  if (!config?.enabled) return '';
  try {
    const base = localBaseUrl(config as LocalAIConfig);
    if (/(^|\.)api\.x\.ai$/i.test(new URL(base).hostname)) return '';
    return base.toLowerCase();
  } catch { return ''; }
}

/** Une narration commence sur ce serveur : annule les passes de fond, renvoie la fonction de fin (idempotente). */
export function beginNarration(key: string): () => void {
  if (!key) return () => {};
  const s = state(key);
  s.narrations++;
  for (const b of s.background) { b.cancelled = true; b.ctl.abort(); }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    s.narrations = Math.max(0, s.narrations - 1);
    if (s.narrations === 0) { const w = s.waiters.splice(0); for (const f of w) f(); }
  };
}

function abortError(): Error { const e = new Error('Opération interrompue'); e.name = 'AbortError'; return e; }

/**
 * Exécute une passe de fond : attend (file) qu'aucune narration ne tourne, puis lance la tâche
 * avec un signal annulé si une narration démarre entre-temps (→ LocalQueueCancelled).
 */
export async function runBackground<T>(key: string, task: (signal: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
  if (!key) return task(outer ?? new AbortController().signal);
  const s = state(key);
  while (s.narrations > 0) {
    await new Promise<void>((resolve, reject) => {
      if (outer?.aborted) return reject(abortError());
      const onAbort = () => { const i = s.waiters.indexOf(wake); if (i >= 0) s.waiters.splice(i, 1); reject(abortError()); };
      const wake = () => { outer?.removeEventListener('abort', onAbort); resolve(); };
      s.waiters.push(wake);
      outer?.addEventListener('abort', onAbort, { once: true });
    });
  }
  const entry = { ctl: new AbortController(), cancelled: false };
  const onOuter = () => entry.ctl.abort();
  if (outer?.aborted) entry.ctl.abort(); else outer?.addEventListener('abort', onOuter, { once: true });
  s.background.add(entry);
  try {
    return await task(entry.ctl.signal);
  } catch (e) {
    if (entry.cancelled && !outer?.aborted) throw new LocalQueueCancelled();
    throw e;
  } finally {
    s.background.delete(entry);
    outer?.removeEventListener('abort', onOuter);
  }
}

/** Avertissement (réglages) : deux modèles différents sur le même serveur se chassent de la mémoire GPU. */
export function memoryModelWarning(config: Pick<LocalAIConfig, 'narrativeModel' | 'memoryModel' | 'url' | 'protocol'>): string | null {
  const n = config.narrativeModel.trim();
  const m = config.memoryModel.trim();
  if (!n || !m || n === m) return null;
  if (config.protocol === 'openai' && /api\.x\.ai/i.test(config.url)) return null;
  return 'Le modèle de mémoire (' + m + ') diffère du modèle du récit (' + n + ') sur le même serveur : le serveur doit décharger l’un pour charger l’autre, ce qui peut ajouter plusieurs minutes de rechargement entre deux tours. Pour éviter cela, utilise le même modèle pour les deux. L’appli ne lance de toute façon jamais la mémoire en même temps qu’un récit : elle attend la fin du récit et s’interrompt si tu envoies un nouveau message.';
}
