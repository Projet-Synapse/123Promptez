// sceneChanges — changements de la partie appliqués par l'application (pas par l'IA),
// avec annulation. Lot MJ-2 (docs/rp-maitre-du-jeu.md).
//
// Un changement = une ou plusieurs opérations sur des « tranches » de la simulation
// (une liste d'éléments avec un id, ou une valeur). Chaque opération garde l'avant et
// l'après des SEULS éléments touchés :
//   • appliquer = écrire l'après ;
//   • annuler = remettre l'avant, élément par élément, sans toucher à ce qui a changé
//     depuis (un élément modifié entre-temps n'est pas écrasé) ;
//   • ré-appliquer (après une passe mémoire partie d'un état plus ancien) = écrire
//     l'après des changements faits pendant la passe.
// Le journal (sim.sceneLog) est borné à SCENE_LOG_MAX entrées.
//
// Module pur.

export type SceneChangeSource = 'auto' | 'command' | 'tag';
export type SceneChangeState = 'applied' | 'undone' | 'suggested';

/** Tranches modifiables de la simulation. */
export type SlicePath =
  | 'memory.characters'
  | 'memory.places'
  | 'memory.links'
  | 'memory.factions'
  | 'featureContent.inventory'
  | 'featureContent.skills'
  | 'featureContent.lifeStages'
  | 'featureContent.messages'
  | 'featureContent.contacts'
  | 'featureContent.knownNumbers'
  | 'featureContent.pendingNumberGivenTo'
  | 'featureContent.needs'
  | 'world.clock'
  | 'world.objectives'
  | 'liveScene';

export type SliceOp =
  | { path: SlicePath; kind: 'items'; before: any[]; after: any[] }
  | { path: SlicePath; kind: 'value'; before: unknown; after: unknown };

export interface SceneChange {
  id: string;
  /** Date réelle (ISO) */
  at: string;
  /** Date réelle du dernier changement d'état (appliqué / annulé) */
  stateAt: string;
  /** Horloge du jeu au moment du changement */
  clock?: string;
  /** Message qui a provoqué le changement (réponse de l'IA, message de la joueuse) */
  messageId?: string;
  source: SceneChangeSource;
  state: SceneChangeState;
  /** Texte lisible (indicateur, journal) */
  label: string;
  /** Catégorie libre (mort, objet, lieu…) pour le journal */
  kind: string;
  ops: SliceOp[];
}

export const SCENE_LOG_MAX = 300;

const ITEM_PATHS: SlicePath[] = [
  'memory.characters', 'memory.places', 'memory.links', 'memory.factions',
  'featureContent.inventory', 'featureContent.skills', 'featureContent.lifeStages',
  'featureContent.messages', 'featureContent.contacts', 'featureContent.knownNumbers',
  'featureContent.pendingNumberGivenTo',
];

export function isItemPath(p: SlicePath): boolean {
  return ITEM_PATHS.includes(p);
}

/** Identité d'un élément de liste (id, sinon numéro, clé, nom, ou la valeur elle-même). */
export function itemId(it: any): string {
  if (it === null || it === undefined) return '';
  if (typeof it !== 'object') return `v:${String(it)}`;
  return String(it.id ?? it.number ?? it.key ?? it.name ?? '');
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return a === b;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => deepEqual(x, bb[i]));
  }
  const ka = Object.keys(a as object).filter((k) => (a as any)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as any)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual((a as any)[k], (b as any)[k]));
}

export function getSlice(sim: any, path: SlicePath): any {
  const [a, b] = path.split('.');
  if (!b) return sim?.[a];
  return sim?.[a]?.[b];
}

export function setSlice<T>(sim: T, path: SlicePath, value: unknown): T {
  const [a, b] = path.split('.');
  const s: any = sim ?? {};
  if (!b) return { ...s, [a]: value };
  return { ...s, [a]: { ...(s[a] ?? {}), [b]: value } };
}

/** Opération décrivant le passage de `before` à `after` pour une tranche (null si rien n'a changé). */
export function diffSlice(path: SlicePath, before: unknown, after: unknown): SliceOp | null {
  if (isItemPath(path)) {
    const b = Array.isArray(before) ? before : [];
    const a = Array.isArray(after) ? after : [];
    const bm = new Map(b.map((x) => [itemId(x), x]));
    const am = new Map(a.map((x) => [itemId(x), x]));
    const ids = new Set([...bm.keys(), ...am.keys()]);
    const tb: any[] = [];
    const ta: any[] = [];
    for (const id of ids) {
      if (deepEqual(bm.get(id), am.get(id))) continue;
      if (bm.has(id)) tb.push(bm.get(id));
      if (am.has(id)) ta.push(am.get(id));
    }
    if (!tb.length && !ta.length) return null;
    return { path, kind: 'items', before: tb, after: ta };
  }
  if (deepEqual(before, after)) return null;
  return { path, kind: 'value', before, after };
}

/** Opérations entre deux états de la simulation, pour les tranches indiquées. */
export function diffSim(before: any, after: any, paths: SlicePath[]): SliceOp[] {
  const out: SliceOp[] = [];
  for (const p of paths) {
    const op = diffSlice(p, getSlice(before, p), getSlice(after, p));
    if (op) out.push(op);
  }
  return out;
}

function applyItems(current: any[], from: any[], to: any[], careful: boolean): any[] {
  const list = [...(Array.isArray(current) ? current : [])];
  const fm = new Map(from.map((x) => [itemId(x), x]));
  const tm = new Map(to.map((x) => [itemId(x), x]));
  const ids = new Set([...fm.keys(), ...tm.keys()]);
  for (const id of ids) {
    const idx = list.findIndex((x) => itemId(x) === id);
    const cur = idx >= 0 ? list[idx] : undefined;
    // Prudence (annulation) : un élément modifié depuis n'est pas touché.
    if (careful && !deepEqual(cur, fm.get(id))) continue;
    if (tm.has(id)) {
      if (idx >= 0) list[idx] = tm.get(id);
      else list.push(tm.get(id));
    } else if (idx >= 0) {
      list.splice(idx, 1);
    }
  }
  return list;
}

function applyValue(current: unknown, from: unknown, to: unknown, careful: boolean): unknown {
  const isObj = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  if (careful && isObj(current) && isObj(from) && isObj(to)) {
    // Objet (besoins, scène) : clé par clé.
    const out: any = { ...(current as object) };
    const keys = new Set([...Object.keys(from as object), ...Object.keys(to as object)]);
    for (const k of keys) {
      if (deepEqual((current as any)[k], (from as any)[k])) out[k] = (to as any)[k];
    }
    return out;
  }
  if (careful && !deepEqual(current, from)) return current;
  return to;
}

function runOps(sim: any, ops: SliceOp[], direction: 'forward' | 'back', careful: boolean): any {
  let next = sim;
  for (const op of ops) {
    const from = direction === 'forward' ? op.before : op.after;
    const to = direction === 'forward' ? op.after : op.before;
    const cur = getSlice(next, op.path);
    const val = op.kind === 'items'
      ? applyItems(cur, from as any[], to as any[], careful)
      : applyValue(cur, from, to, careful);
    next = setSlice(next, op.path, val);
  }
  return next;
}

/** Écrit l'après des opérations (ré-application ou application d'une suggestion). */
export function applyOps<T>(sim: T, ops: SliceOp[]): T {
  return runOps(sim, ops, 'forward', false);
}

/** Remet l'avant, élément par élément, sans écraser ce qui a changé depuis. */
export function revertOps<T>(sim: T, ops: SliceOp[]): T {
  return runOps(sim, ops, 'back', true);
}

export function newChangeId(): string {
  return `chg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function makeChange(opts: {
  ops: SliceOp[]; label: string; kind: string; source: SceneChangeSource;
  state?: SceneChangeState; clock?: string; messageId?: string; now?: string;
}): SceneChange {
  const now = opts.now ?? new Date().toISOString();
  return {
    id: newChangeId(), at: now, stateAt: now, clock: opts.clock, messageId: opts.messageId,
    source: opts.source, state: opts.state ?? 'applied', label: opts.label, kind: opts.kind, ops: opts.ops,
  };
}

type WithLog = { sceneLog?: SceneChange[] };

function pushLog(log: SceneChange[] | undefined, c: SceneChange): SceneChange[] {
  return [...(log ?? []), c].slice(-SCENE_LOG_MAX);
}

/**
 * Enregistre un changement dans le journal. S'il est « appliqué », ses
 * opérations sont écrites (l'état fourni doit être celui d'AVANT le changement).
 */
export function recordChange<T extends WithLog>(sim: T, change: SceneChange): T {
  const next = change.state === 'applied' ? applyOps(sim, change.ops) : sim;
  return { ...next, sceneLog: pushLog(sim.sceneLog, change) };
}

function setState<T extends WithLog>(sim: T, id: string, state: SceneChangeState, now: string): T {
  return { ...sim, sceneLog: (sim.sceneLog ?? []).map((c) => (c.id === id ? { ...c, state, stateAt: now } : c)) };
}

/** Annule un changement appliqué. */
export function undoChange<T extends WithLog>(sim: T, id: string, now = new Date().toISOString()): T {
  const c = (sim.sceneLog ?? []).find((x) => x.id === id);
  if (!c || c.state !== 'applied') return sim;
  return setState(revertOps(sim, c.ops), id, 'undone', now);
}

/** Applique un changement proposé (ou ré-applique un changement annulé). */
export function confirmChange<T extends WithLog>(sim: T, id: string, now = new Date().toISOString()): T {
  const c = (sim.sceneLog ?? []).find((x) => x.id === id);
  if (!c || c.state === 'applied') return sim;
  return setState(applyOps(sim, c.ops), id, 'applied', now);
}

/** Annule les changements automatiques liés à des messages retirés (régénération, suppression). */
export function undoChangesForMessages<T extends WithLog>(sim: T, messageIds: string[], now = new Date().toISOString()): T {
  const ids = new Set(messageIds);
  let next = sim;
  const todo = (sim.sceneLog ?? []).filter((c) => c.messageId && ids.has(c.messageId) && c.state === 'applied' && c.source !== 'command');
  for (const c of [...todo].reverse()) next = undoChange(next, c.id, now);
  return next;
}

/**
 * Ré-applique sur un état calculé ailleurs (ex. passe mémoire partie d'un état
 * plus ancien) les changements dont l'état a bougé depuis `sinceIso`.
 */
export function reconcileChanges<T extends WithLog>(sim: T, log: SceneChange[] | undefined, sinceIso: string): T {
  let next = sim;
  for (const c of log ?? []) {
    if (c.stateAt < sinceIso) continue;
    if (c.state === 'applied') next = applyOps(next, c.ops);
    else if (c.state === 'undone') next = revertOps(next, c.ops);
  }
  return next;
}

export function stateOfChange(log: SceneChange[] | undefined, id: string): SceneChangeState | undefined {
  return (log ?? []).find((c) => c.id === id)?.state;
}

export function normalizeSceneLog(raw: unknown): SceneChange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SceneChange[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object' || !r.id || !Array.isArray(r.ops)) continue;
    const state: SceneChangeState = r.state === 'undone' || r.state === 'suggested' ? r.state : 'applied';
    const source: SceneChangeSource = r.source === 'command' || r.source === 'tag' ? r.source : 'auto';
    out.push({
      id: String(r.id), at: String(r.at ?? ''), stateAt: String(r.stateAt ?? r.at ?? ''),
      clock: r.clock ? String(r.clock) : undefined, messageId: r.messageId ? String(r.messageId) : undefined,
      source, state, label: String(r.label ?? ''), kind: String(r.kind ?? ''), ops: r.ops,
    });
  }
  return out.slice(-SCENE_LOG_MAX);
}
