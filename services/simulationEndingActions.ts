// Actions après une fin de roleplay (retour en arrière, recommencer, retour à l'ancienne
// conversation terminée) et recommandations de fins alternatives basées sur les vraies données du RP.
import type { SimulationData } from '@/types/simulation';
import type { SimulationOriginLink } from '@/types/simulationEnding';
import { effectiveDilemmaChoices, type SimulationDilemma } from '@/types/simulationDilemma';
import { snapshotSimulation, type SimulationSave } from '@/types/simulationSaves';
import { resetSimulationForNewGame } from '@/services/simulationReset';
import { isSystemIndicator } from '@/services/systemIndicators';
import { TIME_MARKER_PREFIX } from '@/types/simulationClock';

export interface EndingMsgLike {
  id: string;
  role: string;
  content: string;
  dilemma?: SimulationDilemma;
}

export type AlternativeEndingAction =
  | { type: 'branch-dilemma'; turn: number; question: string; chosenOption: string; suggestedOption: string }
  | { type: 'open-saves'; saveId?: string }
  | { type: 'rewind-before-ending' }
  | { type: 'replay-new-game' };

export interface AlternativeEndingRecommendation {
  id: string;
  badge: string;
  title: string;
  detail: string;
  action: AlternativeEndingAction;
  actionLabel: string;
}

export interface OriginRef {
  conversationId: string;
  title?: string;
  endingResult?: 'won' | 'lost';
}

function isRealChatMessage(msg: EndingMsgLike): boolean {
  const c = String(msg?.content ?? '');
  if (isSystemIndicator(c)) return false;
  if (c.startsWith(TIME_MARKER_PREFIX)) return false;
  return true;
}

/** Retire l'état de fin de partie (déverrouille la saisie sans effacer l'historique). */
export function clearSimulationEnding(sim: SimulationData): SimulationData {
  if (!sim.ending) return sim;
  return { ...sim, ending: undefined };
}

/**
 * Calcule le point de rembobinage juste avant le message de fin (dernier message
 * assistant réel). Retourne `keepMessageId: null` s'il n'existe aucun message
 * antérieur à conserver (ex. fin sur le tout premier message).
 */
export function computeRewindBeforeEnding(messages: readonly EndingMsgLike[]): {
  keepMessageId: string | null;
  keptCount: number;
  removedIds: string[];
} {
  let lastAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant' && isRealChatMessage(messages[i])) {
      lastAssistantIdx = i;
      break;
    }
  }
  if (lastAssistantIdx <= 0) {
    return { keepMessageId: null, keptCount: messages.length, removedIds: [] };
  }
  const keepIdx = lastAssistantIdx - 1;
  return {
    keepMessageId: messages[keepIdx].id,
    keptCount: keepIdx + 1,
    removedIds: messages.slice(lastAssistantIdx).map((m) => m.id),
  };
}

/**
 * Vérifie si la suppression de `msgId` retire le dernier message assistant réel
 * (celui qui portait la fin), auquel cas il faut aussi déverrouiller `ending`.
 */
export function shouldClearEndingOnDelete(
  messages: readonly EndingMsgLike[],
  msgId: string,
): boolean {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant' && isRealChatMessage(messages[i])) {
      return messages[i].id === msgId;
    }
  }
  return false;
}

/**
 * Prépare l'état d'une nouvelle partie vierge pour « Recommencer » dans une
 * nouvelle conversation, tout en gardant l'ancienne conversation terminée accessible
 * via `originConversation`.
 */
export function buildReplaySimulation(
  sim: SimulationData,
  origin?: OriginRef,
): SimulationData {
  const fresh = resetSimulationForNewGame(snapshotSimulation(sim));
  const link: SimulationOriginLink | undefined = origin?.conversationId
    ? {
        conversationId: origin.conversationId,
        kind: 'replay',
        ...(origin.title?.trim() ? { title: origin.title.trim() } : {}),
        ...(origin.endingResult ? { endingResult: origin.endingResult } : {}),
      }
    : undefined;
  return {
    ...fresh,
    saves: [],
    ending: undefined,
    originConversation: link,
  };
}

/**
 * Prépare l'état d'une branche créée depuis un message ou un dilemme :
 * retire toujours `ending` pour ne jamais verrouiller la nouvelle branche,
 * et conserve le lien vers la conversation d'origine.
 */
export function buildBranchSimulation(
  sim: SimulationData,
  opts?: {
    baseSnapshot?: SimulationData;
    origin?: OriginRef;
  },
): SimulationData {
  const base = opts?.baseSnapshot ? snapshotSimulation(opts.baseSnapshot) : snapshotSimulation(sim);
  const link: SimulationOriginLink | undefined = opts?.origin?.conversationId
    ? {
        conversationId: opts.origin.conversationId,
        kind: 'branch',
        ...(opts.origin.title?.trim() ? { title: opts.origin.title.trim() } : {}),
        ...(opts.origin.endingResult ? { endingResult: opts.origin.endingResult } : {}),
      }
    : undefined;
  return {
    ...base,
    ending: undefined,
    saves: [],
    originConversation: link,
  };
}

/** Retrouve une conversation par id dans la liste des workspaces. */
export function findConversationLocation<
  TConv extends { id: string; title: string; simulation?: SimulationData },
  TWs extends { id: string; conversations: readonly TConv[] },
>(
  workspaces: readonly TWs[],
  conversationId?: string,
): { workspaceId: string; conversation: TConv } | null {
  if (!conversationId) return null;
  for (const ws of workspaces) {
    const conv = ws.conversations.find((c) => c.id === conversationId);
    if (conv) return { workspaceId: ws.id, conversation: conv };
  }
  return null;
}

/**
 * Conversations issues d'une conversation donnée (branches, nouvelle partie, suite) :
 * celles dont `simulation.originConversation.conversationId` pointe vers `originId`.
 * Sert à retrouver une partie alternative depuis la partie terminée, pour pouvoir
 * rebasculer vers elle au lieu de la croire perdue.
 */
export function listDerivedConversations<
  TConv extends { id: string; title: string; messages?: readonly unknown[]; simulation?: SimulationData; updatedAt?: unknown },
  TWs extends { id: string; conversations: readonly TConv[] },
>(
  workspaces: readonly TWs[],
  originId?: string,
): { workspaceId: string; conversation: TConv; kind: SimulationOriginLink['kind'] }[] {
  if (!originId) return [];
  const out: { workspaceId: string; conversation: TConv; kind: SimulationOriginLink['kind'] }[] = [];
  for (const ws of workspaces) {
    for (const conv of ws.conversations) {
      const link = conv.simulation?.originConversation;
      if (!link || conv.id === originId) continue;
      if (link.conversationId !== originId) continue;
      out.push({ workspaceId: ws.id, conversation: conv, kind: link.kind });
    }
  }
  // La plus récemment modifiée d'abord.
  const ts = (v: unknown) => {
    const t = v instanceof Date ? v.getTime() : Date.parse(String(v ?? ''));
    return Number.isFinite(t) ? t : 0;
  };
  return out.sort((a, b) => ts(b.conversation.updatedAt) - ts(a.conversation.updatedAt));
}

/**
 * Parmi les conversations issues de `originId`, retrouve une branche déjà créée
 * pour le même choix alternatif (même message de départ). Évite de recréer une
 * branche vierge alors que la partie alternative existe déjà.
 */
export function findExistingBranchForChoice<
  TConv extends { id: string; title: string; messages?: readonly { role: string; content: string }[]; simulation?: SimulationData; updatedAt?: unknown },
  TWs extends { id: string; conversations: readonly TConv[] },
>(
  workspaces: readonly TWs[],
  originId: string,
  keptMessages: readonly { id?: string }[],
  originMessages?: readonly { id?: string }[],
): { workspaceId: string; conversation: TConv } | null {
  const derived = listDerivedConversations(workspaces, originId).filter((d) => d.kind === 'branch');
  const lastKeptId = keptMessages.length ? keptMessages[keptMessages.length - 1]?.id : undefined;
  for (const d of derived) {
    const msgs = d.conversation.messages ?? [];
    const idx = msgs.findIndex((m: any) => m.id === lastKeptId);
    // La branche part du même point si elle contient le dernier message conservé
    // et qu'ensuite elle a pris un autre chemin (ou n'a encore rien joué).
    if (idx >= 0 && idx === keptMessages.length - 1) {
      // Branche partie plus loin : le message suivant est encore celui de l'origine.
      const nextOrigin = originMessages?.[keptMessages.length]?.id;
      const nextBranch = (msgs[keptMessages.length] as any)?.id;
      if (nextOrigin && nextBranch && nextOrigin === nextBranch) continue;
      return { workspaceId: d.workspaceId, conversation: d.conversation as TConv };
    }
  }
  return null;
}

const normCmp = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

function clipText(s: string, max: number): string {
  const clean = s.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trim() + '…';
}

/**
 * Extrait des pistes d'objectifs / fins alternatives distinctes depuis le champ
 * libre `world.objectives` (lignes, puces, numéros ou clauses séparées par « ; »).
 */
export function extractObjectiveTracks(objectives?: string): string[] {
  const raw = String(objectives ?? '').trim();
  if (!raw) return [];
  const lines = raw
    .split(/\r?\n|;/)
    .map((l) => l.replace(/^\s*(?:[-*•▪▸]+|\d+[.)])\s*/, '').trim())
    .filter((l) => l.length >= 6);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const key = normCmp(line);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

/**
 * Génère de petites recommandations concrètes de fins alternatives après une
 * victoire, en s'appuyant sur les vraies données du RP :
 * 1. Dilemmes rencontrés avec au moins une option non choisie (clic → branche directe avant le choix)
 * 2. Objectifs / conditions alternatives définis dans `world.objectives`
 * 3. Points de sauvegarde antérieurs à la fin
 * 4. Repli propre et concis (autre persona si dispo, retour avant le dénouement, nouvelle partie).
 */
export function buildAlternativeEndingRecommendations(
  sim: SimulationData,
  messages: readonly EndingMsgLike[],
): AlternativeEndingRecommendation[] {
  if (sim.ending?.result !== 'won') return [];

  const recs: AlternativeEndingRecommendation[] = [];
  const MAX_RECS = 4;

  // 1. Dilemmes avec options non choisies (du plus récent au plus ancien, max 2)
  const choices = effectiveDilemmaChoices(sim.dilemmaChoices, messages as any[]);
  const recentChoices = [...choices].reverse();
  let dilemmaCount = 0;
  for (const d of recentChoices) {
    if (dilemmaCount >= 2 || recs.length >= MAX_RECS) break;
    const chosenKey = normCmp(d.choice);
    const altOption = (d.options ?? []).find((o) => normCmp(o) !== chosenKey && o.trim().length > 0);
    if (!altOption) continue;
    const hasQuestion = d.question.trim().length > 0;
    recs.push({
      id: `dilemma-${d.turn}`,
      badge: 'Dilemme',
      title: `Tenter : « ${clipText(altOption, 68)} »`,
      detail: hasQuestion
        ? `À « ${clipText(d.question, 64)} », tu avais choisi « ${clipText(d.choice, 48)} ».`
        : `Tu avais choisi « ${clipText(d.choice, 56)} » à ce tournant.`,
      action: {
        type: 'branch-dilemma',
        turn: d.turn,
        question: d.question,
        chosenOption: d.choice,
        suggestedOption: altOption,
      },
      actionLabel: 'Rejouer ce choix',
    });
    dilemmaCount += 1;
  }

  // 2. Objectifs / conditions définis dans le scénario (max 2, en privilégiant les pistes alternatives)
  const tracks = extractObjectiveTracks(sim.world?.objectives);
  const altTracks = tracks.filter((t) => /fin|alternativ|secr[eè]t|autre|d[eé]faite|perdu|trahir|refus|ou\b/i.test(t));
  const selectedTracks = (altTracks.length > 0 ? altTracks : tracks.length > 1 ? tracks.slice(1) : []).slice(0, 2);
  const saves: SimulationSave[] = Array.isArray(sim.saves) ? sim.saves : [];
  const earlierSave = saves.find((s) => s.messageCount < messages.length) ?? saves[0];

  for (let i = 0; i < selectedTracks.length && recs.length < MAX_RECS; i++) {
    const track = selectedTracks[i];
    const useSaves = !!earlierSave && i === 0;
    recs.push({
      id: `objective-${i}`,
      badge: 'Objectif du scénario',
      title: clipText(track, 78),
      detail: useSaves
        ? `Reprends depuis la sauvegarde « ${clipText(earlierSave.label, 40)} » pour viser cette issue.`
        : 'Reviens avant le dénouement ou relance une partie pour explorer cette piste.',
      action: useSaves
        ? { type: 'open-saves', saveId: earlierSave.id }
        : i === 0
          ? { type: 'rewind-before-ending' }
          : { type: 'replay-new-game' },
      actionLabel: useSaves ? 'Sauvegardes' : i === 0 ? 'Revenir avant la fin' : 'Nouvelle partie',
    });
  }

  // 3. Point de sauvegarde antérieur à la fin (si pas déjà mis en avant)
  if (earlierSave && !recs.some((r) => r.action.type === 'open-saves') && recs.length < MAX_RECS) {
    recs.push({
      id: `save-${earlierSave.id}`,
      badge: 'Sauvegarde',
      title: `Bifurquer depuis « ${clipText(earlierSave.label, 52)} »`,
      detail: `Reprends à ce point (${earlierSave.messageCount} message${earlierSave.messageCount > 1 ? 's' : ''}) pour provoquer une autre fin.`,
      action: { type: 'open-saves', saveId: earlierSave.id },
      actionLabel: 'Ouvrir',
    });
  }

  // 4. Autre persona disponible (si < 3 recommandations)
  const otherPersonas = (sim.personas ?? []).filter((p) => p.id !== sim.activePersonaId && p.name?.trim());
  if (otherPersonas.length > 0 && recs.length < 3) {
    const other = otherPersonas[0];
    recs.push({
      id: `persona-${other.id}`,
      badge: 'Autre point de vue',
      title: `Rejouer avec ${clipText(other.name, 48)}`,
      detail: 'Lance une nouvelle partie avec un autre persona tout en gardant cette conversation terminée.',
      action: { type: 'replay-new-game' },
      actionLabel: 'Recommencer',
    });
  }

  // 5. Repli concis pour toujours proposer au moins 2 pistes actionnables
  const canRewind = computeRewindBeforeEnding(messages).keepMessageId !== null;
  if (recs.length < 2 && canRewind && !recs.some((r) => r.action.type === 'rewind-before-ending')) {
    recs.push({
      id: 'fallback-rewind',
      badge: 'Autre issue',
      title: 'Tenter un autre choix avant le dénouement',
      detail: 'Annule le dernier tour de fin pour tester une autre réaction et voir une issue différente.',
      action: { type: 'rewind-before-ending' },
      actionLabel: 'Revenir avant la fin',
    });
  }
  if (recs.length < 2 && !recs.some((r) => r.action.type === 'replay-new-game')) {
    recs.push({
      id: 'fallback-replay',
      badge: 'Nouvelle partie',
      title: 'Recommencer avec une autre approche',
      detail: 'Crée une nouvelle partie vierge tout en conservant cette conversation gagnée dans ton historique.',
      action: { type: 'replay-new-game' },
      actionLabel: 'Recommencer',
    });
  }

  return recs.slice(0, MAX_RECS);
}
