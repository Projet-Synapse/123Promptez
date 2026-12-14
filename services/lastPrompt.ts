// Dernier prompt réellement envoyé au modèle — gardé EN MÉMOIRE seulement
// (aucune persistance), pour « Voir le prompt envoyé » (Paramètres ▸ Roleplay ▸
// Règles de l'IA). Mis à jour par sendChatMessage à chaque appel, relances et
// réécritures automatiques comprises.

export interface LastPrompt {
  /** Date ISO de l'envoi */
  at: string;
  /** Tour de roleplay (Simulation) ou chat normal */
  roleplay: boolean;
  /** Message système complet */
  system: string;
  /** Dernier message (celui de la joueuse + contexte de scène en roleplay) */
  last: string;
  /** Nombre de messages envoyés (système + historique + dernier) */
  messageCount: number;
  /** Taille totale de la requête, historique compris, en caractères */
  totalChars: number;
}

let current: LastPrompt | null = null;
const listeners = new Set<() => void>();

export function recordLastPrompt(messages: { role: string; content: string }[], roleplay: boolean): void {
  const system = messages[0]?.role === 'system' ? messages[0].content : '';
  const last = messages.length > (system ? 1 : 0) ? messages[messages.length - 1].content : '';
  current = {
    at: new Date().toISOString(),
    roleplay,
    system,
    last,
    messageCount: messages.length,
    totalChars: messages.reduce((n, m) => n + (typeof m.content === 'string' ? m.content.length : 0), 0),
  };
  listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
}

export function getLastPrompt(): LastPrompt | null {
  return current;
}

export function subscribeLastPrompt(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Estimation grossière : ≈ 4 caractères par jeton (texte français / anglais). */
export function estimateTokens(chars: number): number {
  return Math.ceil(Math.max(0, chars) / 4);
}

/** Texte copié par le bouton « Copier ». */
export function formatLastPrompt(p: LastPrompt): string {
  return '===== SYSTÈME (' + p.system.length + ' car.) =====\n' + p.system
    + '\n\n===== DERNIER MESSAGE (' + p.last.length + ' car.) =====\n' + p.last;
}
