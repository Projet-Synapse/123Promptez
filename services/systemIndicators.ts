// Indicateurs système de la conversation (roleplay) : petites lignes d'information,
// jamais des messages de l'IA, jamais envoyées à l'IA.
//
// Stockés comme messages de la conversation avec le préfixe SYSTEM_INDICATOR_PREFIX,
// sur le modèle des marqueurs de temps ⟦TEMPS⟧. Persistants : ils restent dans la
// conversation, à l'endroit où la mise à jour a eu lieu.
// Module pur.

export const SYSTEM_INDICATOR_PREFIX = '⟦SYSTÈME⟧';

export function isSystemIndicator(content: unknown): boolean {
  return String(content ?? '').startsWith(SYSTEM_INDICATOR_PREFIX);
}

/**
 * Messages « du récit » (joueuse et IA) à partir de l'index from : les indicateurs
 * ⟦SYSTÈME⟧ et marqueurs ⟦TEMPS⟧ ne comptent pas (ils ne font pas avancer l'histoire).
 */
export function countStoryMessages(messages: { content?: unknown }[], from = 0): number {
  let n = 0;
  for (let i = Math.max(0, from); i < messages.length; i++) {
    const c = String(messages[i]?.content ?? '');
    if (c.startsWith(SYSTEM_INDICATOR_PREFIX) || c.startsWith('⟦TEMPS⟧')) continue;
    n++;
  }
  return n;
}

export function makeSystemIndicator(lines: string[]): string {
  const clean = lines.map((l) => l.trim()).filter(Boolean);
  return SYSTEM_INDICATOR_PREFIX + clean.join('\n');
}

export function readSystemIndicator(content: string): string[] {
  return String(content ?? '').slice(SYSTEM_INDICATOR_PREFIX.length).split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Ajoute des lignes à un indicateur existant, sans doublon. */
export function appendSystemIndicator(content: string, lines: string[]): string {
  const all = readSystemIndicator(content);
  for (const l of lines.map((x) => x.trim()).filter(Boolean)) if (!all.includes(l)) all.push(l);
  return SYSTEM_INDICATOR_PREFIX + compactIndicatorLines(all).join('\n');
}

/** Retire les indicateurs d'un historique destiné à l'IA. */
export function withoutSystemIndicators<T extends { content?: unknown }>(history: T[]): T[] {
  return history.filter((m) => !isSystemIndicator(m.content));
}

const SECTION_LABELS: Record<string, string> = {
  persona: 'persona',
  characters: 'fiche',
  links: 'lien',
  places: 'lieu',
  factions: 'faction',
};

export function manualEditIndicator(section: string, name: string, kind: 'edit' | 'add' | 'remove' = 'edit'): string {
  const label = SECTION_LABELS[section] ?? 'élément';
  const verb = kind === 'add' ? 'ajoutée' : kind === 'remove' ? 'supprimée' : '';
  const what = label === 'fiche' || label === 'persona' ? `${label} ${name}` : `${label} ${name}`;
  return `Mémoire mise à jour (par toi) : ${what}${verb ? ' (' + verb + ')' : ''}`.trim();
}

export interface MemoryPassSummary {
  mode: 'initial' | 'refresh';
  newSpeakerCharacters?: string[];
  inventoryAdded?: { name: string }[];
  inventoryRemoved?: { name: string }[];
  skillsCreated?: { name: string }[];
  levelUps?: { name: string; level: number }[];
  lifeStagesAdded?: unknown[];
  messagesAdded?: unknown[];
  needsCritical?: string[];
  memoryChanged?: boolean;
}

export function memoryPassIndicatorLines(s: MemoryPassSummary): string[] {
  const lines: string[] = [];
  const speakers = s.newSpeakerCharacters ?? [];
  if (s.memoryChanged !== false) {
    lines.push(s.mode === 'initial' ? 'Mémoire initialisée' : 'Mémoire mise à jour');
  }
  for (const n of speakers) lines.push(`Nouveau personnage : ${n}`);
  for (const i of s.inventoryAdded ?? []) lines.push(`Nouvel objet dans l’inventaire : ${i.name}`);
  for (const i of s.inventoryRemoved ?? []) lines.push(`Objet retiré de l’inventaire : ${i.name}`);
  for (const k of s.skillsCreated ?? []) lines.push(`Nouvelle compétence : ${k.name}`);
  for (const u of s.levelUps ?? []) lines.push(`Niveau ${u.level} atteint : ${u.name}`);
  if ((s.lifeStagesAdded ?? []).length) lines.push('Nouvelle étape de vie');
  if ((s.messagesAdded ?? []).length) lines.push('Nouveau message reçu');
  for (const n of s.needsCritical ?? []) lines.push(`Besoin critique : ${n}`);
  return lines;
}

/** Changements de statut vivant/mort entre deux états de la mémoire. */
export function statusChangeIndicatorLines(
  before: { name: string; key?: string; status?: string }[],
  after: { name: string; key?: string; status?: string }[],
  byUser = false,
): string[] {
  const norm = (s?: string) => (String(s ?? '').trim().toLowerCase() === 'mort' ? 'mort' : 'vivant');
  const prev = new Map(before.map((c) => [c.key ?? c.name, norm(c.status)]));
  const lines: string[] = [];
  for (const c of after) {
    const k = c.key ?? c.name;
    if (!prev.has(k)) continue;
    const a = prev.get(k)!;
    const b = norm(c.status);
    if (a !== b) lines.push(`${c.name} : ${b}${byUser ? ' (par toi)' : ''}`);
  }
  return lines;
}

// ── Liens d'action dans un indicateur (lot MJ-2) ─────────────────────────────
// Une ligne peut se terminer par « ⟦#id⟧ » : référence à un changement du journal
// (sim.sceneLog), affichée avec un bouton Annuler / Appliquer. La référence n'est
// jamais montrée, et les indicateurs ne sont jamais envoyés à l'IA.

const REF_RE = /\s*⟦#([A-Za-z0-9_-]+)⟧\s*$/;

export function lineWithChangeRef(line: string, changeId: string): string {
  return `${line.trim()} ⟦#${changeId}⟧`;
}

// Lot MJ-10 : « ⟦↻id⟧ » = bouton Régénérer pour la réponse id (seulement si c'est la dernière).
const REGEN_RE = /\s*⟦↻([A-Za-z0-9_.:-]+)⟧\s*$/;

export function lineWithRegenRef(line: string, messageId: string): string {
  return `${line.trim()} ⟦↻${messageId}⟧`;
}

export function parseIndicatorLine(line: string): { text: string; changeId?: string; regenFor?: string } {
  let text = String(line ?? '');
  const r = text.match(REGEN_RE);
  const regenFor = r ? r[1] : undefined;
  if (r) text = text.replace(REGEN_RE, '');
  const m = text.match(REF_RE);
  if (!m) return regenFor ? { text, regenFor } : { text };
  return { text: text.replace(REF_RE, ''), changeId: m[1], ...(regenFor ? { regenFor } : {}) };
}


// ── Regroupement des mises à jour de mémoire ─────────────────────────────────

const MANUAL_EDIT_RE = /^Mémoire mise à jour \(par toi\) : (persona|fiche|lien|lieu|faction|élément)(?: (.*?))?$/;

/** Décompose « Mémoire mise à jour (par toi) : lieu Usine » (modification simple uniquement). */
export function parseManualEditLine(line: string): { label: string; name: string } | null {
  const text = parseIndicatorLine(line).text.trim();
  if (/\((ajoutée|supprimée)\)$/.test(text)) return null;
  const m = text.match(MANUAL_EDIT_RE);
  return m ? { label: m[1], name: (m[2] ?? '').trim() } : null;
}

/**
 * Supprime doublons et frappes intermédiaires : « lieu », « lieu U », « lieu Us »… « lieu Usine »
 * consécutifs ne gardent que la dernière version (aussi pour les conversations déjà enregistrées).
 */
export function compactIndicatorLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines.map((l) => String(l ?? '').trim()).filter(Boolean)) {
    if (out.includes(raw)) continue;
    const cur = parseManualEditLine(raw);
    const prevLine = out[out.length - 1];
    const prev = prevLine !== undefined ? parseManualEditLine(prevLine) : null;
    if (cur && prev && prev.label === cur.label
      && (cur.name.startsWith(prev.name) || prev.name.startsWith(cur.name))) {
      out[out.length - 1] = raw;
      continue;
    }
    out.push(raw);
  }
  return out;
}

export function isMemoryIndicatorLine(line: string): boolean {
  const t = parseIndicatorLine(line).text;
  return /^Mémoire (mise à jour|initialisée)/.test(t)
    || /^(Nouveau personnage|Nouvel objet|Objet retiré|Nouvelle compétence)/.test(t)
    || /\(par toi\)$/.test(t);
}

/**
 * Indicateurs consécutifs fusionnés en un seul bloc d'affichage : null si le message i suit
 * déjà un indicateur (affiché avec le précédent), sinon le contenu fusionné.
 */
export function mergedIndicatorContentAt(messages: { content?: unknown }[], i: number): string | null {
  const c = String(messages[i]?.content ?? '');
  if (!isSystemIndicator(c)) return c;
  if (i > 0 && isSystemIndicator(messages[i - 1]?.content)) return null;
  const lines: string[] = [];
  for (let j = i; j < messages.length && isSystemIndicator(messages[j]?.content); j++) {
    lines.push(...readSystemIndicator(String(messages[j]?.content ?? '')));
  }
  return makeSystemIndicator(compactIndicatorLines(lines));
}

/** Résumé compact d'un bloc (replié par défaut au-delà de 2 lignes). */
export function summarizeIndicatorLines(lines: string[]): { collapsible: boolean; summary: string } {
  const n = lines.length;
  if (n <= 2) return { collapsible: false, summary: '' };
  const mem = lines.filter(isMemoryIndicatorLine).length;
  return { collapsible: true, summary: mem > 0 ? `Mémoire mise à jour (${n} modifications)` : `${n} notifications` };
}
