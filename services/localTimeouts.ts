// localTimeouts — délais de l'IA locale (premier mot, silence, durée totale).
//
// Avant 1.7.20, un seul minuteur de 5 minutes coupait TOUTE la requête, même
// quand le modèle était en train de répondre (et le message d'erreur ne disait
// pas pourquoi). Désormais :
//  - « premier mot » : le traitement d'un long prompt (ou le rechargement du
//    modèle) peut être long avant le premier jeton ;
//  - « silence » : une fois la réponse commencée, remis à zéro à chaque morceau
//    reçu — une génération lente mais vivante n'est jamais coupée ;
//  - « durée totale » : plafond de sécurité. Sans streaming (rien n'arrive avant
//    la fin), c'est le seul délai qui s'applique.
//
// Module pur (testable sans React Native).

export interface LocalTimeoutConfig {
  /** Secondes d'attente avant le premier mot (streaming) */
  firstTokenTimeoutSec?: number;
  /** Secondes sans rien recevoir une fois la réponse commencée (streaming) */
  idleTimeoutSec?: number;
  /** Plafond total de la requête, en secondes */
  totalTimeoutSec?: number;
}

export const DEFAULT_TIMEOUT_SEC = { firstToken: 600, idle: 120, total: 1800 } as const;
export const TIMEOUT_LIMITS_SEC = {
  firstToken: [30, 3600],
  idle: [15, 1800],
  total: [60, 7200],
} as const;

export type TimeoutKind = 'first' | 'idle' | 'total';

function clampSec(v: unknown, def: number, [min, max]: readonly [number, number]): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return def;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Délais effectifs en millisecondes (valeurs invalides → défauts, bornées). */
export function resolveTimeouts(c?: LocalTimeoutConfig | null): { firstMs: number; idleMs: number; totalMs: number } {
  const first = clampSec(c?.firstTokenTimeoutSec, DEFAULT_TIMEOUT_SEC.firstToken, TIMEOUT_LIMITS_SEC.firstToken);
  const idle = clampSec(c?.idleTimeoutSec, DEFAULT_TIMEOUT_SEC.idle, TIMEOUT_LIMITS_SEC.idle);
  const total = clampSec(c?.totalTimeoutSec, DEFAULT_TIMEOUT_SEC.total, TIMEOUT_LIMITS_SEC.total);
  return { firstMs: first * 1000, idleMs: idle * 1000, totalMs: total * 1000 };
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 90) return s + ' s';
  const m = Math.round(s / 60);
  return m + ' min';
}

/** Message d'erreur (écrit une seule fois, sans enrobage supplémentaire). */
export function timeoutMessage(kind: TimeoutKind, ms: number, streaming: boolean): string {
  const d = formatDuration(ms);
  const where = 'Paramètres ▸ Config IA ▸ IA locale';
  if (kind === 'first') {
    return 'IA locale : aucun mot reçu après ' + d + '. Le serveur traite peut-être un très long prompt ou recharge le modèle. Augmente « Attente du premier mot » (' + where + ').';
  }
  if (kind === 'idle') {
    return 'IA locale : plus rien reçu depuis ' + d + ' pendant la réponse (génération bloquée ou très lente). Augmente « Silence maximal » (' + where + ').';
  }
  return streaming
    ? 'IA locale : durée totale maximale (' + d + ') atteinte. Augmente « Durée totale maximale » (' + where + ').'
    : 'IA locale : pas de réponse complète après ' + d + '. Sans streaming (Android ou réglage désactivé), rien n’arrive avant la fin de la génération : augmente « Durée totale maximale » (' + where + ') ou active le streaming.';
}

/**
 * Surveille une requête : appelle onFire(kind) au premier délai dépassé.
 * Streaming : premier mot, puis silence (remis à zéro par touch()), plus le
 * plafond total. Sans streaming : plafond total seulement.
 */
export class TimeoutWatchdog {
  private first: ReturnType<typeof setTimeout> | undefined;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private total: ReturnType<typeof setTimeout> | undefined;
  private started = false;
  private done = false;
  constructor(
    private readonly t: { firstMs: number; idleMs: number; totalMs: number },
    private readonly streaming: boolean,
    private readonly onFire: (kind: TimeoutKind) => void,
  ) {}

  start(): void {
    this.total = setTimeout(() => this.fire('total'), this.t.totalMs);
    if (this.streaming) this.first = setTimeout(() => this.fire('first'), this.t.firstMs);
  }

  /** Un morceau de réponse est arrivé : le silence repart de zéro. */
  touch(): void {
    if (this.done || !this.streaming) return;
    if (this.first) { clearTimeout(this.first); this.first = undefined; }
    if (this.idle) clearTimeout(this.idle);
    this.started = true;
    this.idle = setTimeout(() => this.fire('idle'), this.t.idleMs);
  }

  get hasStarted(): boolean { return this.started; }

  stop(): void {
    this.done = true;
    for (const x of [this.first, this.idle, this.total]) if (x) clearTimeout(x);
    this.first = this.idle = this.total = undefined;
  }

  private fire(kind: TimeoutKind): void {
    if (this.done) return;
    this.stop();
    this.onFire(kind);
  }
}
