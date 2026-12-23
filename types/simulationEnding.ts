import { defaultRules, type RuleRender } from '@/services/roleplayRules';

/** Fins de partie : objectifs → [FIN:GAGNÉ] / [FIN:PERDU]. */
export type SimulationEnding = { result: 'won' | 'lost'; at: string };

/** Lien vers la conversation parente (ex. une partie terminée d'où l'on a lancé la suite, une branche ou une nouvelle partie). */
export interface SimulationOriginLink {
  conversationId: string;
  title?: string;
  endingResult?: 'won' | 'lost';
  kind: 'continuation' | 'replay' | 'branch';
}

const END_RE = /\[FIN\s*:\s*(GAGN[ÉE]E?|PERDUE?)\s*\]/i;

export function parseEnding(text: string): { ending: 'won' | 'lost' | null; rest: string } {
  const m = String(text ?? '').match(END_RE);
  if (!m) return { ending: null, rest: text };
  return { ending: /^gagn/i.test(m[1]) ? 'won' : 'lost', rest: text.replace(m[0], '').trim() };
}

export function normalizeEnding(raw: any): SimulationEnding | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  if (raw.result !== 'won' && raw.result !== 'lost') return undefined;
  return { result: raw.result, at: String(raw.at ?? new Date().toISOString()) };
}

export function normalizeOriginLink(raw: any): SimulationOriginLink | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const conversationId = String(raw.conversationId ?? '').trim();
  if (!conversationId) return undefined;
  const kind = raw.kind === 'continuation' || raw.kind === 'replay' || raw.kind === 'branch' ? raw.kind : 'branch';
  const endingResult = raw.endingResult === 'won' || raw.endingResult === 'lost' ? raw.endingResult : undefined;
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : undefined;
  return {
    conversationId,
    kind,
    ...(title ? { title } : {}),
    ...(endingResult ? { endingResult } : {}),
  };
}

export function objectivesPromptBlock(objectives?: string, rules: RuleRender = defaultRules): string {
  const o = String(objectives ?? '').trim();
  if (!o) return '';
  return rules('objectives', { objectifs: o });
}
