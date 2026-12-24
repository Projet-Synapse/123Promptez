// roleplayReports — signalement d'une réponse de roleplay par la joueuse.
//
// Déroulé (dans chat.tsx) : bouton « Signaler » sous la dernière réponse IA du
// RP → types de faute cochés (+ détail facultatif) → appel isolé au modèle qui
// examine la réponse et rédige un rapport → rapport enregistré dans le profil
// (profile.roleplay.reports, global à toutes les parties) → régénération de la
// réponse en tenant compte du rapport. Aux tours suivants, un rappel court des
// derniers rapports est ajouté en fin de prompt (partie volatile).
//
// Ce module est PUR : format des rapports, normalisation (profil), messages de
// l'examen, nettoyage de l'analyse, bloc de régénération et rappel borné. Les
// consignes envoyées à l'IA sont des blocs « Règles de l'IA » (reportExamine,
// reportRegenerate, reportReminder), modifiables par la joueuse.

import { extractThinkingFromText } from '@/services/thinkingParser';
import { cleanModelReply } from '@/services/historyMarker';
import { defaultRules, type RuleRender } from '@/services/roleplayRules';

export const REPORT_KINDS = [
  { id: 'hallucination', label: 'Hallucination' },
  { id: 'contradiction', label: 'Contradiction' },
  { id: 'stake', label: 'Enjeu déformé' },
  { id: 'stagnation', label: 'Stagnation' },
  { id: 'instruction', label: 'Consigne ignorée' },
  { id: 'form', label: 'Forme négligée' },
] as const;

export type ReportKind = (typeof REPORT_KINDS)[number]['id'];

export function reportKindLabel(id: string): string {
  return REPORT_KINDS.find((k) => k.id === id)?.label ?? id;
}

export interface ReportTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface RoleplayReport {
  id: string;
  /** Date ISO du signalement */
  at: string;
  conversationId: string;
  conversationTitle: string;
  /** Id de la réponse signalée (supprimée ensuite par la régénération) */
  messageId: string;
  kinds: ReportKind[];
  /** Détail libre de la joueuse (facultatif) */
  detail: string;
  /** Texte de la réponse fautive, conservé car la régénération la supprime */
  faultyText: string;
  /** Tours qui précédaient la réponse fautive */
  previousTurns: ReportTurn[];
  /** Analyse rédigée par l'IA (vide si l'examen a échoué) */
  analysis: string;
  /** examined : l'IA a rédigé le rapport ; raw : signalement brut (examen en échec) */
  status: 'examined' | 'raw';
}

/** Nombre maximal de rapports conservés (les plus anciens sont retirés). */
export const REPORTS_MAX = 60;
export const REPORT_DETAIL_MAX = 600;
export const REPORT_FAULTY_MAX = 6000;
export const REPORT_ANALYSIS_MAX = 3000;
export const REPORT_PREVIOUS_TURNS = 4;
export const REPORT_TURN_MAX = 1200;
/** Rappel des rapports passés : nombre de rapports et taille totale. */
export const REMINDER_REPORTS = 3;
export const REMINDER_MAX_CHARS = 1500;
const REMINDER_ITEM_MAX = 450;

function clip(text: unknown, max: number): string {
  const s = String(text ?? '').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}

function clipTail(text: unknown, max: number): string {
  const s = String(text ?? '').trim();
  return s.length > max ? '…' + s.slice(s.length - max + 1).trimStart() : s;
}

export function normalizeReportKinds(raw: unknown): ReportKind[] {
  if (!Array.isArray(raw)) return [];
  const ids = REPORT_KINDS.map((k) => k.id) as readonly string[];
  const out: ReportKind[] = [];
  for (const k of raw) if (typeof k === 'string' && ids.includes(k) && !out.includes(k as ReportKind)) out.push(k as ReportKind);
  return out;
}

/** Rapports lus depuis le profil : entrées invalides ignorées, bornes appliquées. */
export function normalizeRoleplayReports(raw: unknown): RoleplayReport[] {
  if (!Array.isArray(raw)) return [];
  const out: RoleplayReport[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const faultyText = clip(o.faultyText, REPORT_FAULTY_MAX);
    const kinds = normalizeReportKinds(o.kinds);
    if (!faultyText && !kinds.length) continue;
    const previousTurns: ReportTurn[] = Array.isArray(o.previousTurns)
      ? (o.previousTurns as unknown[])
          .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
          .slice(-REPORT_PREVIOUS_TURNS)
          .map((t) => ({ role: t.role === 'assistant' ? 'assistant' : 'user', content: clip(t.content, REPORT_TURN_MAX) }) as ReportTurn)
      : [];
    const analysis = clip(o.analysis, REPORT_ANALYSIS_MAX);
    out.push({
      id: typeof o.id === 'string' && o.id ? o.id : `report-${out.length}-${String(o.at ?? '')}`,
      at: typeof o.at === 'string' ? o.at : '',
      conversationId: String(o.conversationId ?? ''),
      conversationTitle: clip(o.conversationTitle, 200),
      messageId: String(o.messageId ?? ''),
      kinds,
      detail: clip(o.detail, REPORT_DETAIL_MAX),
      faultyText,
      previousTurns,
      analysis,
      status: o.status === 'examined' && analysis ? 'examined' : 'raw',
    });
  }
  return out.slice(-REPORTS_MAX);
}

export function addRoleplayReport(reports: RoleplayReport[], report: RoleplayReport): RoleplayReport[] {
  return [...reports.filter((r) => r.id !== report.id), report].slice(-REPORTS_MAX);
}

export function removeRoleplayReport(reports: RoleplayReport[], id: string): RoleplayReport[] {
  return reports.filter((r) => r.id !== id);
}

export function makeReportId(): string {
  return `report-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function kindsLine(kinds: ReportKind[]): string {
  return kinds.length ? kinds.map(reportKindLabel).join(', ') : '(aucun type coché)';
}

function turnsBlock(turns: ReportTurn[]): string {
  if (!turns.length) return '(aucun tour précédent)';
  return turns
    .map((t) => `${t.role === 'assistant' ? 'IA' : 'Joueuse'} :\n${t.content}`)
    .join('\n\n');
}

/** Message utilisateur de l'examen : signalement, tours précédents, réponse fautive. */
export function buildExamineUser(input: {
  kinds: ReportKind[];
  detail: string;
  previousTurns: ReportTurn[];
  faultyText: string;
}): string {
  const parts = [
    'SIGNALEMENT DE LA JOUEUSE\nTypes de faute cochés : ' + kindsLine(input.kinds)
      + (input.detail.trim() ? '\nDétail donné par la joueuse : ' + clip(input.detail, REPORT_DETAIL_MAX) : ''),
    'TOURS PRÉCÉDENTS\n' + turnsBlock(input.previousTurns),
    '<<<RÉPONSE_SIGNALÉE>>>\n' + clip(input.faultyText, REPORT_FAULTY_MAX) + '\n<<<FIN_RÉPONSE_SIGNALÉE>>>',
  ];
  return parts.join('\n\n');
}

/** Consigne système de l'examen (bloc éditable) + faits du roleplay. */
export function buildExamineSystem(instruction: string, facts: { narrationLanguage?: string; personaName?: string } = {}): string {
  const lines = [String(instruction ?? '').trim()];
  const f: string[] = [];
  if (facts.narrationLanguage?.trim()) f.push('Langue de la narration : ' + facts.narrationLanguage.trim());
  if (facts.personaName?.trim()) f.push('Personnage de la joueuse : ' + facts.personaName.trim());
  if (f.length) lines.push(f.join('\n'));
  return lines.filter(Boolean).join('\n\n');
}

/** Nettoie l'analyse renvoyée par l'examen ; chaîne vide = examen inexploitable. */
export function cleanExamineOutput(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  let s = extractThinkingFromText(String(raw)).content;
  s = cleanModelReply(s).text.trim();
  const fenced = s.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  if (fenced) s = fenced[1].trim();
  s = s.replace(/<<<\s*(?:FIN_)?RÉPONSE_SIGNALÉE\s*>>>/gi, '').trim();
  return clip(s, REPORT_ANALYSIS_MAX);
}

/** Rapport lisible (vue des paramètres, copie, injection). */
export function formatReportText(r: RoleplayReport): string {
  const date = r.at ? new Date(r.at) : null;
  const when = date && !Number.isNaN(date.getTime()) ? date.toLocaleString('fr-FR') : r.at;
  const lines = [
    `Signalement du ${when}${r.conversationTitle ? ' — ' + r.conversationTitle : ''}`,
    'Types de faute : ' + kindsLine(r.kinds),
  ];
  if (r.detail) lines.push('Détail de la joueuse : ' + r.detail);
  lines.push('', 'Réponse signalée :', r.faultyText);
  if (r.previousTurns.length) lines.push('', 'Tours précédents :', turnsBlock(r.previousTurns));
  lines.push('', r.status === 'examined' ? 'Analyse de l’IA :' : 'Analyse de l’IA : (examen non abouti, signalement brut)', ...(r.analysis ? [r.analysis] : []));
  return lines.join('\n');
}

/** Bloc injecté à la régénération après signalement (fin du dernier message, jamais enregistré). */
export function buildRegenerationBlock(r: RoleplayReport, rules: RuleRender = defaultRules): string {
  const instruction = rules('reportRegenerate').trim();
  const lines = [instruction, 'RAPPORT DU SIGNALEMENT', 'Types de faute cochés : ' + kindsLine(r.kinds)];
  if (r.detail) lines.push('Détail donné par la joueuse : ' + r.detail);
  lines.push('Réponse signalée (à remplacer) :', '<<<RÉPONSE_SIGNALÉE>>>', clip(r.faultyText, REPORT_FAULTY_MAX), '<<<FIN_RÉPONSE_SIGNALÉE>>>');
  if (r.status === 'examined' && r.analysis) lines.push('Analyse du rapport :', r.analysis);
  else lines.push('L’examen automatique n’a pas abouti : appuie-toi sur les types cochés et le détail de la joueuse.');
  return lines.filter((l) => l !== '').join('\n');
}

function reminderItem(r: RoleplayReport): string {
  const head = '- ' + kindsLine(r.kinds) + (r.detail ? ' — ' + r.detail : '');
  const body = r.status === 'examined' && r.analysis ? r.analysis : 'Réponse signalée : ' + r.faultyText;
  return clip(head + '\n  ' + body.replace(/\s*\n\s*/g, ' '), REMINDER_ITEM_MAX);
}

/**
 * Rappel court et borné des derniers rapports, pour la partie volatile des tours
 * RP suivants. Chaîne vide s'il n'y a aucun rapport ou si l'en-tête est vidé.
 */
export function buildReportsReminder(reports: RoleplayReport[], rules: RuleRender = defaultRules): string {
  const last = reports.slice(-REMINDER_REPORTS).reverse();
  if (!last.length) return '';
  let items = last.map(reminderItem);
  const render = (list: string[]) => rules('reportReminder', { rapports: list.join('\n') }).trim();
  while (items.length > 1 && render(items).length > REMINDER_MAX_CHARS) items = items.slice(0, -1);
  const out = render(items);
  return out.length > REMINDER_MAX_CHARS ? clip(out, REMINDER_MAX_CHARS) : out;
}

/** Tours précédant la réponse signalée (indicateurs et marqueurs exclus). */
export function previousTurnsBefore(
  messages: { id: string; role: string; content: string }[],
  messageId: string,
  isMarker: (content: string) => boolean,
): ReportTurn[] {
  const idx = messages.findIndex((m) => String(m.id) === String(messageId));
  if (idx < 0) return [];
  return messages
    .slice(0, idx)
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && !isMarker(String(m.content ?? '')))
    .slice(-REPORT_PREVIOUS_TURNS)
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: clipTail(m.content, REPORT_TURN_MAX) }) as ReportTurn);
}
