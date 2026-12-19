/**
 * Dilemmes décisifs : l’IA peut émettre [CHOIX: question | option 1 | option 2 | …]
 * → carte à boutons ; un clic envoie le choix comme action du persona.
 *
 * Dilemmes durables : chaque choix est enregistré dans l’état de la simulation
 * (donc dans les sauvegardes) et les derniers sont rappelés au modèle à chaque
 * tour, pour que leurs conséquences durent au lieu de se perdre dans un
 * historique tronqué.
 */
import { defaultRules, type RuleRender } from '@/services/roleplayRules';

export interface SimulationDilemma {
  question: string;
  options: string[];
}

/** Un choix fait par la joueuse à un dilemme. */
export interface SimulationDilemmaChoice {
  question: string;
  choice: string;
  /** Position (index) du message « ➤ Choix : … » dans la conversation */
  turn: number;
  /** Options proposées (affichage, contexte) */
  options?: string[];
  /** Date ISO de l’enregistrement */
  at?: string;
}

const CHOICE_RE = /\[CHOIX\s*:\s*([^\]]+)\]/i;

export function parseDilemma(text: string): { dilemma: SimulationDilemma | null; rest: string } {
  const m = String(text ?? '').match(CHOICE_RE);
  if (!m) return { dilemma: null, rest: text };
  const parts = m[1].split('|').map((s) => s.trim()).filter(Boolean);
  const rest = text.replace(m[0], '').replace(/\n{3,}/g, '\n\n').trim();
  if (parts.length < 3) return { dilemma: null, rest };
  return { dilemma: { question: parts[0], options: parts.slice(1, 7) }, rest };
}

export const DILEMMA_PREFIX = '➤ Choix : ';

export const DILEMMA_PROMPT_RULE = defaultRules('dilemmaRule');

/** Choix gardés dans l’état (anneau) et rappelés dans le prompt. */
export const DILEMMA_CHOICES_MAX = 50;
export const DILEMMA_CHOICES_IN_PROMPT = 5;
const CHOICE_TEXT_MAX = 160;

const clean = (s: unknown, max = CHOICE_TEXT_MAX) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Lecture / migration : absent ou invalide → liste vide ; triée par tour. */
export function normalizeDilemmaChoices(raw: unknown): SimulationDilemmaChoice[] {
  if (!Array.isArray(raw)) return [];
  const out: SimulationDilemmaChoice[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const choice = clean((r as any).choice);
    const turn = Number((r as any).turn);
    if (!choice || !Number.isFinite(turn) || turn < 0) continue;
    const options = Array.isArray((r as any).options) ? (r as any).options.map((o: unknown) => clean(o)).filter(Boolean).slice(0, 6) : undefined;
    out.push({
      question: clean((r as any).question),
      choice,
      turn: Math.floor(turn),
      ...(options?.length ? { options } : {}),
      ...((r as any).at ? { at: String((r as any).at) } : {}),
    });
  }
  return out.sort((a, b) => a.turn - b.turn).slice(-DILEMMA_CHOICES_MAX);
}

/**
 * Ajoute un choix. Les choix enregistrés à ce tour ou après (partie reprise
 * plus tôt, message réécrit) sont remplacés : seule la nouvelle branche compte.
 */
export function recordDilemmaChoice(list: SimulationDilemmaChoice[] | undefined, entry: SimulationDilemmaChoice): SimulationDilemmaChoice[] {
  const kept = normalizeDilemmaChoices(list).filter((c) => c.turn < entry.turn);
  return normalizeDilemmaChoices([...kept, { ...entry, at: entry.at ?? new Date().toISOString() }]);
}

type MsgLike = { role: string; content: string; dilemma?: SimulationDilemma };

/** Choix retrouvés dans les messages (anciennes parties, avant l’enregistrement dans l’état). */
export function deriveDilemmaChoices(messages: MsgLike[]): SimulationDilemmaChoice[] {
  const out: SimulationDilemmaChoice[] = [];
  messages.forEach((m, i) => {
    if (m.role !== 'user' || !String(m.content ?? '').startsWith(DILEMMA_PREFIX)) return;
    let q: SimulationDilemma | undefined;
    for (let j = i - 1; j >= 0; j--) {
      if (messages[j].role === 'assistant' && messages[j].dilemma) { q = messages[j].dilemma; break; }
      if (messages[j].role === 'user') break;
    }
    out.push({ question: q?.question ?? '', choice: clean(m.content.slice(DILEMMA_PREFIX.length)), turn: i, ...(q ? { options: q.options } : {}) });
  });
  return normalizeDilemmaChoices(out);
}

/**
 * Choix valables pour ce tour : ceux de l’état, recoupés avec les messages
 * (source de vérité de la branche affichée). Un choix enregistré dont le
 * message a disparu (reprise, réécriture) est écarté ; un choix présent dans
 * les messages mais absent de l’état (ancienne partie) est repris.
 */
export function effectiveDilemmaChoices(stored: SimulationDilemmaChoice[] | undefined, messages: MsgLike[]): SimulationDilemmaChoice[] {
  const byTurn = new Map<number, SimulationDilemmaChoice>();
  for (const c of normalizeDilemmaChoices(stored)) {
    const m = messages[c.turn];
    if (m && m.role === 'user' && String(m.content ?? '').startsWith(DILEMMA_PREFIX)) byTurn.set(c.turn, c);
  }
  for (const c of deriveDilemmaChoices(messages)) {
    const prev = byTurn.get(c.turn);
    byTurn.set(c.turn, prev && prev.question ? prev : c);
  }
  return [...byTurn.values()].sort((a, b) => a.turn - b.turn);
}

/** Contenu d’un message tel qu’envoyé au modèle : la carte de dilemme reste visible. */
export function withDilemmaCard(content: string, dilemma?: SimulationDilemma | null): string {
  if (!dilemma?.question || !dilemma.options?.length) return content;
  return `${content}\n\n⟦Dilemme posé : ${dilemma.question} — Options : ${dilemma.options.join(' / ')}⟧`;
}

/**
 * Bloc volatile : les derniers choix faits (une ligne chacun) et, le cas
 * échéant, celui de ce tour. Vide sans aucun choix.
 */
export function buildDilemmaChoicesBlock(choices: SimulationDilemmaChoice[], current?: { question?: string; choice: string } | null, rules: RuleRender = defaultRules): string {
  const past = normalizeDilemmaChoices(choices).slice(-DILEMMA_CHOICES_IN_PROMPT);
  const lines: string[] = [];
  for (const c of past) lines.push(c.question ? `- « ${c.question} » → ${c.choice}` : `- ${c.choice}`);
  const cur = current?.choice?.trim()
    ? rules('dilemmaCurrent', { dilemme: current.question ? ` (dilemme « ${clean(current.question)} »)` : '', choix: clean(current.choice) })
    : '';
  if (!lines.length && !cur) return '';
  // Sans choix passé, seule la 1re ligne du bloc (son titre) précède le choix du tour.
  const block = rules('dilemmaChoices', { liste: lines.join('\n') }).trim();
  const out = [lines.length ? block : (block.split('\n')[0] ?? '')].filter(Boolean);
  if (cur.trim()) out.push(cur.trim());
  return out.join('\n');
}
