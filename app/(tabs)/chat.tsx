import { AIProviderSwitch } from '@/components/feature/AIProviderSwitch';
import { AttachmentChips } from '@/components/feature/AttachmentChips';
import type { ChatAttachmentRef } from '@/contexts/BotContext';
import type { ChatImagePayload } from '@/services/localAI';
import { AI_FILE_ACCEPT_WEB } from '@/services/attachmentExtract';
import {
  CHAT_ATTACHMENTS_MAX,
  browserFilesToRaw,
  buildUserMessageForModel,
  historyLineWithAttachments,
  ingestRawChatFiles,
  readAssetBytes,
  resolveChatAttachments,
  type RawChatFile,
} from '@/services/chatAttachments';
// Powered by OnSpace.AI
// Chat screen — side drawer history + attachment button + response mode selector
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { composerStore } from '@/services/composerStore';
import { ComposerTextInput, ComposerCounter, useComposerHasText } from '@/components/feature/ComposerField';
import { resetSimulationForNewGame } from '@/services/simulationReset';
import {
  View, Text, ScrollView, Pressable,
  TextInput, KeyboardAvoidingView, Platform, ActivityIndicator,
  Animated, Dimensions, Linking, NativeSyntheticEvent, NativeScrollEvent,
  ImageBackground,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome } from '@expo/vector-icons';
import { useBot } from '@/hooks/useBot';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useProfile, getRoleplaySettings, getGeneralSettings } from '@/contexts/ProfileContext';
import { RoleplayReportSheet } from '@/components/feature/RoleplayReportSheet';
import {
  addRoleplayReport, buildExamineSystem, buildExamineUser, buildRegenerationBlock, buildReportsReminder,
  cleanExamineOutput, makeReportId, previousTurnsBefore, type ReportKind, type RoleplayReport,
} from '@/services/roleplayReports';
import { chatScrollAction, isNearBottom } from '@/services/generalSettings';
import { ChatBubble, IconButton } from '@/components';
import { MarkdownView } from '@/components/feature/Markdown';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import { sendChatMessage } from '@/services/chatService';
import { LocalQueueCancelled, beginNarration, serverKey } from '@/services/localQueue';
import { cleanModelReply, stripHistoryMarkers } from '@/services/historyMarker';
import { buildProofreadSystem, buildProofreadUser, chooseProofreadResult } from '@/services/roleplayProofread';
import { enforceReplyLimit, roleplayMaxTokens } from '@/services/roleplayLength';
import { useAlert } from '@/template';
import { useLanguage } from '@/contexts/LanguageContext';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { useToast } from '@/contexts/ToastContext';
import { useCommandPalette } from '@/contexts/CommandPaletteContext';
import { useAppData } from '@/contexts/AppDataContext';
import { SyncIndicator } from '@/components/feature/SyncIndicator';
import { WorkspaceSidePanel } from '@/components/feature/WorkspaceSidePanel';
import { DragLayer } from '@/components/feature/dnd';
import { ResizeHandle } from '@/components/feature/ResizeHandle';
import { ThinkingCard } from '@/components/feature/ThinkingCard';
import { getActiveCapabilities, type AgentCapability } from '@/services/agentCapabilities';
import {
  parseToolCalls, stripToolCalls, executeClientTool, formatToolResults,
  parseQuestionnaire, stripQuestionnaire,
  type ClientToolCall, type ToolOutcome,
} from '@/services/agentClientTools';
import type { QuestionnaireAnswer } from '@/components/feature/QuestionnaireCard';
import { QuestionnaireCard } from '@/components/feature/QuestionnaireCard';
import { recordDiag } from '@/services/diagnostics';
import { AGENT_TOOLS, CONNECTOR_PRESETS } from '@/constants/config';
import { resolveGitHubToken, vaultWriteFile } from '@/services/vaultService';
import { downloadText, buildConversationMarkdown } from '@/services/exportService';
import NewConversationModal from '@/components/feature/NewConversationModal';
import { syncWelcomeMessage } from '@/services/simulationWelcome';
import SimulationSetupScreen, { type SimulationSetupMode } from '@/components/feature/SimulationSetupScreen';
import { SimulationFeatureScreen } from '@/components/feature/SimulationFeatureScreen';
import { PhoneFrame, PhoneLockScreen, PhoneHomeScreen, PhoneSimpleApp, PhoneMessagesApp } from '@/components/feature/SimulationPhone';
import { SimulationNeedsScreen } from '@/components/feature/SimulationNeedsScreen';
import { listKnowledgeFolderOptions } from '@/types/simulationKnowledge';
import { aliasList, decideAutoMemoryPass, isFirstAiReply, namesWithAliases } from '@/types/simulationMemory';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { createRuleRenderer } from '@/services/roleplayRules';
import { buildModeInjection, buildTasksInjection, chatLangRuleId } from '@/services/chatPrompts';
import { collectSpeakerCandidates } from '@/services/unknownSpeakerMemory';
import { recordChange, undoChange, confirmChange, stateOfChange, undoChangesForMessages, reconcileChanges, type SceneChange } from '@/services/sceneChanges';
import { applyDeathDetection } from '@/services/sceneAutomation';
import { executeSceneCommand, splitCommandMessage, type ParsedSceneCommand } from '@/services/sceneCommands';
import { checkNarrationLanguage, narrationLanguageLine } from '@/services/narrationLanguageCheck';
import { checkReplyCoherence, coherenceLine } from '@/services/replyCoherence';
import { extractCommandTags, stripCommandTagsForDisplay } from '@/services/sceneCommandTags';
import { SceneCommandsSheet } from '@/components/feature/SceneCommandsSheet';
import {
  isSystemIndicator, withoutSystemIndicators,
  memoryPassIndicatorLines, manualEditIndicator, statusChangeIndicatorLines, lineWithChangeRef, countStoryMessages, lineWithRegenRef, mergedIndicatorContentAt,
} from '@/services/systemIndicators';
import { isTenseScene, selectPresentCharacters, narrationLanguageName } from '@/services/roleplayNarration';
import { planRegeneration, isStaleGenerationLock, isStoryMarker, CONTINUE_INSTRUCTION } from '@/services/regeneration';
import { parseDilemma, DILEMMA_PREFIX, effectiveDilemmaChoices, recordDilemmaChoice, withDilemmaCard } from '@/types/simulationDilemma';
import { parseEnding } from '@/types/simulationEnding';
import {
  clearSimulationEnding,
  computeRewindBeforeEnding,
  shouldClearEndingOnDelete,
  buildReplaySimulation,
  buildBranchSimulation,
  buildAlternativeEndingRecommendations,
  findConversationLocation,
  listDerivedConversations,
  findExistingBranchForChoice,
  type AlternativeEndingAction,
} from '@/services/simulationEndingActions';
import { AlternativeEndingsCard } from '@/components/feature/AlternativeEndingsCard';
import { sortConversationsForHistory, moveItem, dropIndexForPointer } from '@/services/conversationOrder';
import { DragHandle, DropTarget, conversationDragIsWeb, type DragItem, type RowLayout } from '@/components/feature/ConversationDrag';
import { generateContinuationSummary ,
  generateOrRefreshMemory,
  applyManualMemoryEdit,
  memoryItemContentChanged,
  addManualMemoryItem,
  removeMemoryItem,
  seedMemoryFromWorld,
  keepMemoryAvatars,
} from '@/services/simulationMemory';
import { SimulationSavesScreen } from '@/components/feature/SimulationSavesScreen';
import { makeSave, nearestSaveAtOrBefore, snapshotSimulation, SIMULATION_SAVES_MAX, type SimulationSave } from '@/types/simulationSaves';
import { NEED_META, emptyNeeds, decayNeeds, newlyCriticalNeeds } from '@/types/simulationNeeds';
import { SimulationMemoryScreen } from '@/components/feature/SimulationMemoryScreen';
import { Toggle } from '@/components/ui/Toggle';
import type { ConversationKind, SimulationFeatureId, SimulationFeatures, SimulationThemeId } from '@/types/simulation';
import {
  getActivePersona,
  SIMULATION_FEATURE_META,
  emptySimulationFeatures,
  emptyFeatureContent,
  countUnreadMessages,
  countNewFeatureItems,
  markFeatureSeen,
  resolveMemoryWikilink,
  normalizeMemoryKey,
  parseAttachmentLevel,
  emptySimulationMemory,
  markMemoryItemSeen,
  memoryHasUnseen,
  toggleMemoryPin,
  MEMORY_PIN_MAX,
  listPinnedMemoryItems,
  SIMULATION_THEME_META,
  resolveSimulationThemeColors,
  simulationThemeLabel,
  normalizeNarrationLanguage,
} from '@/types/simulation';
import { Image } from 'expo-image';
import {
  parseClock, TIME_MARKER_PREFIX, parseTimeMarker, advanceClock, clockDayChanged, formatClockFr, defaultClock, stripTimeMarker,
} from '@/types/simulationClock';
import { NarrationRadar } from '@/components/feature/NarrationRadar';
import {
  NARRATION_STYLES,
  NARRATION_AXES,
  getNarrationStyle,
  DEFAULT_NARRATION_STYLE_ID,
} from '@/types/simulationNarrationStyles';

const SCREEN_WIDTH = Dimensions.get('window').width;
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 340);

/** Brouillon conservé par conversation (web/desktop) — survive à un refresh. */
const draftKey = (wsId: string, convId: string) => `promptez.draft.${wsId}.${convId}`;

/** Bascule « Outils IA » requise pour chaque outil client : un outil désactivé
 *  ne s'exécute PAS (l'IA reçoit l'explication au lieu d'un résultat). */
const TOOL_TOGGLES: Record<string, string> = {
  lire_fichier: 'file_read',
  ecrire_fichier: 'file_read',
  executer_js: 'code_exec',
  lire_fichier_github: 'file_read',
};

/** Ouvre une URL externe sans crasher sur natif (window n'existe pas hors web) */
function openExternal(url?: string) {
  if (!url) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener');
  } else {
    Linking.openURL(url).catch(() => {});
  }
}

/** Texte de streaming throttlé : le markdown n'est ré-analysé qu'à intervalle
 *  régulier (le parsing à chaque token serait trop coûteux sur mobile). */
function useThrottledText(value: string, ms = 200): string {
  const [shown, setShown] = useState(value);
  const latest = useRef(value);
  latest.current = value;
  const active = value !== '';
  useEffect(() => {
    if (!active) return;
    setShown(latest.current);
    const id = setInterval(() => setShown(latest.current), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return shown;
}

// Libellés conviviaux des outils agent — les capacités affichées dans le
// popover « + » viennent désormais de services/agentCapabilities.ts (source
// de vérité partagée avec le prompt système).

// ─── Response Modes ───────────────────────────────────────────────────────────
type ResponseMode = 'auto' | 'normal' | 'quick' | 'deep';
const RESPONSE_MODES: { id: ResponseMode; label: string; icon: string; desc: string; color: string; tempMod: number; tokensMod: number }[] = [
  { id: 'auto',   label: 'Auto',       icon: 'auto-awesome',   desc: 'Adapte la longueur au contexte',    color: '#3D7EFF', tempMod: 0,     tokensMod: 0 },
  { id: 'normal', label: 'Normal',     icon: 'chat-bubble',    desc: 'Réponse équilibrée',                color: '#00CC6A', tempMod: 0,     tokensMod: 0 },
  { id: 'quick',  label: 'Rapide',     icon: 'flash-on',       desc: 'Réponse courte et directe',         color: '#FFB800', tempMod: -0.2,  tokensMod: -1024 },
  { id: 'deep',   label: 'Réfléchie',  icon: 'psychology',     desc: 'Analyse approfondie, raisonnement visible',  color: '#9B59B6', tempMod: +0.15, tokensMod: +2048 },
];

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diff = now.getTime() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return "À l'instant";
  if (mins < 60) return `Il y a ${mins} min`;
  if (hours < 24) return `Il y a ${hours}h`;
  return `Il y a ${days}j`;
}

// ─── Activity feed (before the answer) ────────────────────────────────────────
export type ActivityStatus = 'running' | 'done';
export interface ChatActivity { key: string; label: string; icon: string; status: ActivityStatus; detail?: string }

// Flux d'activités SANS bulle : liste plate en filigrane sous l'avatar,
// avec une ligne de détail (fichier concerné, taille, extrait de console…).
function ActivityFeed({ activities }: { activities: ChatActivity[] }) {
  const C = useThemeColors();
  if (activities.length === 0) return null;
  return (
    <View style={{ gap: 6, marginBottom: Spacing.sm, paddingLeft: Spacing.xs }}>
      {activities.map(a => (
        <View key={a.key}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
            {a.status === 'running'
              ? <ActivityIndicator size="small" color={C.accent} />
              : <MaterialIcons name="check-circle" size={14} color="#00CC6A" />}
            <MaterialIcons name={a.icon as any} size={13} color={a.status === 'running' ? C.accent : C.textMuted} />
            <Text style={{ fontSize: FontSize.xs, color: a.status === 'running' ? C.accent : C.textSecondary, fontWeight: a.status === 'running' ? '600' : '400' }} numberOfLines={1}>
              {a.label}
            </Text>
          </View>
          {a.detail ? (
            <Text style={{ marginLeft: 38, marginTop: 1, fontSize: 10, lineHeight: 14, color: C.textMuted, fontFamily: 'monospace' }} numberOfLines={3}>
              {a.detail}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

// ─── Plus popover (mini-panel above the + button) ─────────────────────────────
function PlusPopover({
  visible, onClose, onPickFile, onPickImage, responseMode, onChangeMode,
  capabilities, connectedApps, onToggleConnectedApp, agentTools, onToggleAgentTool, bottomInset,
}: {
  visible: boolean;
  onClose: () => void;
  onPickFile: () => void;
  onPickImage: () => void;
  responseMode: ResponseMode;
  onChangeMode: (m: ResponseMode) => void;
  capabilities: AgentCapability[];
  connectedApps: { id: string; presetId?: string; name: string; description: string; enabled: boolean; webhookUrl?: string }[];
  onToggleConnectedApp: (id: string, enabled: boolean) => void;
  agentTools: { id: string; enabled: boolean }[];
  onToggleAgentTool: (id: string) => void;
  bottomInset: number;
}) {
  const C = useThemeColors();
  if (!visible) return null;
  return (
    <View style={{ position: 'absolute', inset: 0, zIndex: 200 }} pointerEvents="box-none">
      <Pressable style={{ flex: 1 }} onPress={onClose} />
      <View style={{ position: 'absolute', left: Spacing.sm, bottom: bottomInset + 76,
        width: 320, maxHeight: 560, backgroundColor: C.bgCard, borderRadius: Radius.lg,
        borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm,
        shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 }}>
        <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled>
        {/* Joindre + mode de réponse */}
        <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
          {[
            { icon: 'upload-file', label: 'Fichier', color: '#3D7EFF', onPress: () => { onClose(); setTimeout(onPickFile, 250); } },
            { icon: 'image', label: 'Image', color: '#00CC6A', onPress: () => { onClose(); setTimeout(onPickImage, 250); } },
          ].map(b => (
            <Pressable key={b.label} onPress={b.onPress} style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.sm + 2, borderRadius: Radius.md, borderWidth: 1, borderColor: b.color + '44', backgroundColor: b.color + '12' }, pressed && { opacity: 0.7 }]}>
              <MaterialIcons name={b.icon as any} size={18} color={b.color} />
              <Text style={{ fontSize: FontSize.sm, color: b.color, fontWeight: '700' }}>{b.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Mode de réponse — chips compactes */}
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {RESPONSE_MODES.map(m => {
            const active = responseMode === m.id;
            return (
              <Pressable key={m.id} onPress={() => onChangeMode(m.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1, borderColor: active ? m.color + '88' : C.border, backgroundColor: active ? m.color + '18' : C.bgCardAlt }}>
                <MaterialIcons name={m.icon as any} size={13} color={active ? m.color : C.textMuted} />
                <Text style={{ fontSize: FontSize.xs, color: active ? m.color : C.textSecondary, fontWeight: '600' }}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ height: 1, backgroundColor: C.border }} />

        {/* Capacités RÉELLES de l'agent — source de vérité partagée (agentCapabilities) */}
        <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 }}>Capacités de l’agent</Text>
        <View style={{ gap: 2 }}>
          {capabilities.map(c => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 6, paddingHorizontal: Spacing.xs }}>
              <View style={{ width: 26, height: 26, borderRadius: Radius.sm, backgroundColor: C.accent + '22', alignItems: 'center', justifyContent: 'center' }}>
                <MaterialIcons name={(c.icon as any) || 'check'} size={14} color={C.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '600' }}>{c.label}</Text>
                <Text style={{ fontSize: 10, color: C.textMuted }} numberOfLines={2}>{c.description}</Text>
              </View>
              <MaterialIcons name="check-circle" size={15} color="#00CC6A" />
            </View>
          ))}
          {capabilities.length === 0 ? (
            <Text style={{ fontSize: FontSize.sm, color: C.textMuted, paddingVertical: 4 }}>
              Aucune capacité active — ajoutez des fichiers, des tâches ou connectez un service.
            </Text>
          ) : null}

          {/* Connecteurs — mêmes presets que le Builder (source de vérité partagée) */}
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginTop: Spacing.xs }}>Connecteurs</Text>
          <View style={{ gap: 2 }}>
            {CONNECTOR_PRESETS.map(p => {
              const existing = connectedApps.find(a => a.id === p.id || a.presetId === p.id);
              const enabled = existing?.enabled ?? false;
              const ghToken = p.id === 'github' ? resolveGitHubToken(connectedApps) : null;
              const connected = p.id === 'supabase' ? enabled : enabled && !!ghToken;
              return (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 6, paddingHorizontal: Spacing.xs }}>
                  <View style={{ width: 26, height: 26, borderRadius: Radius.sm, backgroundColor: connected ? '#00CC6A' + '22' : C.bgCardAlt, alignItems: 'center', justifyContent: 'center' }}>
                    <FontAwesome name={p.icon as any} size={14} color={connected ? '#00CC6A' : C.textMuted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: FontSize.sm, color: enabled ? C.textPrimary : C.textMuted, fontWeight: '600' }}>
                      {p.label}
                      <Text style={{ fontSize: 10, fontWeight: '700', color: connected ? '#00CC6A' : C.warning }}> {connected ? '· Connecté' : enabled ? '· À connecter' : ''}</Text>
                    </Text>
                    <Text style={{ fontSize: 10, color: C.textMuted }} numberOfLines={1}>{p.description}</Text>
                  </View>
                  {p.id === 'github' && enabled && !ghToken ? (
                    <Pressable
                      onPress={() => openExternal((p as any).connectUrl)}
                      style={({ pressed }) => [{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.pill, backgroundColor: '#24292F' }, pressed && { opacity: 0.8 }]}
                    >
                      <Text style={{ fontSize: 10, color: '#fff', fontWeight: '700' }}>Connecter</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => onToggleConnectedApp(p.id, !enabled)}
                      hitSlop={6}
                      style={{ width: 34, height: 19, borderRadius: 10, backgroundColor: enabled ? '#00CC6A' : C.bgCardAlt, borderWidth: 1, borderColor: enabled ? '#00CC6A' : C.border, justifyContent: 'center', paddingHorizontal: 2 }}
                      accessibilityLabel={enabled ? `Désactiver ${p.label}` : `Activer ${p.label}`}
                    >
                      <View style={{ width: 15, height: 15, borderRadius: 8, backgroundColor: enabled ? '#fff' : C.textMuted, alignSelf: enabled ? 'flex-end' : 'flex-start' }} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>

          {/* Outils IA — bascules synchronisées avec le Builder */}
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginTop: Spacing.xs }}>Outils IA</Text>
          <View style={{ gap: 2 }}>
            {AGENT_TOOLS.map(t => {
              const state = agentTools.find(x => x.id === t.id);
              const enabled = state?.enabled ?? false;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onToggleAgentTool(t.id)}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 6, paddingHorizontal: Spacing.xs, borderRadius: Radius.sm }, pressed && { opacity: 0.7 }]}
                >
                  <View style={{ width: 26, height: 26, borderRadius: Radius.sm, backgroundColor: enabled ? C.accent + '22' : C.bgCardAlt, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialIcons name={t.icon as any} size={14} color={enabled ? C.accent : C.textMuted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text style={{ fontSize: FontSize.sm, color: enabled ? C.textPrimary : C.textMuted, fontWeight: '600' }}>{t.label}</Text>
                      {(t as any).soon ? (
                        <View style={{ paddingHorizontal: 5, paddingVertical: 1, borderRadius: Radius.pill, backgroundColor: C.warning + '22', borderWidth: 1, borderColor: C.warning + '55' }}>
                          <Text style={{ fontSize: 8, color: C.warning, fontWeight: '700' }}>À VENIR</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 10, color: C.textMuted }} numberOfLines={1}>{t.description}</Text>
                  </View>
                  <View style={{ width: 34, height: 19, borderRadius: 10, backgroundColor: enabled ? C.accent : C.bgCardAlt, borderWidth: 1, borderColor: enabled ? C.accent : C.border, justifyContent: 'center', paddingHorizontal: 2 }}>
                    <View style={{ width: 15, height: 15, borderRadius: 8, backgroundColor: enabled ? '#fff' : C.textMuted, alignSelf: enabled ? 'flex-end' : 'flex-start' }} />
                  </View>
                </Pressable>
              );
            })}
          </View>
          </View>
          </ScrollView>
        </View>
      </View>
  );
}


/** Panneau « + » Simulation : soulève le bas avec les actions Roleplay. */
function SimulationPlusPanel({
  view, onChangeView, onReset, onPersona, onRoleplay, onSelectModel, currentModelId,
  features, onToggleFeature, onOpenFeature, unreadMessagesCount = 0, featureNewCounts,
  themeId, onSelectTheme, themeBackgroundUri, onPickThemeBackground, onClearThemeBackground, onOpenSaves, C,
}: {
  onOpenSaves: () => void;
  view: 'menu' | 'models' | 'features' | 'theme';
  onChangeView: (v: 'menu' | 'models' | 'features' | 'theme') => void;
  onReset: () => void;
  onPersona: () => void;
  onRoleplay: () => void;
  onSelectModel: (id: string) => void;
  currentModelId: string;
  features: SimulationFeatures;
  onToggleFeature: (id: SimulationFeatureId) => void;
  onOpenFeature: (id: SimulationFeatureId) => void;
  unreadMessagesCount?: number;
  featureNewCounts?: Partial<Record<SimulationFeatureId, number>>;
  themeId: SimulationThemeId;
  onSelectTheme: (id: SimulationThemeId) => void;
  themeBackgroundUri?: string;
  onPickThemeBackground: () => void;
  onClearThemeBackground: () => void;
  C: ReturnType<typeof useThemeColors>;
}) {
  const ACCENT = '#9B59B6';
  const featureIds = Object.keys(SIMULATION_FEATURE_META) as SimulationFeatureId[];
  const enabledFeatures = featureIds.filter((id) => features[id]);
  const [compareStyleId, setCompareStyleId] = useState<string | null>(null);

  if (view === 'models') {
    const sel = getNarrationStyle(currentModelId);
    const cmp = compareStyleId && compareStyleId !== sel.id ? getNarrationStyle(compareStyleId) : null;
    const CMP = '#3BA7FF';
    return (
      <View style={{
        backgroundColor: C.bgCard, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg,
        borderTopWidth: 1, borderColor: C.border, paddingTop: Spacing.sm, paddingHorizontal: Spacing.md,
        paddingBottom: Spacing.sm, gap: Spacing.sm, maxHeight: 520,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <Pressable onPress={() => onChangeView('menu')} hitSlop={8} style={{ padding: 4 }}>
            <MaterialIcons name="arrow-back" size={20} color={C.textSecondary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: C.textPrimary }}>Styles de narration</Text>
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>Influence le déroulement — le modèle IA reste le même</Text>
          </View>
        </View>
        <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center' }}>
            <NarrationRadar
              size={230}
              gridColor={C.textMuted}
              labelColor={C.textSecondary}
              series={[
                ...(cmp ? [{ scores: cmp.scores, color: CMP, fillOpacity: 0.15 }] : []),
                { scores: sel.scores, color: ACCENT, fillOpacity: 0.3 },
              ]}
            />
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted, textAlign: 'center' }}>
              <Text style={{ color: ACCENT, fontWeight: '800' }}>● {sel.name}</Text>
              {cmp ? <Text style={{ color: CMP, fontWeight: '800' }}>{'   '}● {cmp.name}</Text> : '   (appuie sur ⇄ pour comparer)'}
            </Text>
            <View style={{ alignSelf: 'stretch', marginTop: 6, marginBottom: Spacing.sm }}>
              {NARRATION_AXES.map((ax) => (
                <Text key={ax.key} style={{ fontSize: 10, color: C.textMuted }}>
                  {ax.label} : <Text style={{ color: ACCENT, fontWeight: '700' }}>{sel.scores[ax.key]}/5</Text>
                  {cmp ? <Text style={{ color: CMP, fontWeight: '700' }}>{'  '}{cmp.scores[ax.key]}/5</Text> : null}
                </Text>
              ))}
            </View>
          </View>
          {NARRATION_STYLES.map((st) => {
            const active = st.id === sel.id;
            const comparing = cmp?.id === st.id;
            return (
              <View
                key={st.id}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                  paddingVertical: 8, paddingHorizontal: Spacing.sm, borderRadius: Radius.md, marginBottom: 4,
                  backgroundColor: active ? ACCENT + '18' : 'transparent',
                  borderWidth: 1, borderColor: comparing ? CMP + '88' : 'transparent',
                }}
              >
                <Pressable
                  onPress={() => onSelectModel(st.id)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}
                  accessibilityLabel={`Choisir le style ${st.name}`}
                >
                  <NarrationRadar size={44} showLabels={false} gridColor={C.textMuted} series={[{ scores: st.scores, color: active ? ACCENT : C.textSecondary }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: FontSize.body, fontWeight: '700', color: active ? ACCENT : C.textPrimary }}>{st.name}</Text>
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted }} numberOfLines={2}>{st.description}</Text>
                  </View>
                  {active ? <MaterialIcons name="check" size={18} color={ACCENT} /> : null}
                </Pressable>
                {!active ? (
                  <Pressable
                    onPress={() => setCompareStyleId(comparing ? null : st.id)}
                    hitSlop={8}
                    accessibilityLabel={`Comparer avec ${st.name}`}
                    style={{ padding: 6 }}
                  >
                    <MaterialIcons name="compare-arrows" size={20} color={comparing ? CMP : C.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  if (view === 'features') {
    return (
      <View style={{
        backgroundColor: C.bgCard, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg,
        borderTopWidth: 1, borderColor: C.border, paddingTop: Spacing.sm, paddingHorizontal: Spacing.md,
        paddingBottom: Spacing.sm, gap: Spacing.sm, maxHeight: 420,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <Pressable onPress={() => onChangeView('menu')} hitSlop={8} style={{ padding: 4 }}>
            <MaterialIcons name="arrow-back" size={20} color={C.textSecondary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: C.textPrimary }}>
              Fonctionnalités complémentaires
            </Text>
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
              Active les interfaces utiles à ce roleplay
            </Text>
          </View>
        </View>
        <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {featureIds.map((id) => {
            const meta = SIMULATION_FEATURE_META[id];
            const on = !!features[id];
            return (
              <View
                key={id}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                  paddingVertical: 10, paddingHorizontal: Spacing.sm,
                  borderRadius: Radius.md,
                  backgroundColor: on ? ACCENT + '12' : 'transparent',
                  marginBottom: 4,
                }}
              >
                <Pressable
                  onPress={() => { if (on) onOpenFeature(id); }}
                  disabled={!on}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !on }}
                  accessibilityLabel={on ? `Ouvrir ${meta.label}` : meta.label}
                >
                  <View style={{
                    width: 36, height: 36, borderRadius: Radius.md,
                    backgroundColor: (on ? ACCENT : C.textMuted) + '18',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <MaterialIcons name={meta.icon as any} size={20} color={on ? ACCENT : C.textMuted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: FontSize.body, fontWeight: '700', color: on ? C.textPrimary : C.textSecondary }}>
                        {meta.label}
                      </Text>
                      {(featureNewCounts?.[id] ?? 0) > 0 || (id === 'messages' && unreadMessagesCount > 0) ? (
                        <View style={{
                          minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5,
                          backgroundColor: C.error, alignItems: 'center', justifyContent: 'center',
                        }}>
                          <Text style={{ fontSize: 10, color: '#fff', fontWeight: '800' }}>
                            {(featureNewCounts?.[id] ?? 0) > 9 ? '9+' : (featureNewCounts?.[id] ?? unreadMessagesCount)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted }} numberOfLines={2}>
                      {meta.description}
                    </Text>
                  </View>
                  {on ? <MaterialIcons name="chevron-right" size={20} color={C.textMuted} /> : null}
                </Pressable>
                <Toggle value={on} onToggle={() => onToggleFeature(id)} />
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  if (view === 'theme') {
    return (
      <View style={{
        backgroundColor: C.bgCard, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg,
        borderTopWidth: 1, borderColor: C.border, paddingTop: Spacing.sm, paddingHorizontal: Spacing.md,
        paddingBottom: Spacing.sm, gap: Spacing.sm, maxHeight: 420,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <Pressable onPress={() => onChangeView('menu')} hitSlop={8} style={{ padding: 4 }}>
            <MaterialIcons name="arrow-back" size={20} color={C.textSecondary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: C.textPrimary }}>
              Thème
            </Text>
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
              Couleurs des bulles et du fond — cette conversation seulement
            </Text>
          </View>
        </View>
        <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {SIMULATION_THEME_META.map((meta) => {
            const active = meta.id === themeId;
            return (
              <Pressable
                key={meta.id}
                onPress={() => onSelectTheme(meta.id)}
                style={({ pressed }) => [{
                  flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                  paddingVertical: 12, paddingHorizontal: Spacing.sm,
                  borderRadius: Radius.md,
                  backgroundColor: active ? ACCENT + '18' : 'transparent',
                  marginBottom: 4,
                }, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Thème ${meta.label}`}
              >
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {meta.swatches.map((hex, i) => (
                    <View
                      key={`${meta.id}-${i}`}
                      style={{
                        width: 22, height: 22, borderRadius: 11,
                        backgroundColor: hex,
                        borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
                      }}
                    />
                  ))}
                </View>
                <Text style={{ flex: 1, fontSize: FontSize.body, fontWeight: '700', color: active ? ACCENT : C.textPrimary }}>
                  {meta.label}
                </Text>
                {active ? <MaterialIcons name="check" size={18} color={ACCENT} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={{
          marginTop: Spacing.xs, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: C.border, gap: Spacing.sm,
        }}>
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontWeight: '700' }}>
            ARRIÈRE-PLAN PERSONNALISÉ
          </Text>
          <Pressable
            onPress={onPickThemeBackground}
            style={({ pressed }) => [{
              flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
              paddingVertical: 12, paddingHorizontal: Spacing.sm, borderRadius: Radius.md,
              backgroundColor: themeBackgroundUri ? ACCENT + '18' : C.bgCardAlt,
              borderWidth: 1, borderColor: themeBackgroundUri ? ACCENT + '66' : C.border,
            }, pressed && { opacity: 0.85 }]}
          >
            <MaterialIcons name="image" size={20} color={ACCENT} />
            <Text style={{ flex: 1, fontSize: FontSize.body, fontWeight: '700', color: C.textPrimary }}>
              {themeBackgroundUri ? 'Changer l’image…' : 'Importer mon arrière-plan…'}
            </Text>
          </Pressable>
          {themeBackgroundUri ? (
            <Pressable onPress={onClearThemeBackground} style={{ paddingVertical: 6, paddingHorizontal: Spacing.sm }}>
              <Text style={{ fontSize: FontSize.sm, color: C.error, fontWeight: '700' }}>Retirer l’arrière-plan</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  const items: { key: string; icon: React.ComponentProps<typeof MaterialIcons>['name']; label: string; desc: string; onPress: () => void; danger?: boolean }[] = [
    {
      key: 'reset',
      icon: 'restart-alt',
      label: 'Réinitialiser le roleplay',
      desc: 'Efface les messages et la mémoire de la partie, rouvre la page de création',
      danger: true,
      onPress: onReset,
    },
    {
      key: 'persona',
      icon: 'person',
      label: 'Persona',
      desc: 'Liste et édition de tes personnages joueur',
      onPress: onPersona,
    },
    {
      key: 'roleplay',
      icon: 'public',
      label: 'Roleplay',
      desc: 'Monde, introduction, bienvenue, contexte, règles…',
      onPress: onRoleplay,
    },
    {
      key: 'models',
      icon: 'smart-toy',
      label: 'Styles de narration',
      desc: 'Équilibré, intrigue, émotion… (radar comparatif)',
      onPress: () => onChangeView('models'),
    },
    {
      key: 'theme',
      icon: 'palette',
      label: 'Thème',
      desc: simulationThemeLabel(themeId),
      onPress: () => onChangeView('theme'),
    },
    {
      key: 'saves',
      icon: 'bookmarks',
      label: 'Sauvegardes & branches',
      desc: 'Point de sauvegarde, restaurer, brancher l’histoire',
      onPress: onOpenSaves,
    },
    {
      key: 'features',
      icon: 'extension',
      label: 'Fonctionnalités complémentaires',
      desc: enabledFeatures.length
        ? `${enabledFeatures.length} module${enabledFeatures.length > 1 ? 's' : ''} actif${enabledFeatures.length > 1 ? 's' : ''}`
        : 'Inventaire, album, compétences, messages…',
      onPress: () => onChangeView('features'),
    },
  ];

  // Accès rapide aux modules déjà activés
  for (const id of enabledFeatures) {
    const meta = SIMULATION_FEATURE_META[id];
    items.push({
      key: `open-${id}`,
      icon: meta.icon as any,
      label: meta.label,
      desc: 'Ouvrir le module',
      onPress: () => onOpenFeature(id),
    });
  }

  return (
    <View style={{
      backgroundColor: C.bgCard, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg,
      borderTopWidth: 1, borderColor: C.border, paddingTop: Spacing.md, paddingHorizontal: Spacing.md,
      paddingBottom: Spacing.sm, gap: 4, maxHeight: 420,
    }}>
      <Text style={{ fontSize: FontSize.xs, color: ACCENT, fontWeight: '800', letterSpacing: 0.6, marginBottom: 4 }}>
        ROLEPLAY
      </Text>
      <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {items.map((item) => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            style={({ pressed }) => [{
              flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
              paddingVertical: 12, paddingHorizontal: Spacing.sm, borderRadius: Radius.md,
            }, pressed && { backgroundColor: C.bgCardAlt }]}
          >
            <View style={{
              width: 36, height: 36, borderRadius: Radius.md,
              backgroundColor: (item.danger ? C.error : ACCENT) + '18',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <MaterialIcons name={item.icon} size={20} color={item.danger ? C.error : ACCENT} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: FontSize.body, fontWeight: '700', color: item.danger ? C.error : C.textPrimary }}>
                {item.label}
              </Text>
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{item.desc}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={C.textMuted} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

// ─── Side Drawer ──────────────────────────────────────────────────────────────
function SideDrawer({
  open,
  onClose,
  activeWorkspace,
  workspaces,
  setActiveWorkspace,
  setActiveConversation,
  onRequestUnassignedConversation,
  onRequestNewConversation,
  removeConversation,
  renameConversation,
  toggleConversationPinned,
  reorderConversations,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  activeWorkspace: any;
  workspaces: any[];
  setActiveWorkspace: (id: string) => void;
  setActiveConversation: (wsId: string, convId: string) => void;
  onRequestUnassignedConversation: () => void;
  onRequestNewConversation: (wsId: string) => void;
  removeConversation: (wsId: string, convId: string) => void;
  renameConversation: (wsId: string, convId: string, name: string) => void;
  toggleConversationPinned: (wsId: string, convId: string, pinned: boolean) => void;
  reorderConversations: (wsId: string, pinnedGroup: boolean, orderedIds: string[]) => void;
  onNavigate: (wsId: string, convId?: string) => void;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  // Largeur ajustable à la souris (poignée sur le bord droit), persistée
  const [drawerW, setDrawerW] = useState<number>(() => {
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return DRAWER_WIDTH;
    const v = parseInt(localStorage.getItem('promptez.drawerWidth') ?? '', 10);
    return Number.isFinite(v) ? Math.min(720, Math.max(260, v)) : DRAWER_WIDTH;
  });
  const drawerWRef = useRef(drawerW);
  drawerWRef.current = drawerW;
  // L'offset part de la largeur RÉELLE : sinon (offset -340 vs largeur 500)
  // un bout du tiroir fermé dépasse à l'écran — le « bug » de superposition.
  const slideAnim = useRef(new Animated.Value(-drawerW)).current;
  useEffect(() => {
    if (!open) slideAnim.setValue(-drawerW);
  }, [drawerW]);
  const { showAlert } = useAlert();

  // Renaming
  const [renamingConvKey, setRenamingConvKey] = useState<{ wsId: string; convId: string } | null>(null);
  const [renameVal, setRenameVal] = useState('');

  // ── Glisser-déposer des conversations ──
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const dragItemRef = useRef<DragItem | null>(null);
  /** Position d'insertion visée : index de ligne du groupe + avant/après */
  const [dropHint, setDropHint] = useState<{ index: number; after: boolean } | null>(null);
  const dropHintRef = useRef<{ index: number; after: boolean } | null>(null);
  const groupRowsRef = useRef<Record<string, RowLayout[]>>({});
  const groupNodeRef = useRef<Record<string, any>>({});
  const groupPageYRef = useRef<Record<string, number>>({});
  const [listScrollLocked, setListScrollLocked] = useState(false);
  const groupKey = (wsId: string, pinned: boolean) => wsId + (pinned ? '::pin' : '::rest');
  const setHint = (h: { index: number; after: boolean } | null) => {
    const cur = dropHintRef.current;
    if ((cur?.index ?? -1) === (h?.index ?? -1) && (cur?.after ?? false) === (h?.after ?? false)) return;
    dropHintRef.current = h;
    setDropHint(h);
  };
  const beginDrag = (item: DragItem) => {
    dragItemRef.current = item;
    setDragItem(item);
    setHint(null);
  };
  const finishDrag = (commit: boolean) => {
    const item = dragItemRef.current;
    const hint = dropHintRef.current;
    dragItemRef.current = null;
    dropHintRef.current = null;
    setDragItem(null);
    setDropHint(null);
    setListScrollLocked(false);
    if (!commit || !item || !hint) return;
    const rows = displayedGroupsRef.current[groupKey(item.wsId, item.pinned)] ?? [];
    const ids = rows.map((c: any) => c.id);
    const from = ids.indexOf(item.convId);
    if (from < 0) return;
    let insertAt = hint.index + (hint.after ? 1 : 0);
    if (from < insertAt) insertAt -= 1;
    const next = moveItem(ids, from, insertAt);
    if (next !== ids) reorderConversations(item.wsId, item.pinned, next);
  };
  const displayedGroupsRef = useRef<Record<string, any[]>>({});

  // Filtre de l'historique (titre + contenu des messages)
  const [drawerQuery, setDrawerQuery] = useState('');
  const q = drawerQuery.trim().toLowerCase();
  const totalSearchHits = q.length > 0
    ? workspaces.reduce((acc, ws) => acc + ws.conversations.filter((conv: any) =>
        conv.title.toLowerCase().includes(q) ||
        conv.messages.some((m: any) => m.content.toLowerCase().includes(q))
      ).length, 0)
    : 0;

  // Multi-select
  const [selectMode, setSelectMode] = useState(false);
  const [selectedConvKeys, setSelectedConvKeys] = useState<Set<string>>(new Set());
  const convKey = (wsId: string, convId: string) => `${wsId}::${convId}`;
  const toggleSelectConv = (wsId: string, convId: string) => {
    const k = convKey(wsId, convId);
    setSelectedConvKeys(prev => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  };
  const exitSelectMode = () => { setSelectMode(false); setSelectedConvKeys(new Set()); };
  const bulkDeleteSelected = () => {
    const n = selectedConvKeys.size;
    if (n === 0) return;
    showAlert(`Supprimer ${n} conversation(s) ?`, 'Cette action est définitive.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => {
        selectedConvKeys.forEach(k => {
          const [wsId, convId] = k.split('::');
          removeConversation(wsId, convId);
        });
        exitSelectMode();
      }},
    ]);
  };

  // Expanded workspace sections
  const [expandedWsIds, setExpandedWsIds] = useState<Set<string>>(new Set([activeWorkspace.id]));
  // À CHAQUE ouverture du tiroir : le workspace actif doit être déplié.
  // L'état initial est capturé avant l'hydratation cloud — sans cette
  // resynchronisation, l'historique s'ouvre avec toutes les listes repliées
  // (seuls les compteurs « N conversations » sont visibles : effet « bugué »).
  useEffect(() => {
    if (open) {
      setExpandedWsIds(prev => (prev.has(activeWorkspace.id) ? prev : new Set([...prev, activeWorkspace.id])));
    }
  }, [open, activeWorkspace.id]);

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: open ? 0 : -drawerWRef.current,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [open]);

  // L'épinglage est porté par la conversation elle-même : persistant (cloud)
  // et visible depuis n'importe quel appareil.
  const togglePin = (wsId: string, convId: string, currently: boolean) => {
    toggleConversationPinned(wsId, convId, !currently);
  };

  const toggleExpandWs = (wsId: string) => {
    setExpandedWsIds(prev => {
      const next = new Set(prev);
      if (next.has(wsId)) next.delete(wsId);
      else next.add(wsId);
      return next;
    });
  };

  const confirmRename = () => {
    if (renamingConvKey && renameVal.trim()) {
      renameConversation(renamingConvKey.wsId, renamingConvKey.convId, renameVal.trim());
    }
    setRenamingConvKey(null);
    setRenameVal('');
  };

  return (
    <>
      {/* Backdrop — top/left/right/bottom explicites (« inset » est ignoré en RN) */}
      {open ? (
        <Pressable
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 900 }}
          onPress={onClose}
        />
      ) : null}

      {/* Drawer panel */}
      <Animated.View style={{
        position: 'absolute',
        top: 0, bottom: 0, left: 0,
        width: drawerW,
        backgroundColor: C.bgCard,
        borderRightWidth: 1,
        borderRightColor: C.border,
        zIndex: 901,
        elevation: 24,
        transform: [{ translateX: slideAnim }],
      }}>
        {/* Poignée de redimensionnement (bord droit du tiroir) */}
        <ResizeHandle
          edge="right"
          width={drawerW}
          onResize={setDrawerW}
          onEnd={w => { if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem('promptez.drawerWidth', String(w)); }}
        />
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          {/* Drawer header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.sm, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: FontSize.md, color: C.textPrimary, fontWeight: '700' }}>Conversations</Text>
              <IconButton icon="add" label="Nouvelle conversation sans workspace" onPress={onRequestUnassignedConversation} bare size={22} color={C.accent} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <IconButton
                icon={selectMode ? 'close' : 'checklist'}
                label={selectMode ? 'Quitter la sélection' : 'Sélection multiple'}
                onPress={() => selectMode ? exitSelectMode() : setSelectMode(true)}
                bare
                size={20}
                color={selectMode ? C.accent : C.textSecondary}
              />
              <IconButton icon="close" label="Fermer l’historique" onPress={onClose} bare size={20} color={C.textSecondary} />
            </View>
          </View>
          {selectMode ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bgCardAlt }}>
              <Text style={{ flex: 1, fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600' }}>
                {selectedConvKeys.size} sélectionnée(s)
              </Text>
              <Pressable
                onPress={bulkDeleteSelected}
                disabled={selectedConvKeys.size === 0}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: C.error + '22', borderWidth: 1, borderColor: C.error + '55', opacity: selectedConvKeys.size === 0 ? 0.4 : 1 }, pressed && { opacity: 0.7 }]}
              >
                <MaterialIcons name="delete-outline" size={14} color={C.error} />
                <Text style={{ fontSize: FontSize.xs, color: C.error, fontWeight: '700' }}>Supprimer</Text>
              </Pressable>
            </View>
          ) : null}

          <ScrollView scrollEnabled={!listScrollLocked} showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}>
            {/* Recherche dans l'historique : filtre les conversations par
                titre ou contenu des messages, tous workspaces confondus */}
            <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.sm }}>
                <MaterialIcons name="search" size={15} color={C.textMuted} />
                <TextInput
                  style={{ flex: 1, fontSize: FontSize.sm, color: C.textPrimary, paddingVertical: 8 }}
                  value={drawerQuery}
                  onChangeText={setDrawerQuery}
                  placeholder="Filtrer les conversations…"
                  placeholderTextColor={C.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {drawerQuery ? (
                  <Pressable onPress={() => setDrawerQuery('')} hitSlop={6}>
                    <MaterialIcons name="close" size={15} color={C.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            {workspaces.map(ws => {
              const isCurrentWs = ws.id === activeWorkspace.id;
              // Conversations récentes d'abord ; les épinglées passent en tête
              // (par ordre de récence à l'intérieur de chaque groupe).
              const orderedConvs = sortConversationsForHistory<any>(ws.conversations);
              const sortedConvs = orderedConvs.filter((conv: any) =>
                !q ||
                conv.title.toLowerCase().includes(q) ||
                conv.messages.some((m: any) => m.content.toLowerCase().includes(q))
              );
              // Recherche active : on ne garde que les workspaces avec des
              // résultats, tous dépliés pour voir les correspondances.
              const searchMode = q.length > 0;
              if (searchMode && sortedConvs.length === 0) return null;
              const isExpanded = searchMode || expandedWsIds.has(ws.id);

              return (
                <View key={ws.id}>
                  {/* Workspace header row */}
                  <Pressable
                    onPress={() => toggleExpandWs(ws.id)}
                    style={({ pressed }) => [{
                      flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                      paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2,
                      backgroundColor: isCurrentWs ? ws.color + '10' : 'transparent',
                      borderLeftWidth: 3, borderLeftColor: isCurrentWs ? ws.color : 'transparent',
                    }, pressed && { opacity: 0.8 }]}
                  >
                    <View style={{ width: 30, height: 30, borderRadius: Radius.sm, backgroundColor: ws.color + '22', alignItems: 'center', justifyContent: 'center' }}>
                      <MaterialIcons name={ws.icon as any} size={16} color={ws.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: FontSize.sm, color: isCurrentWs ? ws.color : C.textPrimary, fontWeight: '700' }} numberOfLines={1}>{ws.name}</Text>
                      <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{ws.conversations.length} conversation{ws.conversations.length !== 1 ? 's' : ''}</Text>
                    </View>
                    <Pressable
                      onPress={() => { setActiveWorkspace(ws.id); onRequestNewConversation(ws.id); }}
                      hitSlop={6}
                      style={{ padding: 4, borderRadius: Radius.sm, backgroundColor: ws.color + '22' }}
                    >
                      <MaterialIcons name="add" size={16} color={ws.color} />
                    </Pressable>
                    <MaterialIcons name={isExpanded ? 'expand-less' : 'expand-more'} size={18} color={C.textMuted} />
                  </Pressable>

                  {/* Conversations */}
                  {isExpanded ? (
                    <View
                      ref={(n) => { groupNodeRef.current[groupKey(ws.id, true)] = n; groupNodeRef.current[groupKey(ws.id, false)] = n; }}
                      style={{ backgroundColor: C.bgCardAlt }}
                    >
                      {sortedConvs.length === 0 ? (
                        <View style={{ paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm }}>
                          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontStyle: 'italic' }}>Aucune conversation</Text>
                        </View>
                      ) : null}
                      {sortedConvs.map((conv: any) => {
                        const isActiveConv = conv.id === ws.activeConversationId && isCurrentWs;
                        const isPinned = !!conv.pinned;
                        // Réordonnancement : désactivé pendant une recherche ou une sélection multiple.
                        const canDrag = !searchMode && !selectMode && sortedConvs.length > 1;
                        const gk = groupKey(ws.id, isPinned);
                        const groupConvs = sortedConvs.filter((c: any) => !!c.pinned === isPinned);
                        displayedGroupsRef.current[gk] = groupConvs;
                        const groupIndex = groupConvs.findIndex((c: any) => c.id === conv.id);
                        const dragHere = !!dragItem && dragItem.wsId === ws.id && dragItem.pinned === isPinned;
                        const isDragged = !!dragItem && dragItem.convId === conv.id && dragItem.wsId === ws.id;
                        const hintHere = dragHere && dropHint && dropHint.index === groupIndex ? dropHint : null;
                        const thisItem: DragItem = { wsId: ws.id, convId: conv.id, pinned: isPinned, index: groupIndex };
                        const isRenaming = renamingConvKey?.wsId === ws.id && renamingConvKey?.convId === conv.id;
                        const lastMsg = conv.messages[conv.messages.length - 1];
                        return (
                          <DropTarget
                            key={conv.id}
                            enabled={canDrag && dragHere}
                            onOver={(after) => setHint({ index: groupIndex, after })}
                            onDrop={() => finishDrag(true)}
                            onLayout={(e) => {
                              const rows = groupRowsRef.current[gk] ?? (groupRowsRef.current[gk] = []);
                              rows[groupIndex] = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height };
                            }}
                          >
                          <Pressable
                            onPress={() => {
                              if (dragItemRef.current) return;
                              if (isRenaming) return;
                              if (selectMode) { toggleSelectConv(ws.id, conv.id); return; }
                              onNavigate(ws.id, conv.id); onClose();
                            }}
                            onLongPress={() => {
                              if (isRenaming) return;
                              if (!selectMode) setSelectMode(true);
                              toggleSelectConv(ws.id, conv.id);
                            }}
                            style={({ pressed }) => [{
                              flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                              paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                              paddingLeft: Spacing.lg,
                              backgroundColor: selectedConvKeys.has(convKey(ws.id, conv.id)) ? C.primary + '18' : (isActiveConv ? ws.color + '18' : 'transparent'),
                              borderLeftWidth: 2, borderLeftColor: isPinned ? ws.color + '88' : 'transparent',
                              ...(isDragged ? { opacity: 0.45, backgroundColor: ws.color + '22' } : {}),
                              ...(hintHere && !hintHere.after ? { borderTopWidth: 2, borderTopColor: ws.color } : {}),
                              ...(hintHere && hintHere.after ? { borderBottomWidth: 2, borderBottomColor: ws.color } : {}),
                            }, pressed && !isRenaming && { opacity: 0.75 },
                            // @ts-ignore style web
                            canDrag && conversationDragIsWeb ? { cursor: 'grab' } : null,
                            ] as any}
                          >
                            {canDrag && !isRenaming ? (
                              <DragHandle
                                item={thisItem}
                                color={C.textMuted}
                                active={isDragged}
                                onTouchStart={(item, pageY) => {
                                  beginDrag(item);
                                  setListScrollLocked(true);
                                  const node = groupNodeRef.current[gk];
                                  node?.measureInWindow?.((_x: number, y: number) => { groupPageYRef.current[gk] = y; });
                                  void pageY;
                                }}
                                onTouchMove={(pageY) => {
                                  const item = dragItemRef.current;
                                  if (!item) return;
                                  const k = groupKey(item.wsId, item.pinned);
                                  const rows = (groupRowsRef.current[k] ?? []).filter(Boolean);
                                  if (!rows.length) return;
                                  const localY = pageY - (groupPageYRef.current[k] ?? 0);
                                  const idx = dropIndexForPointer(rows, localY);
                                  const r = rows[idx];
                                  setHint({ index: idx, after: !!r && localY > r.y + r.height / 2 });
                                }}
                                onTouchEnd={(commit) => finishDrag(commit)}
                                onWebDragStart={(item) => beginDrag(item)}
                                onWebDragEnd={() => finishDrag(false)}
                              />
                            ) : null}
                            {selectMode ? (
                              <MaterialIcons
                                name={selectedConvKeys.has(convKey(ws.id, conv.id)) ? 'check-box' : 'check-box-outline-blank'}
                                size={18}
                                color={selectedConvKeys.has(convKey(ws.id, conv.id)) ? C.primary : C.textMuted}
                              />
                            ) : null}
                            <View style={{ width: 28, height: 28, borderRadius: Radius.sm, backgroundColor: isActiveConv ? ws.color + '22' : C.bgCard, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {isPinned
                                ? <MaterialIcons name="push-pin" size={13} color={ws.color} />
                                : <MaterialIcons name={conv.kind === 'simulation' ? 'theater-comedy' : (conv.messages.length > 0 ? 'chat-bubble' : 'chat-bubble-outline')} size={13} color={isActiveConv ? ws.color : C.textMuted} />
                              }
                            </View>
                            <View style={{ flex: 1, gap: 1 }}>
                              {isRenaming ? (
                                <TextInput
                                  style={{ backgroundColor: C.bg, borderRadius: 4, borderWidth: 1, borderColor: ws.color, color: C.textPrimary, fontSize: FontSize.sm, paddingHorizontal: Spacing.xs, paddingVertical: 2, fontWeight: '600' }}
                                  value={renameVal}
                                  onChangeText={setRenameVal}
                                  onBlur={confirmRename}
                                  onSubmitEditing={confirmRename}
                                  autoFocus
                                  selectTextOnFocus
                                />
                              ) : (
                                <Text style={{ fontSize: FontSize.sm, color: isActiveConv ? C.textPrimary : C.textSecondary, fontWeight: isActiveConv ? '700' : '500' }} numberOfLines={1}>{conv.title}</Text>
                              )}
                              {!isRenaming && lastMsg ? (
                                <Text style={{ fontSize: 10, color: C.textMuted, fontStyle: 'italic' }} numberOfLines={1}>
                                  {lastMsg.role === 'user' ? 'Vous: ' : 'IA: '}{lastMsg.content}
                                </Text>
                              ) : null}
                              {!isRenaming ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <Text style={{ fontSize: 10, color: C.textMuted }}>{conv.messages.length} msg{conv.messages.length !== 1 ? 's' : ''}{conv.messages.length > 0 ? ` · ${formatRelativeTime(conv.updatedAt)}` : ''}</Text>
                                  {conv.kind === 'simulation' && conv.simulation?.ending ? (
                                    <Text style={{
                                      fontSize: 9,
                                      fontWeight: '800',
                                      color: conv.simulation.ending.result === 'won' ? '#43A047' : '#E53935',
                                    }}>
                                      {conv.simulation.ending.result === 'won' ? '🏆 Gagné' : 'Perdu'}
                                    </Text>
                                  ) : null}
                                </View>
                              ) : null}
                            </View>
                            {/* Actions */}
                            {!isRenaming && !selectMode ? (
                              <View style={{ flexDirection: 'column', gap: 2, flexShrink: 0 }}>
                                <Pressable onPress={() => togglePin(ws.id, conv.id, isPinned)} hitSlop={8} style={{ padding: 3 }} accessibilityLabel={isPinned ? 'Désépingler' : 'Épingler'}>
                                  <MaterialIcons name="push-pin" size={13} color={isPinned ? ws.color : C.textMuted} style={{ transform: [{ rotate: isPinned ? '0deg' : '45deg' }] }} />
                                </Pressable>
                                <Pressable onPress={() => { setRenamingConvKey({ wsId: ws.id, convId: conv.id }); setRenameVal(conv.title); }} hitSlop={8} style={{ padding: 3 }}>
                                  <MaterialIcons name="edit" size={13} color={C.textMuted} />
                                </Pressable>
                                <Pressable onPress={() => showAlert(`Supprimer "${conv.title}" ?`, '', [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: () => removeConversation(ws.id, conv.id) }])} hitSlop={8} style={{ padding: 3 }}>
                                  <MaterialIcons name="delete-outline" size={13} color={C.textMuted} />
                                </Pressable>
                              </View>
                            ) : !isRenaming && selectMode ? null : (
                              <Pressable onPress={confirmRename} style={{ padding: 4, backgroundColor: ws.color + '22', borderRadius: 4 }}>
                                <MaterialIcons name="check" size={14} color={ws.color} />
                              </Pressable>
                            )}
                          </Pressable>
                          </DropTarget>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}
            {q.length > 0 && totalSearchHits === 0 ? (
              <Text style={{ textAlign: 'center', color: C.textMuted, fontSize: FontSize.sm, paddingVertical: Spacing.lg }}>
                Aucune conversation ne correspond à « {drawerQuery.trim()} »
              </Text>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Animated.View>
    </>
  );
}

// ─── Main Chat Screen ─────────────────────────────────────────────────────────

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { bot, toggleAgentTool, updateConnectedApp } = useBot();
  const {
    workspaces, activeWorkspace, toggleMode, addConversation, removeConversation,
    renameConversation, setActiveConversation, setActiveWorkspace, setConversationPinned, reorderConversations,
    addMessageToConversation, clearConversation, truncateMessagesAfter, keepMessagesThrough,
    updateMessageContent, deleteMessage, updateSimulation, updateSimulationWith, pushSystemIndicatorLines, getActiveConversation,
    forkSimulationConversation, replaceConversationMessages, updateMessagesWith,
    getDueTasks, completeTask, getActiveAutomations, recordAutomationRun,
    updateFile, addFile, addSubFolder,
    addUnassignedConversation,
  } = useWorkspace();
  const { profile, updateProfile } = useProfile();
  // Rapports de signalement : lus via une ref pour que la régénération qui suit
  // un signalement voie tout de suite le rapport qui vient d'être enregistré.
  const reportsRef = useRef<RoleplayReport[]>(getRoleplaySettings(profile).reports);
  reportsRef.current = getRoleplaySettings(profile).reports;
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const reportBusyRef = useRef(false);
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const { openPalette } = useCommandPalette();
  const { reloadFromCloud } = useAppData();
  const { t, lang, systemInjection } = useLanguage();
  const C = useThemeColors();

  // Texte du composeur : dans composerStore (hors état de l'écran) pour que chaque
  // frappe ne re-rende pas toute la liste des messages. Voir services/composerStore.ts.
  const setInput = composerStore.set;
  const composerHasText = useComposerHasText();
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  // Raisonnement étendu (mode Réfléchie) : streamé en direct puis replié
  const [thinkingText, setThinkingText] = useState('');
  const [activities, setActivities] = useState<ChatActivity[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  /** Workspace pour lequel on choisit Classique / Simulation (null = fermé). */
  const [newConvModalWsId, setNewConvModalWsId] = useState<string | null>(null);
  /** Réouvrir la fiche monde/persona d'une simulation déjà démarrée. */
  const [simEditMode, setSimEditMode] = useState<SimulationSetupMode | null>(null);
  /** Édition in-place d'un message assistant (contenu brut). */
  const [editingAssistant, setEditingAssistant] = useState<{ id: string; content: string } | null>(null);

  const [showPlusPopover, setShowPlusPopover] = useState(false);
  const [showSceneSheet, setShowSceneSheet] = useState(false);
  /** Sous-vue du panneau + Simulation : menu principal ou modèles. */
  const [showSimSaves, setShowSimSaves] = useState(false);
  const [simPlusView, setSimPlusView] = useState<'menu' | 'models' | 'features' | 'theme'>('menu');
  const [simFeatureScreen, setSimFeatureScreen] = useState<SimulationFeatureId | null>(null);
  const [phoneScreen, setPhoneScreen] = useState<'lock' | 'home' | 'contacts' | 'clock' | 'apps'>('lock');
  const [showSimMemory, setShowSimMemory] = useState(false);
  const [memoryGenerating, setMemoryGenerating] = useState(false);
  const [memoryRefreshError, setMemoryRefreshError] = useState<string | null>(null);
  const [memoryFocusItemId, setMemoryFocusItemId] = useState<string | null>(null);
  const memoryGenRef = useRef(false);
  /** Incrémenté à chaque réinitialisation du RP : les passes de mémoire lancées avant sont ignorées. */
  const memoryResetEpochRef = useRef(0);
  /** Dernière horloge in-game écrite (évite qu’une MAJ concurrente l’écrase) */
  const clockOverrideRef = useRef<string | null>(null);
  const firstReplyTriggeredRef = useRef<Set<string>>(new Set());
  const maybeAutoUpdateMemoryRef = useRef<(opts?: { lastUser?: string; lastAssistant?: string; messageCount?: number }) => void>(() => {});
  const [showSidePanel, setShowSidePanel] = useState(false);
  // Mode de réponse conservé d'une session à l'autre (web/desktop)
  const [responseMode, setResponseMode] = useState<ResponseMode>(() => {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const v = localStorage.getItem('promptez.responseMode');
        if (v === 'normal' || v === 'quick' || v === 'deep') return v;
      } catch {}
    }
    return 'auto' as ResponseMode;
  });
  const changeResponseMode = (m: ResponseMode) => {
    setResponseMode(m);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try { localStorage.setItem('promptez.responseMode', m); } catch {}
    }
  };

  // Messages tapés pendant une génération : mis en file d'attente et envoyés
  // automatiquement dès qu'elle se termine (au lieu d'un no-op silencieux).
  const [queuedMsgs, setQueuedMsgs] = useState<string[]>([]);
  // Édition NON destructive d'un message utilisateur : la troncature de la
  // conversation n'intervient qu'à l'envoi du message corrigé.
  const [editingMsg, setEditingMsg] = useState<{ id: string; prevInput: string } | null>(null);

  // Pièces jointes en attente (conversations normales uniquement, hors RP)
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachmentRef[]>([]);
  const pendingAttachmentsRef = useRef<ChatAttachmentRef[]>([]);
  pendingAttachmentsRef.current = pendingAttachments;
  const [dragOver, setDragOver] = useState(false);
  const composerBarRef = useRef<View | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Relecture RP : le brouillon n'est pas affiché (streamingText reste vide).
  // Ce ref garde le dernier texte reçu pour que Stop puisse le conserver.
  const hiddenDraftRef = useRef<{ text: string; proofreading: boolean }>({ text: '', proofreading: false });
  const lastUserMsgRef = useRef<string>('');
  // Conversation CIBLE de la génération en cours (figée au démarrage) :
  // changer de conversation pendant un streaming ne doit pas déplacer la
  // réponse partielle vers la mauvaise conversation au moment de « Arrêter ».
  const generationTargetRef = useRef<{ wsId: string; convId: string } | null>(null);
  // Anti-double-envoi synchrone : `isLoading` (état React) n'est vrai qu'au rendu
  // suivant ; deux déclenchements rapprochés (Entrée + clic, double appui…)
  // lançaient deux générations, la seconde effaçant le texte de la première.
  const generationBusyRef = useRef(false);
  // Raisonnement du run courant — conservé pour être persisté avec la bulle
  const lastThinkingRef = useRef<string>('');

  const activeConversation = getActiveConversation(activeWorkspace.id);
  const chatMessages = useMemo(() => activeConversation?.messages ?? [], [activeConversation]);
  /** Dernière réponse de l'IA (hors indicateurs et marqueurs) : seule régénérable depuis un indicateur. */
  const lastReplyId = useMemo(() => {
    for (let i = chatMessages.length - 1; i >= 0; i--) {
      const m: any = chatMessages[i];
      const c = String(m?.content ?? '');
      if (isSystemIndicator(c) || c.startsWith(TIME_MARKER_PREFIX)) continue;
      return m.role === 'assistant' ? String(m.id) : undefined;
    }
    return undefined;
  }, [chatMessages]);

  // Texte de streaming throttlé
  const throttledStream = useThrottledText(streamingText);
  const inputRef = useRef<TextInput>(null);

  // Suivi de la position de scroll : l'auto-scroll ne s'applique que si
  // l'utilisateur est déjà en bas de la conversation — et seulement si le
  // « Défilement automatique » est activé (Paramètres ▸ Paramètres généraux).
  // Désactivé : l'écran reste à la position de lecture (anti-spoiler en
  // roleplay) et un bouton « ↓ Nouveau message » apparaît.
  const generalSettings = getGeneralSettings(profile);
  const isNearBottomRef = useRef(true);
  const scrollMetricsRef = useRef({ offsetY: 0, viewportH: 0, contentH: 0 });
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const handleChatScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    scrollMetricsRef.current = { offsetY: contentOffset.y, viewportH: layoutMeasurement.height, contentH: contentSize.height };
    const nearBottom = isNearBottom(contentOffset.y, layoutMeasurement.height, contentSize.height);
    isNearBottomRef.current = nearBottom;
    setShowScrollToBottom(!nearBottom && chatMessages.length > 2);
    if (nearBottom) setHasNewBelow(false);
  };
  // Le contenu grandit (streaming, nouvelle réponse) sans que l'on défile :
  // recalcule « en bas ? » et signale le nouveau texte quand on ne suit pas.
  const handleChatContentSize = (_w: number, h: number) => {
    const m = scrollMetricsRef.current;
    const grew = h > m.contentH + 1;
    scrollMetricsRef.current = { ...m, contentH: h };
    if (generalSettings.autoScroll || !grew || m.viewportH === 0) return;
    const nearBottom = isNearBottom(m.offsetY, m.viewportH, h);
    isNearBottomRef.current = nearBottom;
    if (!nearBottom) setHasNewBelow(true);
  };
  const scrollChatToEnd = () => {
    isNearBottomRef.current = true;
    setShowScrollToBottom(false);
    setHasNewBelow(false);
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  const scrollTrackRef = useRef<{ convId: string | undefined; count: number }>({ convId: undefined, count: 0 });
  useEffect(() => {
    const convId = activeConversation?.id;
    const prev = scrollTrackRef.current;
    const count = chatMessages.length;
    const switchedConversation = prev.convId !== convId;
    const userJustSent = !switchedConversation && count > prev.count && chatMessages[count - 1]?.role === 'user';
    scrollTrackRef.current = { convId, count };
    const action = chatScrollAction({ switchedConversation, userJustSent, settings: generalSettings });
    if (action === 'force') scrollChatToEnd();
    else if (action === 'follow' && isNearBottomRef.current) scrollRef.current?.scrollToEnd({ animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatMessages, streamingText]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const api = (window as any).electronApp;
    if (!api?.onShortcut) return;
    const unsub = api.onShortcut((action: string) => {
      if (action === 'new-conversation') {
        setNewConvModalWsId(activeWorkspace.id);
      }
    });
    return typeof unsub === 'function' ? unsub : undefined;
  }, [activeWorkspace.id]);

  // ── Brouillon par conversation (web/desktop) ────────────────────
  const persistDraft = (wsId: string, convId: string, text: string) => {
    const pending = pendingDraftRef.current;
    if (pending && pending.wsId === wsId && pending.convId === convId) {
      pendingDraftRef.current = null;
      if (draftTimerRef.current) { clearTimeout(draftTimerRef.current); draftTimerRef.current = null; }
    }
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
    try {
      if (text) localStorage.setItem(draftKey(wsId, convId), text);
      else localStorage.removeItem(draftKey(wsId, convId));
    } catch {}
  };
  // Écriture du brouillon différée : localStorage est synchrone, inutile de
  // l'écrire à chaque frappe. Vidée au changement de conversation et à la fermeture.
  const pendingDraftRef = useRef<{ wsId: string; convId: string; text: string } | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushDraftSave = () => {
    if (draftTimerRef.current) { clearTimeout(draftTimerRef.current); draftTimerRef.current = null; }
    const p = pendingDraftRef.current;
    pendingDraftRef.current = null;
    if (p) persistDraft(p.wsId, p.convId, p.text);
  };
  const scheduleDraftSave = (wsId: string, convId: string, text: string) => {
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
    const p = pendingDraftRef.current;
    if (p && (p.wsId !== wsId || p.convId !== convId)) flushDraftSave();
    pendingDraftRef.current = { wsId, convId, text };
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(flushDraftSave, 400);
  };
  const flushDraftRef = useRef(flushDraftSave);
  flushDraftRef.current = flushDraftSave;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const flush = () => flushDraftRef.current();
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  // Au changement de conversation : recharge le brouillon de celle-ci
  // (sauf édition en cours — ne pas écraser le texte en cours de modification).
  const draftConvId = activeConversation?.id;
  useEffect(() => {
    flushDraftRef.current();
    if (!draftConvId || editingMsg) return;
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
    let saved = '';
    try { saved = localStorage.getItem(draftKey(activeWorkspace.id, draftConvId)) ?? ''; } catch {}
    setInput(saved);
  }, [draftConvId, activeWorkspace.id, editingMsg]);

  // ── Échap (web/desktop) : ferme les couches ouvertes, de la plus haute
  // à la plus basse (tiroir → popover « + » → panneau latéral → annule l'édition)
  const cancelEdit = useCallback(() => {
    if (!editingMsg) return;
    setInput(editingMsg.prevInput);
    setEditingMsg(null);
  }, [editingMsg]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (drawerOpen) setDrawerOpen(false);
      else if (showPlusPopover) { setShowPlusPopover(false); setSimPlusView('menu'); }
      else if (showSidePanel) setShowSidePanel(false);
      else if (editingMsg) cancelEdit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, showPlusPopover, showSidePanel, editingMsg, cancelEdit]);

  const activeModes = activeWorkspace.modes.filter((m: any) => m.enabled);
  const currentModeInfo = RESPONSE_MODES.find(m => m.id === responseMode) ?? RESPONSE_MODES[0];

  // ── Attachment handlers (conversations normales uniquement, hors RP) ──
  const attachRawFiles = useCallback(async (rawFiles: readonly RawChatFile[]) => {
    if (rawFiles.length === 0) return;
    if (activeConversation?.kind === 'simulation') return;
    const remaining = CHAT_ATTACHMENTS_MAX - pendingAttachmentsRef.current.length;
    if (remaining <= 0) {
      showAlert('Limite atteinte', `Tu peux joindre au maximum ${CHAT_ATTACHMENTS_MAX} pièces jointes par message.`);
      return;
    }
    const batch = rawFiles.slice(0, remaining);
    const { added, errors } = await ingestRawChatFiles(batch);
    if (added.length > 0) {
      setPendingAttachments((cur) => [...cur, ...added].slice(0, CHAT_ATTACHMENTS_MAX));
    }
    const msgs = [...errors];
    if (rawFiles.length > remaining) {
      msgs.push(`Limite de ${CHAT_ATTACHMENTS_MAX} pièces jointes atteinte : certains fichiers ont été ignorés.`);
    }
    if (msgs.length > 0) {
      showAlert('Pièce jointe illisible', msgs.join('\n'));
    }
  }, [activeConversation?.kind, showAlert]);

  // Collage (captures d'écran, images, fichiers) et glisser-déposer sur web / Electron (hors RP).
  useEffect(() => {
    if (Platform.OS !== 'web' || activeConversation?.kind === 'simulation') return;
    const node = composerBarRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const onPaste = (event: ClipboardEvent) => {
      const files: File[] = [];
      const items = event.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i += 1) {
          if (items[i].kind === 'file') {
            const f = items[i].getAsFile();
            if (f) files.push(f);
          }
        }
      }
      if (files.length === 0) return;
      event.preventDefault();
      void browserFilesToRaw(files).then(attachRawFiles);
    };

    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types?.includes('Files')) return;
      event.preventDefault();
      setDragOver(true);
    };

    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget && node.contains(event.relatedTarget as Node)) return;
      setDragOver(false);
    };

    const onDrop = (event: DragEvent) => {
      setDragOver(false);
      const list = event.dataTransfer?.files;
      if (!list || list.length === 0) return;
      event.preventDefault();
      void browserFilesToRaw(list).then(attachRawFiles);
    };

    node.addEventListener('paste', onPaste);
    node.addEventListener('dragover', onDragOver);
    node.addEventListener('dragleave', onDragLeave);
    node.addEventListener('drop', onDrop);
    return () => {
      node.removeEventListener('paste', onPaste);
      node.removeEventListener('dragover', onDragOver);
      node.removeEventListener('dragleave', onDragLeave);
      node.removeEventListener('drop', onDrop);
    };
  }, [activeConversation?.kind, attachRawFiles]);

  useEffect(() => {
    if (activeConversation?.kind === 'simulation' && pendingAttachmentsRef.current.length > 0) {
      setPendingAttachments([]);
    }
  }, [activeConversation?.kind]);

  const handlePickFile = async () => {
    if (activeConversation?.kind === 'simulation') return;
    try {
      const pickerTypes = Platform.OS === 'web' ? AI_FILE_ACCEPT_WEB.split(',') : ['*/*'];
      const result = await DocumentPicker.getDocumentAsync({ type: pickerTypes, copyToCacheDirectory: true, multiple: true });
      if (result.canceled || !result.assets?.length) return;
      const raw: RawChatFile[] = [];
      for (const asset of result.assets) {
        try {
          const bytes = await readAssetBytes(asset.uri);
          raw.push({ name: asset.name ?? 'fichier', mimeType: asset.mimeType ?? undefined, bytes });
        } catch {
          showAlert('Erreur', `Impossible de lire le fichier « ${asset.name ?? 'fichier'} ».`);
        }
      }
      await attachRawFiles(raw);
    } catch (e: any) { showAlert('Erreur', e.message ?? 'Impossible d\'importer'); }
  };

  const handlePickImage = async () => {
    if (activeConversation?.kind === 'simulation') return;
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { showAlert('Permission requise', "L'accès à la galerie est nécessaire."); return; }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.8,
        base64: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const raw: RawChatFile[] = [];
      for (const asset of result.assets) {
        try {
          const bytes = await readAssetBytes(asset.uri, asset.base64);
          const name = asset.fileName ?? asset.uri.split('/').pop() ?? 'image.jpg';
          raw.push({ name, mimeType: asset.mimeType ?? 'image/jpeg', bytes });
        } catch {
          showAlert('Erreur', "Impossible de lire l'image sélectionnée.");
        }
      }
      await attachRawFiles(raw);
    } catch (e: any) { showAlert('Erreur', e.message ?? 'Impossible d\'importer'); }
  };

  // ── Send ─────────────────────────────────────────────────────────
  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    setActivities([]);
    const target = generationTargetRef.current ?? (activeConversation ? { wsId: activeWorkspace.id, convId: activeConversation.id } : null);
    // Relecture RP : brouillon masqué à l'écran → on reprend le texte gardé dans le ref.
    // Stop pendant la relecture : le brouillon est complet, on le garde tel quel.
    const hidden = !streamingText.trim() && activeConversation?.kind === 'simulation' ? hiddenDraftRef.current : null;
    const stoppedText = streamingText.trim() ? streamingText : (hidden?.text ?? '');
    if (target) {
      if (stoppedText.trim()) {
        const suffix = hidden?.proofreading ? '' : '\n\n_[Génération interrompue]_';
        // Keep partial response if any
        addMessageToConversation(target.wsId, target.convId, { role: 'assistant', content: (activeConversation?.kind === 'simulation' ? extractCommandTags(stoppedText).text : stoppedText) + suffix, thinking: lastThinkingRef.current || undefined });
      } else {
        // Arrêt AVANT le premier token : une bulle explicite évite le message
        // utilisateur orphelin (et garde l'affordance « régénérer » visible).
        addMessageToConversation(target.wsId, target.convId, {
          role: 'assistant',
          content: '_(Génération interrompue avant toute réponse — relance-moi ou reformule ta demande.)_',
        });
      }
    }
    setStreamingText('');
    setThinkingText('');
    lastThinkingRef.current = '';
    showToast('Génération arrêtée', { tone: 'warning' });
  };

  const handleCopyMessage = async (content: string) => {
    try {
      await Clipboard.setStringAsync(content);
      showToast('Message copié', { tone: 'success' });
    } catch {
      showToast('Impossible de copier', { tone: 'error' });
    }
  };

  // Ajoute une activité au flux défilant affiché pendant que l'IA travaille
  const pushActivity = (key: string, label: string, icon: string, detail?: string) => {
    setActivities(prev => {
      const without = prev.filter(a => a.key !== key);
      return [...without.map(a => ({ ...a, status: 'done' as ActivityStatus })), { key, label, icon, status: 'running' as ActivityStatus, detail }];
    });
  };

  const runGeneration = async (msg: string, history: { role: string; content: string }[], toolRound = 0, autoInjections: string[] = [], images?: ChatImagePayload[]) => {
    // Les indicateurs système et les marqueurs de temps ne sont jamais envoyés à l'IA.
    history = withoutSystemIndicators(history).filter((h) => !String(h.content ?? '').startsWith(TIME_MARKER_PREFIX));
    if (!activeConversation) return;
    generationTargetRef.current = { wsId: activeWorkspace.id, convId: activeConversation.id };
    generationBusyRef.current = true;
    setIsLoading(true); setStreamingText('');
    hiddenDraftRef.current = { text: '', proofreading: false };
    setThinkingText('');
    lastThinkingRef.current = '';
    lastUserMsgRef.current = msg;

    const modeInfo = RESPONSE_MODES.find(m => m.id === responseMode) ?? RESPONSE_MODES[0];
    const adjustedBot = {
      ...bot,
      llmConfig: {
        ...bot.llmConfig,
        temperature: Math.max(0, Math.min(2, bot.llmConfig.temperature + modeInfo.tempMod)),
        // Le thinking adaptatif puise DANS max_tokens : un plafond trop bas
        // (8192) étouffe la 2e génération (contexte déjà chargé) → réponse vide.
        maxTokens: Math.max(8192, Math.min(32000, bot.llmConfig.maxTokens + modeInfo.tokensMod)),
      },
    };
    // Règles de l'IA : surcharges de la joueuse (Paramètres ▸ Roleplay), sinon textes du code.
    const promptRules = createRuleRenderer(getRoleplaySettings(profile).ruleOverrides);
    const modeInjection = buildModeInjection(responseMode, promptRules);

    // Check-list partagée : l'agent peut cocher les tâches du workspace en
    // écrivant leur marqueur [x:<id>] en fin de réponse (dépouillé à l'affichage).
    // Les instructions rédigées dans la fiche tâche (promptInjection) sont
    // injectées avec : c'est elles qui disent À L'AGENT quoi faire.
    const pendingTasks = activeWorkspace.tasks.filter((t: any) => t.enabled);
    const tasksInjection = buildTasksInjection(pendingTasks, promptRules);

    // Séquence d'activités défilantes avant/durant la réponse
    const wsDbFiles = [
      ...activeWorkspace.database.rootFiles,
      ...activeWorkspace.database.folders.flatMap((f: any) => [
        ...f.files,
        ...(f.subFolders ?? []).flatMap((s: any) => s.files),
      ]),
    ];
    // Activités qui S'ACCUMULENT entre les tours d'outils : les fichiers
    // lus/modifiés restent visibles pendant que l'IA poursuit sa réponse.
    setActivities(prev => [
      ...prev,
      { key: `reason-${toolRound}-${Date.now()}`, label: toolRound > 0 ? `Poursuite de la réponse (outils exécutés ci-dessus)…` : 'Raisonnement…', icon: 'psychology', status: 'running' as ActivityStatus },
    ]);
    const activityTimers: ReturnType<typeof setTimeout>[] = [];
    const scheduleActivity = (delay: number, key: string, label: string, icon: string, cond = true) => {
      if (!cond) return;
      activityTimers.push(setTimeout(() => { if (abortRef.current) pushActivity(key, label, icon); }, delay));
    };
    // Flux d'activités HONNÊTE : uniquement ce qui est réellement fait
    // (le contexte workspace est injecté dans le prompt, rien d'autre ne s'exécute)
    scheduleActivity(500, 'ctx', `Contexte du workspace : ${wsDbFiles.length} fichier(s), ${pendingTasks.length} tâche(s)`, 'folder-open', toolRound === 0 && (wsDbFiles.length > 0 || pendingTasks.length > 0));
    scheduleActivity(1000, 'gen', 'Rédaction de la réponse…', 'chat-bubble');

    const controller = new AbortController();
    abortRef.current = controller;
    // Même serveur local : la mémoire auto s'interrompt / attend tant que ce récit tourne.
    const releaseLocalServer = beginNarration(serverKey(bot.llmConfig.localAI));

    try {
      let full = '';
      // Roleplay : instructions découpées (stable en tête, état de la scène après
      // l'historique) et sans les tâches du workspace (inutiles au narrateur).
      const rpRules = promptRules;
      const rpTurn = activeConversation?.kind === 'simulation' && activeConversation.simulation
        ? buildRoleplayTurn(activeConversation.simulation, {
            rules: rpRules,
            maxBotChars: getRoleplaySettings(profile).maxBotChars,
            knowledgeFolders: (activeWorkspace.database?.folders ?? []) as any,
            // Langue de la narration choisie dans les infos du roleplay (français par défaut)
            narrationLanguage: activeConversation.simulation.world?.narrationLanguage,
            writingGuides: getRoleplaySettings(profile).writingGuides,
            // Rappel court des derniers signalements (global à toutes les parties).
            turnInjections: [...autoInjections, buildReportsReminder(reportsRef.current, rpRules)].filter((t) => !!t.trim()),
            recentTexts: [...history.map((h) => h.content), msg],
            // Dilemmes durables : choix de l'état recoupés avec les messages
            // (branche affichée), + celui de ce tour s'il y en a un.
            dilemmaChoices: effectiveDilemmaChoices(activeConversation.simulation.dilemmaChoices, (activeConversation.messages ?? []).slice(0, history.length)),
            currentChoice: msg.startsWith(DILEMMA_PREFIX)
              ? { choice: msg.slice(DILEMMA_PREFIX.length), question: (activeConversation.messages ?? []).slice(0, history.length).reverse().find((m: any) => m.role === 'assistant' && m.dilemma)?.dilemma?.question }
              : null,
          })
        : null;
      // Relecture RP active : le brouillon n'est pas affiché au fil de l'eau ; il
      // n'apparaît qu'une fois relu (version définitive). Désactivée : affichage comme avant.
      const hideRpDraft = !!rpTurn && getRoleplaySettings(profile).proofread && !!rpRules('proofread').trim();
      // Réécriture / relance automatique : la 1re réponse reste affichée telle
      // quelle pendant le 2e appel (sinon le texte disparaît et la génération
      // semble repartir de zéro). Le résultat final remplace l'affichage à la fin.
      let showStream = true;
      const callModel = (extraVolatile = '') => sendChatMessage(
        msg, history as any, adjustedBot, activeWorkspace,
        (token) => {
          full = token; if (showStream) setStreamingText(hideRpDraft ? '' : stripHistoryMarkers(full));
          // RP : le brouillon reste masqué jusqu'à la version définitive (après relecture).
          if (hideRpDraft) hiddenDraftRef.current = { text: stripHistoryMarkers(full), proofreading: false };
          pushActivity('gen', 'Rédaction de la réponse…', 'chat-bubble');
        },
        profile,
        rpTurn ? [] : getDueTasks(activeWorkspace.id),
        rpTurn
          ? rpTurn.stable
          : (systemInjection ? promptRules(chatLangRuleId(lang)) : '') + modeInjection + tasksInjection
            + (autoInjections.length > 0 ? `\n\n${autoInjections.join('\n\n')}` : ''),
        controller.signal,
        {
          // Outils serveur réels : l'IA peut lire les dépôts GitHub connectés
          // et la base Supabase (source de vérité : agentCapabilities).
          githubToken: resolveGitHubToken(bot.connectedApps) ?? undefined,
          supabaseTools: bot.connectedApps.some(a => a.enabled && (a.id === 'supabase' || a.presetId === 'supabase')),
          enabledTools: bot.agentTools.filter((t: any) => t.enabled).map((t: any) => t.id),
          // Raisonnement étendu visible : activé par le mode Réfléchie
          thinking: !isSimulation && responseMode === 'deep',
          ...(!isSimulation && images && images.length > 0 ? { images } : {}),
          ...(rpTurn ? { roleplay: { rules: rpRules, maxTokens: roleplayMaxTokens(getRoleplaySettings(profile).maxBotChars), volatile: extraVolatile ? `${rpTurn.volatile}\n\n${extraVolatile}` : rpTurn.volatile } } : {}),
          onThinking: (full) => {
            lastThinkingRef.current = full;
            setThinkingText(full);
          },
          onToolEvent: (label: string) => {
            pushActivity(`outil-${Date.now()}`, label, 'precision-manufacturing');
            // L'IA a écrit dans la bibliothèque côté serveur : on recharge
            // depuis le cloud pour que le changement apparaisse à l'écran.
            if (label.startsWith('Écriture dans la bibliothèque')) void reloadFromCloud();
          },
        },
      );
      await callModel();
      // Arrêt demandé pendant un flux qui s'est quand même terminé : rien n'est
      // enregistré (handleStop a déjà gardé la réponse partielle).
      if (controller.signal.aborted) throw Object.assign(new Error('Génération interrompue'), { name: 'AbortError' });
      // ── Marqueur « tronqués dans l'historique » imité par le modèle ──
      // La réponse s'est arrêtée net (souvent en plein mot) : on retire le marqueur,
      // et en roleplay on relance UNE fois avec une consigne explicite ; on garde
      // la meilleure des deux versions (la plus longue une fois nettoyée).
      {
        const c1 = cleanModelReply(full);
        full = c1.text;
        if (c1.hadMarker) {
          recordDiag('rp.marqueurHistorique', 'réponse coupée sur le marqueur (' + c1.text.length + ' car. conservés)');
          const retryNote = rpRules('retryAfterMarker').trim();
          if (rpTurn && retryNote && !controller.signal.aborted) {
            pushActivity('regen', 'Réponse interrompue : relance…', 'autorenew');
            showStream = false;
            try {
              full = '';
              await callModel(retryNote);
              const c2 = cleanModelReply(full);
              full = c2.text.trim().length >= c1.text.trim().length ? c2.text : c1.text;
            } catch (e: any) {
              if (controller.signal.aborted || e?.name === 'AbortError') throw e;
              full = c1.text;
            }
          }
        }
      }
      // Anti-répétition automatique désactivée en RP (page blanche : aucune
      // réécriture silencieuse de la réponse de l'IA dans le dos de la joueuse).
      full = cleanModelReply(full).text; // aussi après la réécriture anti-répétition
      // Limite de caractères (roleplay) : la consigne et max_tokens suffisent d'ordinaire ;
      // si la réponse dépasse nettement ou s'arrête en plein mot, on coupe en fin de phrase.
      if (rpTurn) {
        const limited = enforceReplyLimit(full, getRoleplaySettings(profile).maxBotChars);
        if (limited.trimmed) {
          recordDiag('rp.limiteCaractères', full.length + ' → ' + limited.text.length + ' car.');
          full = limited.text;
        }
      }
      // ── Relecture / mise au propre (roleplay) ──
      // Second appel au même modèle : il relit le brouillon (consigne « Relecture
      // et mise au propre » dans Règles de l'IA) et renvoie la version mise au
      // propre. Rien n'est affiché avant la fin. Garde-fous : en cas d'échec, de
      // réponse vide ou suspecte, on garde le brouillon. Stop pendant la
      // relecture : handleStop a déjà gardé le brouillon.
      if (rpTurn) hiddenDraftRef.current = { text: full, proofreading: false };
      const proofreadInstruction = rpTurn ? rpRules('proofread').trim() : '';
      if (rpTurn && full.trim() && getRoleplaySettings(profile).proofread && proofreadInstruction && !controller.signal.aborted) {
        hiddenDraftRef.current = { text: full, proofreading: true };
        pushActivity('gen', 'Relecture de la réponse…', 'fact-check');
        const draft = full;
        try {
          const sim = activeConversation?.simulation;
          const reviewed = await sendChatMessage(
            buildProofreadUser(draft), [],
            { ...adjustedBot, llmConfig: { ...adjustedBot.llmConfig, temperature: Math.min(adjustedBot.llmConfig.temperature, 0.3) } },
            activeWorkspace, undefined, profile, [], '', controller.signal,
            {
              isolated: {
                system: buildProofreadSystem(proofreadInstruction, {
                  narrationLanguage: narrationLanguageName(sim?.world?.narrationLanguage),
                  personaName: getActivePersona(sim)?.name,
                }),
                maxTokens: roleplayMaxTokens(getRoleplaySettings(profile).maxBotChars),
              },
            },
          );
          if (controller.signal.aborted) throw Object.assign(new Error('Génération interrompue'), { name: 'AbortError' });
          const decision = chooseProofreadResult(draft, reviewed);
          full = decision.text;
          if (decision.use === 'draft') recordDiag('rp.relecture.brouillonGardé', decision.reason);
        } catch (e: any) {
          if (controller.signal.aborted || e?.name === 'AbortError') throw Object.assign(new Error('Génération interrompue'), { name: 'AbortError' });
          recordDiag('rp.relecture.échec', e?.message ?? 'inconnue');
          full = draft;
        }
        hiddenDraftRef.current = { text: full, proofreading: false };
      }
      setStreamingText('');
      // Réponse vide : on ne crée PAS de bulle vide. En plein milieu d'une
      // boucle d'outils, on l'explique VISIBLEMENT (et pas juste un toast).
      if (!full.trim()) {
        setActivities([]);
        recordDiag('chat.réponseVide', `tour ${toolRound} — msg: ${msg.slice(0, 80)}`);
        if (toolRound > 0) {
          addMessageToConversation(activeWorkspace.id, activeConversation.id, {
            role: 'assistant',
            content: '_(La suite de la réponse n’a pas abouti — le modèle est reparti sans texte. Relance-moi pour que je continue.)_',
          });
        } else {
          showToast('Réponse vide du modèle — réessaie dans un instant', { tone: 'error' });
        }
        return;
      }
      // Dépouille les marqueurs de tâches cochées par l'agent : [x:task-…]
      const doneIds = [...full.matchAll(/\[x:(task-[a-zA-Z0-9-]+)\]/g)].map(m => m[1]);
      let finalContent = full;
      if (doneIds.length > 0) {
        finalContent = full.replace(/\s*\[x:task-[a-zA-Z0-9-]+\]/g, '').trim();
        doneIds.forEach(id => completeTask(activeWorkspace.id, id));
        showToast(`${doneIds.length} tâche(s) cochée(s)`, { tone: 'success' });
      }

      // ── Boucle d'outils CLIENT : [OUTIL:nom:{json}] → exécution réelle ──
      // L'application exécute les outils (bibliothèque, JS sandbox, GitHub)
      // puis relance l'IA avec les résultats (3 tours maximum).
      const toolCalls = parseToolCalls(finalContent);
      if (toolCalls.length > 0 && toolRound < 3) {
        // Un éventuel marqueur [QUESTIONNAIRE] dans ce tour est retiré : l'IA
        // le réémettra au tour suivant, après avoir vu les résultats d'outils.
        const cleanContent = stripQuestionnaire(stripToolCalls(finalContent, toolCalls));
        if (cleanContent.trim()) {
          addMessageToConversation(activeWorkspace.id, activeConversation.id, { role: 'assistant', content: cleanContent, thinking: lastThinkingRef.current || undefined });
        }
        try {
          const outcomes: { call: ClientToolCall; outcome: ToolOutcome }[] = [];
          for (const call of toolCalls) {
            // Respect des bascules « Outils IA » : un outil désactivé ne
            // s'exécute pas — l'IA reçoit l'explication et peut s'adapter.
            const toggleId = TOOL_TOGGLES[call.name];
            if (toggleId && !bot.agentTools.some((t: any) => t.id === toggleId && t.enabled)) {
              outcomes.push({
                call,
                outcome: {
                  ok: false,
                  summary: `${call.name} : outil désactivé`,
                  detail: `L'outil « ${call.name} » est désactivé dans les réglages du chat (bouton « + » → Outils IA). Demande à l'utilisateur de l'activer, ou conclus avec ce que tu sais déjà.`,
                },
              });
              pushActivity(`outil-${call.name}-${outcomes.length}`, `${call.name} désactivé (réglage)`, 'block');
              continue;
            }
            pushActivity(`outil-${call.name}-${outcomes.length}`, `Outil ${call.name}…`, 'precision-manufacturing');
            if (call.name === 'lire_fichier_github') {
              call.args = { ...call.args, token: resolveGitHubToken(bot.connectedApps) ?? undefined };
            }
            const outcome = await executeClientTool(call, activeWorkspace, {
              updateFile, addFile, addSubFolder,
              // Miroir disque : l'écriture de l'agent est répercutée dans le
              // dossier local relié (vault / dépôt local). Un échec n'est plus
              // silencieux : toast + trace de diagnostic.
              mirrorToDisk: (loc, relPath, content) => {
                const fld = activeWorkspace.database.folders.find((f: any) =>
                  typeof loc === 'string' ? loc === f.id : loc !== null && loc.folderId === f.id);
                const meta = fld?.vault ?? fld?.repo;
                if (meta && meta.sourceKind === 'local') {
                  void vaultWriteFile(meta, relPath, content).then(r => {
                    if (!r.ok) {
                      recordDiag('agent.miroir.échec', `${relPath} — ${r.error ?? 'inconnue'}`);
                      showToast(`Disque : ${r.error ?? 'écriture impossible'} (${relPath})`, { tone: 'error' });
                    }
                  });
                }
              },
            });
            outcomes.push({ call, outcome });
            pushActivity(
              `outil-${call.name}-${outcomes.length - 1}`,
              outcome.summary,
              outcome.ok ? 'check-circle' : 'error-outline',
              outcome.detail.split('\n').slice(0, 3).join('\n').slice(0, 280),
            );
          }
          const resultsText = formatToolResults(outcomes);
          addMessageToConversation(activeWorkspace.id, activeConversation.id, { role: 'user', content: resultsText });
          activityTimers.forEach(clearTimeout);
          const nextHistory = [
            ...history,
            { role: 'user', content: msg },
            ...(cleanContent.trim() ? [{ role: 'assistant', content: cleanContent }] : []),
          ];
          await runGeneration(resultsText, nextHistory, toolRound + 1);
          return;
        } catch (e: any) {
          // Un échec d'outil ne doit JAMAIS laisser la conversation suspendue
          // sans explication visible.
          recordDiag('chat.boucleOutils.erreur', e?.message ?? 'inconnue');
          setActivities([]);
          addMessageToConversation(activeWorkspace.id, activeConversation.id, {
            role: 'assistant',
            content: `_(Erreur pendant l’exécution des outils : ${e?.message ?? 'inconnue'} — tu peux me relancer.)_`,
          });
          return;
        }
      }
      if (toolCalls.length > 0) {
        // 3 tours déjà atteints : on retire les marqueurs et on conclut
        finalContent = `${stripToolCalls(finalContent, toolCalls)}\n\n_(Limite de 3 tours d'outils consécutifs atteinte — les actions restantes n'ont pas été exécutées.)_`;
      }
      // ── Questionnaire interactif : [QUESTIONNAIRE:{…}] ──
      // L'IA demande des précisions à choix : on retire le marqueur du texte,
      // on attache la structure parsée à la bulle et on NE relance PAS l'IA —
      // elle reprendra quand l'utilisateur aura envoyé ses réponses.
      const questionnaireData = activeConversation?.kind === 'simulation' ? null : parseQuestionnaire(finalContent);
      if (questionnaireData) {
        finalContent = stripQuestionnaire(finalContent);
      }
      setActivities([]);
      let dilemmaData: { question: string; options: string[] } | null = null;
      if (activeConversation?.kind === 'simulation') {
        const pd = parseDilemma(finalContent);
        finalContent = pd.rest;
        dilemmaData = pd.dilemma;
      }
      let endingData: 'won' | 'lost' | null = null;
      if (activeConversation?.kind === 'simulation') {
        const pe = parseEnding(finalContent);
        finalContent = pe.rest;
        endingData = pe.ending;
      }
      // ── Balises de commandes de l'IA [/commande …] : retirées du texte enregistré ;
      // exécutées après l'enregistrement de la bulle (liées à elle pour Régénérer). ──
      let aiCommands: ParsedSceneCommand[] = [];
      if (activeConversation?.kind === 'simulation') {
        const tags = extractCommandTags(finalContent);
        finalContent = tags.text;
        aiCommands = tags.commands;
      }
      let simClockUpdated = false;
      // ── Temps in-game : [TEMPS:…] en tête → avance l’horloge ; marqueur seulement si le jour change ──
      if (activeConversation?.kind === 'simulation' && simData) {
        const tm = parseTimeMarker(finalContent);
        if (tm) {
          finalContent = tm.rest;
          const before = clockOverrideRef.current ?? simData.world.clock ?? defaultClock();
          // Scène tendue : pas de saut de temps (le marqueur est retiré, l'horloge ne bouge pas).
          const tenseNoJump = isTenseScene([...history.map((h) => h.content), msg, finalContent]);
          const after = tenseNoJump ? before : (tm.absolute ?? (tm.minutes ? advanceClock(before, tm.minutes) : before));
          if (after !== before) {
            clockOverrideRef.current = after;
            let nextFcClock = simData.featureContent;
            if (simData.features?.needs) {
              const b = parseClock(before);
              const a = parseClock(after);
              const mins = b && a ? (a.getTime() - b.getTime()) / 60000 : (tm.minutes ?? 0);
              if (mins > 0) {
                const fcc = emptyFeatureContent(simData.featureContent);
                const prevNeeds = emptyNeeds(fcc.needs);
                const decayed = decayNeeds(prevNeeds, mins);
                nextFcClock = { ...fcc, needs: decayed };
                for (const k of newlyCriticalNeeds(prevNeeds, decayed)) {
                  showToast(`Besoin critique : ${NEED_META[k].label} (${decayed[k]}/100)`, { tone: 'warning' });
                }
              }
            }
            simClockUpdated = true;
            // Dernier état persisté (ref) : ne pas écraser ce qui a changé pendant
            // la génération (ex. choix de dilemme enregistré au clic).
            const latestSim = simDataRef.current ?? simData;
            updateSimulation(activeWorkspace.id, activeConversation.id, {
              ...latestSim,
              world: { ...latestSim.world, clock: after },
              featureContent: nextFcClock,
              ending: endingData ? { result: endingData, at: new Date().toISOString() } : simData.ending,
            });
            if (clockDayChanged(before, after)) {
              addMessageToConversation(activeWorkspace.id, activeConversation.id, {
                role: 'assistant',
                content: `${TIME_MARKER_PREFIX}${formatClockFr(after)}`,
              });
            }
          }
        }
      }
      if (endingData && simData && !simClockUpdated) {
        const latestSim = simDataRef.current ?? simData;
        updateSimulation(activeWorkspace.id, activeConversation.id, {
          ...latestSim,
          world: { ...latestSim.world, clock: clockOverrideRef.current ?? latestSim.world.clock },
          ending: { result: endingData, at: new Date().toISOString() },
        });
      }
      if (endingData) {
        showToast(endingData === 'won' ? 'Partie gagnée !' : 'Partie perdue…', { tone: endingData === 'won' ? 'success' : 'error' });
      }
      const replyMsgId = addMessageToConversation(activeWorkspace.id, activeConversation.id, {
        role: 'assistant',
        content: finalContent,
        thinking: lastThinkingRef.current || undefined,
        questionnaire: questionnaireData ?? undefined,
        dilemma: dilemmaData ?? undefined,
      });
      // Cohérence (état d'AVANT la réponse) : un mort ou un sorti qui parle → indicateur
      // avec « Régénérer » ; la bulle reste affichée telle quelle.
      const coherence = activeConversation?.kind === 'simulation' && simDataRef.current
        ? checkReplyCoherence(simDataRef.current, finalContent, aiCommands)
        : [];
      // Initiative de l'IA : commandes exécutées par l'application (indicateur + Annuler).
      if (activeConversation?.kind === 'simulation' && aiCommands.length) {
        applySceneCommandsRef.current(aiCommands, 'tag', replyMsgId);
      }
      // Changements déduits du récit par l'application (morts) : appliqués tout de suite, annulables.
      if (activeConversation?.kind === 'simulation' && simDataRef.current) {
        const auto = applyDeathDetection(simDataRef.current, finalContent, { messageId: replyMsgId });
        commitSceneChangesRef.current(auto.changes);
      }
      // Langue de la narration : un paragraphe de narration nettement dans une autre langue
      // est signalé avec « Régénérer » (pas de relance automatique).
      if (activeConversation?.kind === 'simulation' && replyMsgId) {
        const target = normalizeNarrationLanguage(simDataRef.current?.world?.narrationLanguage);
        const issue = checkNarrationLanguage(simDataRef.current, finalContent, target);
        if (issue) pushSystemIndicator([lineWithRegenRef(narrationLanguageLine(issue, narrationLanguageName(target)), replyMsgId)]);
      }
      if (coherence.length && replyMsgId) {
        pushSystemIndicator(coherence.map((c) => lineWithRegenRef(coherenceLine(c), replyMsgId)));
      }
      // Mémoire Simulation : MAJ si [[wikilinks]] dans le tour (user + IA)
      maybeAutoUpdateMemoryRef.current({
        lastUser: lastUserMsgRef.current,
        lastAssistant: finalContent,
        messageCount: (activeConversation.messages?.length ?? 0) + 1,
      });
      // NB : seuls les marqueurs [x:task-…] (voir ci-dessus) cochent les tâches.
      // On ne coche PAS toutes les tâches dues automatiquement : une tâche non
      // traitée par l'agent doit rester ouverte jusqu'à être réellement faite.
    } catch (err: any) {
      setStreamingText('');
      setActivities([]);
      if (err?.name === 'AbortError' || String(err?.message || '').includes('interrompue')) {
        // handled by handleStop / abort
      } else {
        recordDiag('chat.generation.erreur', `tour ${toolRound} — ${err?.message ?? 'inconnue'}`);
        // Une bulle visible (et pas seulement une alerte) : la conversation
        // garde une affordance « régénérer » au lieu d'un message orphelin.
        if (activeConversation) {
          addMessageToConversation(activeWorkspace.id, activeConversation.id, {
            role: 'assistant',
            content: `_(Erreur pendant la génération : ${err?.message ?? 'inconnue'} — tu peux me relancer.)_`,
          });
        }
        showToast('Erreur de génération', { tone: 'error' });
      }
    } finally {
      activityTimers.forEach(clearTimeout);
      releaseLocalServer();
      if (abortRef.current === controller) abortRef.current = null;
      // Boucle d'outils : le tour suivant a déjà repris le verrou (même chaîne d'appels).
      if (abortRef.current === null || abortRef.current === controller) generationBusyRef.current = false;
      // Indispensable : sans remise à faux, la roue reste affichée et le
      // composeur est bloqué (impossible d'envoyer le message suivant).
      setIsLoading(false);
      setThinkingText('');
      lastThinkingRef.current = '';
    }
  };

  const handleRegenerate = async (assistantMsgId: string, extraInjections: string[] = []) => {
    if (!activeConversation) return;
    if (reportBusyRef.current) {
      showToast('Examen du signalement en cours — attends la fin', { tone: 'info' });
      return;
    }
    // Verrou anti-double-envoi : une génération réellement en cours bloque
    // Régénérer (avec un message, pas en silence). Un verrou resté pris sans
    // génération active (flux arrêté qui ne s'est jamais terminé) est libéré.
    if (isStaleGenerationLock({ busy: generationBusyRef.current, loading: isLoading, hasController: !!abortRef.current })) {
      recordDiag('chat.régénérer.verrouPérimé', 'verrou libéré');
      generationBusyRef.current = false;
    }
    if (isLoading || generationBusyRef.current) {
      showToast('Génération en cours — attends la fin pour régénérer', { tone: 'info' });
      return;
    }
    const msgs = activeConversation.messages as any[];
    const plan = planRegeneration(msgs, assistantMsgId);
    if (!plan.ok) {
      recordDiag('chat.régénérer.impossible', plan.reason + ' — ' + assistantMsgId);
      showToast('Impossible de régénérer ce message', { tone: 'error' });
      return;
    }
    const history = plan.history.map((m: any) => ({ role: m.role, content: historyLineWithAttachments(withDilemmaCard(m.content, m.dilemma), m.attachments) }));
    if (activeConversation.kind === 'simulation') {
      updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) =>
        clearSimulationEnding(undoChangesForMessages(sim, plan.removedIds)),
      );
    }
    truncateMessagesAfter(activeWorkspace.id, activeConversation.id, plan.targetId);
    // Sans injection supplémentaire, appel identique à avant (Régénérer classique).
    if (extraInjections.length) await runGeneration(plan.prompt, history, 0, extraInjections);
    else await runGeneration(plan.prompt, history);
  };

  // ── Signaler la dernière réponse du RP ──
  // 1. appel isolé : l'IA examine la réponse signalée et rédige un rapport ;
  // 2. rapport enregistré dans le profil (profile.roleplay.reports), avec le
  //    texte de la réponse fautive (la régénération la supprime) ;
  // 3. régénération en tenant compte du rapport (injection en fin de prompt,
  //    jamais un message de la conversation). Aucune nouvelle tentative
  //    automatique si la nouvelle réponse est encore fautive.
  // Si l'examen échoue, le signalement brut est enregistré et sert à régénérer.
  const handleSubmitReport = async (kinds: ReportKind[], detail: string) => {
    const targetId = reportTargetId;
    setReportTargetId(null);
    if (!targetId || !activeConversation || activeConversation.kind !== 'simulation') return;
    if (isLoading || generationBusyRef.current || reportBusy) {
      showToast('Génération en cours — attends la fin pour signaler', { tone: 'info' });
      return;
    }
    const msgs = (activeConversation.messages ?? []) as any[];
    const target = msgs.find((m) => String(m.id) === String(targetId));
    if (!target || target.role !== 'assistant') return;
    const sim = activeConversation.simulation;
    const faultyText = stripHistoryMarkers(String(target.content ?? '')).trim();
    const previousTurns = previousTurnsBefore(msgs, targetId, (c) => isStoryMarker(c) || c.startsWith(TIME_MARKER_PREFIX));
    const rules = createRuleRenderer(getRoleplaySettings(profile).ruleOverrides);
    setReportBusy(true);
    reportBusyRef.current = true;
    setActivities((prev) => [...prev, { key: 'report-' + Date.now(), label: 'Examen de la réponse signalée…', icon: 'flag', status: 'running' as ActivityStatus }]);
    let analysis = '';
    const examineInstruction = rules('reportExamine').trim();
    if (examineInstruction) {
      try {
        const raw = await sendChatMessage(
          buildExamineUser({ kinds, detail, previousTurns, faultyText }), [],
          { ...bot, llmConfig: { ...bot.llmConfig, temperature: Math.min(bot.llmConfig.temperature, 0.3) } },
          activeWorkspace, undefined, profile, [], '', undefined,
          {
            isolated: {
              system: buildExamineSystem(examineInstruction, {
                narrationLanguage: narrationLanguageName(sim?.world?.narrationLanguage),
                personaName: getActivePersona(sim)?.name,
              }),
              maxTokens: 2048,
            },
          },
        );
        analysis = cleanExamineOutput(raw);
      } catch (e: any) {
        recordDiag('rp.signalement.examenÉchec', e?.message ?? 'inconnue');
        analysis = '';
      }
    }
    const report: RoleplayReport = {
      id: makeReportId(),
      at: new Date().toISOString(),
      conversationId: activeConversation.id,
      conversationTitle: String(activeConversation.title ?? ''),
      messageId: String(targetId),
      kinds,
      detail,
      faultyText,
      previousTurns,
      analysis,
      status: analysis ? 'examined' : 'raw',
    };
    const nextReports = addRoleplayReport(reportsRef.current, report);
    reportsRef.current = nextReports;
    updateProfile({ roleplay: { ...getRoleplaySettings(profile), reports: nextReports } });
    setActivities([]);
    setReportBusy(false);
    reportBusyRef.current = false;
    showToast(
      analysis ? 'Rapport enregistré — régénération de la réponse…' : 'Examen non abouti : signalement enregistré, régénération…',
      { tone: analysis ? 'success' : 'info' },
    );
    await handleRegenerate(String(targetId), [buildRegenerationBlock(report, rules)].filter((t) => !!t.trim()));
  };

  // Éditer un message utilisateur : NON destructif au clic. Le texte est
  // chargé dans le composeur avec un bandeau d'édition ; la troncature de la
  // suite de la conversation n'intervient QU'à l'envoi du message corrigé
  // (annuler ne perd donc rien, contrairement à l'ancien comportement).
  const handleEditUserMessage = (msgId: string, content: string) => {
    if (isLoading || !activeConversation) return;
    setEditingMsg({ id: msgId, prevInput: composerStore.get() });
    setInput(content);
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  // Réponses du questionnaire interactif : formatées comme un message
  // utilisateur explicite — l'IA poursuit avec ces choix en main.
  const handleQuestionnaireSubmit = (answers: QuestionnaireAnswer[]) => {
    const lines = answers.map((a, i) => `${i + 1}. ${a.question} → ${a.answer}`);
    void handleSend(`[RÉPONSES AU QUESTIONNAIRE]\n${lines.join('\n')}`);
  };

  const handleSend = async (override?: string) => {
    // NB : onPress={handleSend} passe l'événement de clic en 1er argument —
    // on n'accepte qu'une vraie chaîne comme override.
    const fromInput = typeof override !== 'string';
    let msg = (fromInput ? composerStore.get() : override).trim();
    if (!activeConversation) return;
    if (activeConversation.kind === 'simulation' && activeConversation.simulation?.ending && !editingMsg) return;

    // ── Génération en cours : mise en file d'attente (au lieu d'ignorer
    // silencieusement la frappe sur Entrée). ──
    const hasPendingAtt = activeConversation.kind !== 'simulation' && pendingAttachments.length > 0;
    if (isLoading || generationBusyRef.current || reportBusyRef.current) {
      if (hasPendingAtt) {
        showToast('Attends la fin de la réponse pour envoyer un message avec pièce jointe', { tone: 'info' });
        return;
      }
      if (!msg) return;
      setQueuedMsgs(q => [...q, msg]);
      if (fromInput) {
        setInput('');
        persistDraft(activeWorkspace.id, activeConversation.id, '');
      }
      showToast('Génération en cours — message mis en file d\'attente', { tone: 'info' });
      return;
    }
    if (!msg && !hasPendingAtt) return;

    // ── Raccourcis « /commande » des modes du workspace (/court, /debug…) :
    // active le mode correspondant et envoie le reste du texte. ──
    if (msg.startsWith('/')) {
      const [token, ...rest] = msg.split(/\s+/);
      const mode = activeWorkspace.modes.find((m: any) =>
        (m.shortcut ?? '').toLowerCase() === token.toLowerCase());
      if (mode) {
        if (!mode.enabled) {
          toggleMode(activeWorkspace.id, mode.id);
          showToast(`Mode « ${mode.label} » activé`, { tone: 'success' });
        }
        msg = rest.join(' ').trim();
        if (!msg && !hasPendingAtt) {
          if (fromInput) {
            setInput('');
            persistDraft(activeWorkspace.id, activeConversation.id, '');
          }
          return;
        }
      }
    }

    // ── Commandes de scène (/lieu, /mort, /objet…) : roleplay seulement, APRÈS les
    // raccourcis de mode (un mode du workspace garde la priorité sur son raccourci).
    // Exécutées par l'application, sans appel à l'IA ; le reste du message part normalement. ──
    if (activeConversation.kind === 'simulation' && msg.startsWith('/') && !editingMsg) {
      const { commands, rest } = splitCommandMessage(msg);
      if (commands.length) {
        applySceneCommandsRef.current(commands, 'command');
        msg = rest;
        if (!msg && !hasPendingAtt) {
          if (fromInput) {
            setInput('');
            persistDraft(activeWorkspace.id, activeConversation.id, '');
          }
          return;
        }
      }
    }

    // ── Édition d'un message antérieur : la troncature n'a lieu QU'ICI ──
    if (editingMsg) {
      if (activeConversation.kind === 'simulation' && activeConversation.simulation?.ending) {
        updateSimulationWith(activeWorkspace.id, activeConversation.id, clearSimulationEnding);
      }
      truncateMessagesAfter(activeWorkspace.id, activeConversation.id, editingMsg.id);
      setEditingMsg(null);
    }

    const sentAttachments = activeConversation.kind !== 'simulation' ? pendingAttachments : [];
    if (sentAttachments.length > 0) {
      setPendingAttachments([]);
    }

    setInput('');
    persistDraft(activeWorkspace.id, activeConversation.id, '');
    addMessageToConversation(activeWorkspace.id, activeConversation.id, {
      role: 'user',
      content: msg,
      ...(sentAttachments.length > 0 ? { attachments: sentAttachments } : {}),
    });

    const resolvedAtt = sentAttachments.length > 0
      ? await resolveChatAttachments(sentAttachments)
      : { fileContextBlock: '', images: [] as ChatImagePayload[], warnings: [] as string[] };
    if (resolvedAtt.warnings.length > 0) {
      showToast(resolvedAtt.warnings[0], { tone: 'info' });
    }
    const modelMsg = sentAttachments.length > 0
      ? buildUserMessageForModel(msg, resolvedAtt)
      : msg;

    // ── Automatisations : déclencheurs réellement évalués à chaque message ──
    // (message_received / keyword / conversation_start → inject_prompt,
    // notify, set_mode ; l'exécution est tracée via recordAutomationRun.)
    const autoInjections: string[] = [];
    for (const auto of getActiveAutomations(activeWorkspace.id)) {
      const keywords = (auto.triggerKeyword ?? '')
        .split(/[|,]/).map(s => s.trim().toLowerCase()).filter(Boolean);
      const fired =
        auto.trigger === 'message_received' ||
        (auto.trigger === 'keyword' && keywords.length > 0 && keywords.some(k => msg.toLowerCase().includes(k))) ||
        (auto.trigger === 'conversation_start' && activeConversation.messages.length === 0);
      if (!fired) continue;
      recordAutomationRun(activeWorkspace.id, auto.id);
      if (auto.action === 'inject_prompt' && auto.actionPayload?.trim()) {
        autoInjections.push(`[AUTOMATISATION « ${auto.name} »] ${auto.actionPayload}`);
      } else if (auto.action === 'notify' && auto.actionPayload?.trim()) {
        showToast(auto.actionPayload, { tone: 'info' });
      } else if (auto.action === 'set_mode' && auto.actionPayload) {
        const mode = activeWorkspace.modes.find((m: any) => m.id === auto.actionPayload);
        if (mode && !mode.enabled) {
          toggleMode(activeWorkspace.id, mode.id);
          showToast(`Mode « ${mode.label} » activé par « ${auto.name} »`, { tone: 'info' });
        }
      }
    }

    // Historique : tout ce qui PRÉCÈDE le message envoyé. En mode édition,
    // ce sont les messages antérieurs au message corrigé (la troncature vient
    // de retirer le reste dans le contexte ; la closure locale, elle, garde
    // l'instantané d'avant troncature — d'où le slice explicite).
    const editBaseIdx = editingMsg
      ? chatMessages.findIndex((m: any) => m.id === editingMsg.id)
      : -1;
    const history = (editBaseIdx >= 0 ? chatMessages.slice(0, editBaseIdx) : chatMessages)
      .map((m: any) => ({ role: m.role, content: historyLineWithAttachments(withDilemmaCard(m.content, m.dilemma), m.attachments) }));
    await runGeneration(modelMsg, history, 0, autoInjections, resolvedAtt.images);
  };

  // ── » Continuer : suite du roleplay SANS message utilisateur visible ──
  const handleContinueRoleplay = async () => {
    if (!activeConversation || isLoading || generationBusyRef.current || reportBusyRef.current) return;
    const history = chatMessages.map((m: any) => ({ role: m.role, content: withDilemmaCard(m.content, m.dilemma) }));
    await runGeneration(CONTINUE_INSTRUCTION, history);
  };

  // ── Draine la file d'attente dès que la génération se termine ──
  // (passe par une ref pour toujours appeler la version à jour de handleSend)
  const sendRef = useRef(handleSend);
  sendRef.current = handleSend;
  useEffect(() => {
    if (isLoading || queuedMsgs.length === 0) return;
    const [next, ...rest] = queuedMsgs;
    setQueuedMsgs(rest);
    void sendRef.current(next);
  }, [isLoading, queuedMsgs]);

  const handleNavigate = (wsId: string, convId?: string) => {
    setActiveWorkspace(wsId);
    if (convId) setActiveConversation(wsId, convId);
  };

  // ── Panneau latéral droit : fichiers / instructions / sites ──────
  const openWorkspaceDatabase = () => {
    setShowSidePanel(false);
    router.push({ pathname: '/workspace-database', params: { wsId: activeWorkspace.id } });
  };

  const openWorkspaceSettings = () => {
    setShowSidePanel(false);
    router.push({ pathname: '/workspace-settings', params: { wsId: activeWorkspace.id } });
  };

  // Export de la conversation active en Markdown (téléchargement web ;
  // presse-papiers sur natif, où le téléchargement n'existe pas).
  const handleExportConversation = async () => {
    if (!activeConversation || chatMessages.length === 0) {
      showToast('Conversation vide — rien à exporter', { tone: 'warning' });
      return;
    }
    const md = buildConversationMarkdown(activeConversation, activeWorkspace.name, bot.name);
    const safeName = (activeConversation.title || 'conversation').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'conversation';
    if (downloadText(`${safeName}.md`, md)) {
      showToast('Conversation exportée en Markdown', { tone: 'success' });
    } else {
      try {
        await Clipboard.setStringAsync(md);
        showToast('Export fichier indisponible ici — conversation copiée dans le presse-papiers', { tone: 'info' });
      } catch {
        showToast('Export impossible', { tone: 'error' });
      }
    }
  };


  const isSimulation = activeConversation?.kind === 'simulation';
  const simData = activeConversation?.simulation;
  const simDataRef = useRef(simData);
  const commitSceneChangesRef = useRef<(changes: SceneChange[]) => void>(() => {});
  const speakerTriggeredRef = useRef<Set<string>>(new Set());
  const pendingSceneEventRef = useRef<'death' | 'newSpeaker' | 'command' | null>(null);
  const applySceneCommandsRef = useRef<(cmds: ParsedSceneCommand[], source: 'command' | 'tag', messageId?: string) => void>(() => {});
  simDataRef.current = simData;
  const [exploringNext, setExploringNext] = useState(false);
  // Horloge in-game : la ref suit toujours la dernière valeur persistée
  useEffect(() => {
    clockOverrideRef.current = simData?.world?.clock ?? null;
  }, [activeConversation?.id, simData?.world?.clock]);
  const needsSimSetup = !!(isSimulation && simData && (!simData.setupComplete || simEditMode));
  const activeSimPersona = getActivePersona(simData);
  const simThemeId: SimulationThemeId = (simData?.theme as SimulationThemeId) || 'default';
  const simThemeColors = isSimulation ? resolveSimulationThemeColors(simThemeId) : null;
  const chatBg = simThemeColors?.bg ?? C.bg;
  const roleplayLimits = getRoleplaySettings(profile);
  const inputMaxLength = isSimulation ? roleplayLimits.maxUserChars : 4000;

  // Toujours sur l'état le plus récent : une modification faite pendant un appel
  // asynchrone (sélecteur de photo, passe mémoire…) n'écrase plus ce qui a changé entre-temps.
  const persistSimMemory = (nextMemory: import('@/types/simulation').SimulationMemory) => {
    updateSimMemory(() => nextMemory);
  };
  const updateSimMemory = (
    fn: (memory: import('@/types/simulation').SimulationMemory) => import('@/types/simulation').SimulationMemory,
  ) => {
    if (!activeConversation || !simData) return;
    updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) => ({
      ...sim,
      memory: fn(sim.memory ?? emptySimulationMemory()),
    }));
  };

  /**
   * Modifications manuelles de la mémoire : un champ édité au clavier déclenche une mise à jour
   * par frappe. On attend une pause (1,2 s) par élément avant d'émettre un seul indicateur,
   * avec le nom final (évite « lieu U », « lieu Us », « lieu Usi »…).
   */
  const pendingManualEditRef = useRef<Map<string, { line: string; baseline: any; timer: ReturnType<typeof setTimeout> }>>(new Map());
  const findMemoryItem = (section: string, id: string) =>
    (((simDataRef.current ?? simData)?.memory ?? emptySimulationMemory()) as any)[section]?.find((x: any) => x.id === id);
  const queueManualEditIndicator = (key: string, line: string, section: string, id: string, baseline: any) => {
    const pending = pendingManualEditRef.current;
    const prev = pending.get(key);
    if (prev) clearTimeout(prev.timer);
    // On garde l'état d'avant la première frappe : modifier puis revenir à la valeur
    // initiale avant la fin du délai n'émet aucune notification.
    const base = prev ? prev.baseline : baseline;
    const timer = setTimeout(() => {
      const cur = pending.get(key);
      pending.delete(key);
      if (cur && memoryItemContentChanged(cur.baseline, findMemoryItem(section, id))) pushSystemIndicator([cur.line]);
    }, 1200);
    pending.set(key, { line, baseline: base, timer });
  };

  /** Ajoute un indicateur système en bas de la conversation (regroupé avec le précédent s'il est encore le dernier message). */
  const pushSystemIndicator = (lines: string[]) => {
    if (!activeConversation || !lines.length) return;
    pushSystemIndicatorLines(activeWorkspace.id, activeConversation.id, lines);
  };

  /** Changements calculés par l'application (morts…) : appliqués sur l'état le plus récent, avec indicateur et bouton. */
  const commitSceneChanges = (changes: SceneChange[]) => {
    if (!activeConversation || !changes.length) return;
    if (changes.some((c) => c.state === 'applied')) pendingSceneEventRef.current = 'death';
    updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) =>
      changes.reduce((acc, c) => recordChange(acc as any, c) as any, sim));
    pushSystemIndicator(changes.map((c) => lineWithChangeRef(c.label, c.id)));
  };

  /**
   * Commandes de scène (joueuse : source « command ») : exécutées dans l'ordre sur
   * l'état le plus récent, inscrites au journal, indicateur avec bouton Annuler.
   * Une commande refusée (module désactivé, argument invalide) est signalée.
   */
  const applySceneCommands = (cmds: ParsedSceneCommand[], source: 'command' | 'tag', messageId?: string) => {
    if (!activeConversation || !simDataRef.current || !cmds.length) return;
    let sim: any = { ...simDataRef.current, world: { ...simDataRef.current.world, clock: clockOverrideRef.current ?? simDataRef.current.world.clock } };
    const changes: SceneChange[] = [];
    const lines: string[] = [];
    const days: string[] = [];
    const features = emptySimulationFeatures(sim.features);
    for (const c of cmds) {
      const res = executeSceneCommand(sim, c, { source, messageId, features });
      if (!res.ok) {
        if (source === 'command') lines.push(`Commande refusée — ${res.error}`);
        continue;
      }
      sim = recordChange(sim, res.change);
      changes.push(res.change);
      lines.push(lineWithChangeRef(source === 'tag' ? `Initiative de l’IA — ${res.change.label}` : res.change.label, res.change.id));
      if (res.dayChanged) days.push(res.dayChanged.after);
    }
    if (changes.length) {
      const died = changes.some((c) => c.state === 'applied' && (c.kind === 'mort' || c.kind === 'vivant'));
      if (died || pendingSceneEventRef.current !== 'death') pendingSceneEventRef.current = died ? 'death' : 'command';
      updateSimulationWith(activeWorkspace.id, activeConversation.id, (cur) =>
        changes.reduce((acc, c) => recordChange(acc as any, c) as any, cur));
      if (sim.world?.clock) clockOverrideRef.current = sim.world.clock;
      for (const d of days) {
        addMessageToConversation(activeWorkspace.id, activeConversation.id, { role: 'assistant', content: `${TIME_MARKER_PREFIX}${formatClockFr(d)}` });
      }
    }
    pushSystemIndicator(lines);
  };
  applySceneCommandsRef.current = applySceneCommands;

  /** Bouton d'un indicateur : Annuler (appliqué), Appliquer (proposé), Rétablir (annulé). */
  const handleIndicatorChangeAction = (changeId: string) => {
    if (!activeConversation) return;
    updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) => {
      const st = stateOfChange(sim.sceneLog, changeId);
      if (st === 'applied') return undoChange(sim, changeId);
      if (st === 'suggested' || st === 'undone') return confirmChange(sim, changeId);
      return sim;
    });
  };

  commitSceneChangesRef.current = commitSceneChanges;

  const handleExploreNext = async () => {
    if (!activeConversation || !simData?.ending || exploringNext) return;
    setExploringNext(true);
    try {
      const history = (activeConversation.messages ?? [])
        .filter((m: any) => !isSystemIndicator(m.content))
        .filter((m: any) => !String(m.content ?? '').startsWith(TIME_MARKER_PREFIX))
        .map((m: any) => ({ role: m.role as 'user' | 'assistant' | 'system', content: String(m.content ?? '') }));
      const summary = await generateContinuationSummary({ sim: simData, messages: history, bot, result: simData.ending.result, rules: createRuleRenderer(getRoleplaySettings(profile).ruleOverrides) });
      if (!summary) throw new Error('Résumé vide');
      const prevCtx = simData.world.backgroundContext?.trim() ?? '';
      const label = simData.ending.result === 'won' ? 'victoire' : 'défaite';
      forkSimulationConversation(activeWorkspace.id, {
        title: `${simData.world.title || activeConversation.title} — la suite`,
        messages: [{
          id: `msg-${Date.now()}-suite`,
          role: 'assistant',
          content: `<<<narr>>>\n**La suite…** (partie précédente : ${label})\n\n${summary}`,
          timestamp: new Date(),
        } as any],
        simulation: {
          ...snapshotSimulation(simData),
          ending: undefined,
          saves: [],
          originConversation: {
            conversationId: activeConversation.id,
            title: activeConversation.title,
            endingResult: simData.ending.result,
            kind: 'continuation',
          },
          world: {
            ...simData.world,
            clock: clockOverrideRef.current ?? simData.world.clock,
            backgroundContext: `${prevCtx ? `${prevCtx}\n\n` : ''}### Partie précédente (${label})\n${summary}`,
          },
        },
      });
      showToast('Nouvelle partie créée : la suite', { tone: 'success' });
    } catch (e: any) {
      showToast(`Impossible de préparer la suite : ${e?.message ?? e}`, { tone: 'error' });
    } finally {
      setExploringNext(false);
    }
  };

  const resetCurrentSimulationNow = () => {
    if (!activeConversation || !simData) return;
    // Une passe de mémoire en cours ne doit pas réécrire l'ancienne mémoire
    memoryResetEpochRef.current += 1;
    // La mémoire se régénérera d'elle-même après la 1re réponse de l'IA de la nouvelle partie
    firstReplyTriggeredRef.current.delete(activeConversation.id + '|first-ai-reply');
    clearConversation(activeWorkspace.id, activeConversation.id);
    // Sur l'état le plus récent (pas une copie capturée à l'ouverture du
    // menu) : la page de création repart du dernier bienvenue sauvegardé.
    updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) => resetSimulationForNewGame(sim));
    setShowPlusPopover(false);
    setSimPlusView('menu');
    setSimEditMode(null);
  };

  const handleUnlockEnding = () => {
    if (!activeConversation || !simData?.ending) return;
    updateSimulationWith(activeWorkspace.id, activeConversation.id, clearSimulationEnding);
    showToast('Conversation déverrouillée — tu peux reprendre ou éditer un tour', { tone: 'info' });
  };

  const handleRewindBeforeEnding = () => {
    if (!activeConversation || !simData) return;
    const plan = computeRewindBeforeEnding((activeConversation.messages ?? []) as any[]);
    if (!plan.keepMessageId) {
      updateSimulationWith(activeWorkspace.id, activeConversation.id, clearSimulationEnding);
      showToast('Conversation déverrouillée', { tone: 'info' });
      return;
    }
    updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) =>
      clearSimulationEnding(undoChangesForMessages(sim, plan.removedIds)),
    );
    keepMessagesThrough(activeWorkspace.id, activeConversation.id, plan.keepMessageId);
    showToast('Retour juste avant la fin — tu peux tenter un autre choix', { tone: 'success' });
  };

  const handleReplayInNewConversation = () => {
    if (!activeConversation || !simData) return;
    const nextSim = buildReplaySimulation(simData, {
      conversationId: activeConversation.id,
      title: activeConversation.title,
      endingResult: simData.ending?.result,
    });
    const baseTitle = simData.world?.title?.trim() || activeConversation.title;
    forkSimulationConversation(activeWorkspace.id, {
      title: `${baseTitle} — nouvelle partie`,
      messages: [],
      simulation: nextSim,
    });
    showToast('Nouvelle partie créée (l’ancienne conversation reste accessible)', { tone: 'success' });
  };

  const handleBranchDilemma = (action: Extract<AlternativeEndingAction, { type: 'branch-dilemma' }>) => {
    if (!activeConversation || !simData) return;
    const all = (activeConversation.messages ?? []) as any[];
    const cutCount = Math.max(0, Math.min(action.turn, all.length));
    const keptMsgs = all.slice(0, cutCount);
    // Une partie alternative existe déjà depuis ce point : proposer de la reprendre
    // plutôt que d'en recréer une vierge (qui donnait l'impression d'avoir perdu l'ancienne).
    const existing = findExistingBranchForChoice(workspaces, activeConversation.id, keptMsgs as any, all);
    if (existing) {
      const n = existing.conversation.messages?.length ?? 0;
      showAlert(
        'Une partie alternative existe déjà',
        `« ${existing.conversation.title} » (${n} message${n !== 1 ? 's' : ''}) est toujours conservée. Tu peux la reprendre, ou créer une nouvelle branche (l’existante reste accessible en haut de la partie terminée).`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Reprendre la partie alternative',
            onPress: () => {
              if (existing.workspaceId !== activeWorkspace.id) setActiveWorkspace(existing.workspaceId);
              setActiveConversation(existing.workspaceId, existing.conversation.id);
            },
          },
          { text: 'Créer une nouvelle branche', onPress: () => createBranchDilemma(action, keptMsgs) },
        ],
      );
      return;
    }
    createBranchDilemma(action, keptMsgs);
  };

  const createBranchDilemma = (action: Extract<AlternativeEndingAction, { type: 'branch-dilemma' }>, keptMsgs: any[]) => {
    if (!activeConversation || !simData) return;
    const all = (activeConversation.messages ?? []) as any[];
    const cutCount = keptMsgs.length;
    const save = cutCount > 0 ? nearestSaveAtOrBefore(simData.saves ?? [], all, cutCount - 1) : null;
    const baseSnapshot = save ? save.snapshot : undefined;
    const nextSim = buildBranchSimulation(simData, {
      baseSnapshot,
      origin: {
        conversationId: activeConversation.id,
        title: activeConversation.title,
        endingResult: simData.ending?.result,
      },
    });
    const baseTitle = simData.world?.title?.trim() || activeConversation.title;
    forkSimulationConversation(activeWorkspace.id, {
      title: `${baseTitle} — autre choix : ${action.suggestedOption.replace(/\s+/g, ' ').trim().slice(0, 40)}`,
      messages: keptMsgs as any,
      simulation: nextSim,
    });
    showToast(`Branche créée avant le dilemme (« ${action.suggestedOption} »)`, { tone: 'success' });
  };

  const handleAlternativeEndingAction = (action: AlternativeEndingAction) => {
    if (action.type === 'branch-dilemma') {
      handleBranchDilemma(action);
      return;
    }
    if (action.type === 'open-saves') {
      setShowSimSaves(true);
      return;
    }
    if (action.type === 'rewind-before-ending') {
      handleRewindBeforeEnding();
      return;
    }
    if (action.type === 'replay-new-game') {
      handleReplayInNewConversation();
    }
  };

  const promptRewindFromEnding = () => {
    if (!activeConversation || !simData?.ending) return;
    const canRewind = computeRewindBeforeEnding((activeConversation.messages ?? []) as any[]).keepMessageId !== null;
    if (!canRewind) {
      handleUnlockEnding();
      return;
    }
    showAlert(
      'Revenir en arrière ?',
      'Tu peux annuler le dernier tour de fin pour réessayer, ou simplement déverrouiller la conversation sans rien effacer.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Déverrouiller sans effacer', onPress: handleUnlockEnding },
        { text: 'Annuler le dernier tour', style: 'destructive', onPress: handleRewindBeforeEnding },
      ],
    );
  };

  const promptRestartFromEnding = () => {
    if (!activeConversation || !simData) return;
    showAlert(
      'Recommencer ce roleplay ?',
      '« Nouvelle partie » crée une partie vierge tout en gardant cette conversation terminée accessible. « Réinitialiser ici » efface cette conversation.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Nouvelle partie (garder celle-ci)', onPress: handleReplayInNewConversation },
        { text: 'Réinitialiser ici', style: 'destructive', onPress: resetCurrentSimulationNow },
      ],
    );
  };

  const runMemoryGenerationRef = useRef<(mode: 'initial' | 'refresh', opts?: { silentToast?: boolean; fromWikilink?: boolean }) => Promise<void>>(async () => {});
  const runMemoryGeneration = async (
    mode: 'initial' | 'refresh',
    opts?: { silentToast?: boolean; fromWikilink?: boolean },
  ) => {
    if (!activeConversation || !simData || memoryGenRef.current) return;
    memoryGenRef.current = true;
    setMemoryGenerating(true);
    setMemoryRefreshError(null);
    const passStartedAt = new Date().toISOString();
    const resetEpochAtStart = memoryResetEpochRef.current;
    try {
      const history = (activeConversation.messages ?? []).filter((m: any) => !isSystemIndicator(m.content)).map((m: any) => ({
        role: m.role as 'user' | 'assistant' | 'system',
        content: String(m.content ?? ''),
      }));
      const feats = simData.features ?? emptySimulationFeatures();
      // Locuteurs sans fiche (« Assaillant principal: “…” ») : candidats explicites pour la mémoire
      const speakerPersonaNames = (simData.personas ?? []).map((p: any) => String(p?.name ?? '')).filter(Boolean);
      const speakerNpcNames = [
        ...(simData.characters ?? []).map((c: any) => String(c?.name ?? '')),
        ...namesWithAliases((simData.memory?.characters ?? []).filter((c: any) => !c.isPlayerPersona)),
      ].filter(Boolean);
      const speakerCandidates = collectSpeakerCandidates(
        [String(simData.world?.introduction ?? ''), String(simData.world?.welcomeMessage ?? ''), ...history.map((m) => m.content)],
        { npcNames: speakerNpcNames, personaNames: speakerPersonaNames },
      );
      const result = await generateOrRefreshMemory({
        sim: simData,
        messages: history,
        speakerCandidates,
        bot,
        mode,
        features: { inventory: !!feats.inventory, messages: !!feats.messages, skills: !!feats.skills, needs: !!feats.needs },
        featureContent: simData.featureContent ?? emptyFeatureContent(),
        rules: createRuleRenderer(getRoleplaySettings(profile).ruleOverrides),
      });
      // RP réinitialisé pendant la passe : résultat obsolète, on le jette
      if (memoryResetEpochRef.current !== resetEpochAtStart) return;
      const fc = emptyFeatureContent(simData.featureContent);
      const nextFc = emptyFeatureContent({
        ...fc,
        inventory: result.inventoryNext ?? fc.inventory,
        messages: result.messagesNext ?? fc.messages,
        knownNumbers: result.knownNumbersNext ?? fc.knownNumbers,
        skills: result.skillsNext ?? fc.skills,
        lifeStages: result.lifeStagesNext ?? fc.lifeStages,
        pendingNumberGivenTo: result.pendingNext ?? fc.pendingNumberGivenTo,
        needs: result.needsNext ?? fc.needs,
      });
      const latestSim = simDataRef.current ?? simData;
      // Changements appliqués (ou annulés) par l'application PENDANT la passe :
      // la passe est partie d'un état plus ancien, on les ré-applique par-dessus.
      updateSimulation(activeWorkspace.id, activeConversation.id, reconcileChanges({
        ...latestSim,
        world: { ...latestSim.world, clock: clockOverrideRef.current ?? latestSim.world.clock },
        memory: keepMemoryAvatars(result.memory, latestSim.memory),
        featureContent: { ...nextFc, needs: result.needsNext ?? latestSim.featureContent?.needs ?? nextFc.needs },
      }, latestSim.sceneLog, passStartedAt));
      if (!opts?.silentToast) {
        if (mode === 'refresh') {
          showToast('Mémoire mise à jour', { tone: 'success' });
        }
      } else if (opts?.fromWikilink) {
        showToast('Mémoire mise à jour', { tone: 'success' });
      }
      {
        const prevRel = new Map(
          (simData.memory?.links ?? [])
            .filter((l: any) => l.linkSubsection === 'rapports')
            .map((l: any) => [l.key, parseAttachmentLevel(l.attachmentLevel)]),
        );
        for (const l of (result.memory?.links ?? []) as any[]) {
          if (l.linkSubsection !== 'rapports' || !prevRel.has(l.key)) continue;
          const a = prevRel.get(l.key);
          const b = parseAttachmentLevel(l.attachmentLevel);
          if (a === null || a === undefined || b === null || a === b) continue;
          const d = b - a;
          showToast(`Relation avec ${l.interlocutors || l.name} : ${d > 0 ? '+' : ''}${d}`, { tone: d > 0 ? 'success' : 'info' });
        }
      }
      if (result.needsNext) {
        for (const k of newlyCriticalNeeds(emptyNeeds(fc.needs), result.needsNext)) {
          showToast(`Besoin critique : ${NEED_META[k].label} (${result.needsNext[k]}/100)`, { tone: 'warning' });
        }
      }
      if (result.inventoryAdded.length > 0) {
        showToast('Nouvel objet dans l\'inventaire', { tone: 'success' });
      }
      for (const s of result.skillsCreated) {
        showToast(`Nouvelle compétence : ${s.name}`, { tone: 'success' });
      }
      for (const u of result.levelUps) {
        showToast(`A acquis le niveau ${u.level} de la compétence ${u.name}`, { tone: 'success' });
      }
      if (result.lifeStagesAdded.length > 0) {
        showToast('Nouvelle étape de vie', { tone: 'success' });
      }
      if (result.inventoryRemoved.length > 0) {
        showToast('Objet retiré de l\'inventaire', { tone: 'info' });
      }
      if (result.messagesAdded.length > 0) {
        showToast('Vous avez reçu un nouveau message', { tone: 'info' });
      }
      if (isSimulation) {
        pushSystemIndicator(memoryPassIndicatorLines({
          mode,
          newSpeakerCharacters: result.newSpeakerCharacters,
          inventoryAdded: result.inventoryAdded,
          inventoryRemoved: result.inventoryRemoved,
          skillsCreated: result.skillsCreated,
          levelUps: result.levelUps,
          lifeStagesAdded: result.lifeStagesAdded,
          messagesAdded: result.messagesAdded,
          needsCritical: result.needsNext ? newlyCriticalNeeds(emptyNeeds(fc.needs), result.needsNext).map((k) => NEED_META[k].label) : [],
        }).concat(statusChangeIndicatorLines(
          (simData.memory?.characters ?? []) as any,
          (result.memory?.characters ?? []) as any,
        )));
      }
    } catch (e: any) {
      if (e instanceof LocalQueueCancelled) {
        // Récit prioritaire : passe interrompue sans erreur (auto = silencieux, manuelle = info).
        if (!opts?.silentToast) {
          setMemoryRefreshError(e.message);
          showToast(e.message, { tone: 'info' });
        }
        return;
      }
      const msg = e?.message ? String(e.message).slice(0, 160) : 'Mémoire : génération impossible';
      setMemoryRefreshError(msg);
      showToast(msg, { tone: 'error' });
      if (mode === 'initial' && !simData.memory?.initialized && memoryResetEpochRef.current === resetEpochAtStart) {
        persistSimMemory(seedMemoryFromWorld(simData));
      }
    } finally {
      memoryGenRef.current = false;
      setMemoryGenerating(false);
    }
  };

  // Badge 🔴 retiré quand le module est ouvert (messages lus, nouveautés vues)
  useEffect(() => {
    if (!simFeatureScreen || !isSimulation || !simData) return;
    const next = markFeatureSeen(simData.featureContent, simFeatureScreen);
    if (!next) return;
    updateSimulation(activeWorkspace.id, activeConversation!.id, { ...simData, featureContent: next });
  }, [simFeatureScreen]);

  const openSimMemory = (focusId?: string | null) => {
    setMemoryFocusItemId(focusId ?? null);
    setShowSimMemory(true);
  };

  const handleSimWikilink = (target: string) => {
    if (!simData) {
      showToast('Mémoire bientôt', { tone: 'info' });
      return;
    }
    const hit = resolveMemoryWikilink(simData.memory, target);
    if (hit) {
      openSimMemory(hit.item.id);
      showToast(`${hit.item.name}`, { tone: 'info' });
    } else {
      const name = target.trim();
      const create = (
        section: 'characters' | 'places' | 'links',
        opts?: { linkSubsection?: 'objets' },
      ) => {
        if (!activeConversation) return;
        const base = simData.memory ?? emptySimulationMemory();
        const next = addManualMemoryItem(base, section, name, opts);
        persistSimMemory(next);
        const key = normalizeMemoryKey(name);
        const created = next[section].find((it) => it.key === key);
        openSimMemory(created?.id ?? null);
        showToast(`Fiche « ${name} » créée`, { tone: 'success' });
      };
      showAlert(
        `« ${name} » n’est pas encore en mémoire`,
        'Créer une fiche pour cet élément ?',
        [
          // Android : 3 boutons max (retour = annuler)
          ...(Platform.OS === 'android' ? [] : [{ text: 'Annuler', style: 'cancel' as const }]),
          { text: 'Personnage', onPress: () => create('characters') },
          { text: 'Lieu', onPress: () => create('places') },
          { text: 'Objet', onPress: () => create('links', { linkSubsection: 'objets' }) },
        ],
      );
    }
  };

  const maybeAutoUpdateMemory = (opts?: {
    lastUser?: string;
    lastAssistant?: string;
    messageCount?: number;
  }) => {
    if (!activeConversation || !simData || activeConversation.kind !== 'simulation') return;
    const mem = simData.memory ?? emptySimulationMemory();
    const count = typeof opts?.messageCount === 'number'
      ? opts.messageCount
      : (activeConversation.messages?.length ?? 0);
    const fc = simData.featureContent;
    const feats = simData.features ?? emptySimulationFeatures();
    // Messages du récit depuis la dernière passe : l'index de la passe compte la liste
    // sans indicateurs ; +1 pour la réponse qui vient d'arriver (pas encore dans cette vue).
    const storyList = (activeConversation.messages ?? []).filter((m: any) => !isSystemIndicator(m.content));
    const freshStory = countStoryMessages(storyList, Math.min(mem.messageCountAtLastUpdate ?? 0, storyList.length)) + (opts?.lastAssistant ? 1 : 0);
    // Évènement de scène du tour : mort, commande, ou locuteur sans fiche.
    let sceneEvent = pendingSceneEventRef.current;
    pendingSceneEventRef.current = null;
    if (!sceneEvent && opts?.lastAssistant && mem.initialized) {
      const npcNames = [
        ...(simData.characters ?? []).map((c: any) => String(c?.name ?? '')),
        ...namesWithAliases(mem.characters ?? []),
      ].filter(Boolean);
      const personaNames = (simData.personas ?? []).map((p: any) => String(p?.name ?? '')).filter(Boolean);
      // Une seule passe par nouveau nom (pas de relance à chaque tour si la passe échoue).
      const fresh = collectSpeakerCandidates([opts.lastAssistant], { npcNames, personaNames })
        .map((c) => activeConversation.id + '|' + c.name.toLowerCase())
        .filter((k) => !speakerTriggeredRef.current.has(k));
      if (fresh.length) {
        fresh.forEach((k) => speakerTriggeredRef.current.add(k));
        sceneEvent = 'newSpeaker';
      }
    }
    // 1re réponse de l'IA d'un RP neuf / réinitialisé (mémoire vide) : génération initiale auto,
    // une seule fois par conversation (pas de relance en boucle si la passe échoue).
    const firstKey = activeConversation.id + '|first-ai-reply';
    const firstAiReply = !mem.initialized && !!opts?.lastAssistant
      && !firstReplyTriggeredRef.current.has(firstKey)
      && isFirstAiReply(storyList, simData.world?.welcomeMessage);
    const decision = decideAutoMemoryPass({
      memory: mem,
      firstAiReply,
      messageCount: count,
      freshStory,
      sceneEvent,
      lastUser: opts?.lastUser,
      lastAssistant: opts?.lastAssistant,
      features: feats,
      pendingNumberCount: fc?.pendingNumberGivenTo?.length ?? 0,
    });
    if (!decision.run) return;
    if (decision.mode === 'initial') {
      firstReplyTriggeredRef.current.add(firstKey);
      // Différé au rendu suivant : la réponse qui vient d'arriver doit figurer dans l'historique lu par la passe.
      setTimeout(() => { void runMemoryGenerationRef.current('initial', { silentToast: true }); }, 0);
      return;
    }
    void runMemoryGeneration('refresh', { silentToast: true, fromWikilink: true });
  };
  maybeAutoUpdateMemoryRef.current = maybeAutoUpdateMemory;
  runMemoryGenerationRef.current = runMemoryGeneration;


  // Première ouverture de la page Mémoire → génération initiale
  useEffect(() => {
    if (!showSimMemory || !isSimulation || !simData) return;
    if (simData.memory?.initialized) return;
    if (memoryGenerating || memoryGenRef.current) return;
    void runMemoryGeneration('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSimMemory, isSimulation, simData?.memory?.initialized]);

  const handleSimSetupComplete = (data: import('@/types/simulation').SimulationData) => {
    if (!activeConversation) return;
    const prevWelcome = simData?.world?.welcomeMessage;
    updateSimulation(activeWorkspace.id, activeConversation.id, data);
    renameConversation(activeWorkspace.id, activeConversation.id, data.world.title || 'Nouvelle simulation');
    setSimEditMode(null);
    // Bienvenue recalé sur la dernière version sauvegardée, sur les messages les
    // plus récents : inséré si le récit est vide (après une réinitialisation,
    // même si un indicateur ⟦SYSTÈME⟧ est arrivé entre-temps), ou remplacé si
    // la partie n'a pas encore commencé (seul l'ancien bienvenue est présent).
    updateMessagesWith(activeWorkspace.id, activeConversation.id, (msgs) =>
      syncWelcomeMessage(msgs, prevWelcome, data.world.welcomeMessage));
  };

  const handleRestartFromHere = (msgId: string) => {
    if (!activeConversation || isLoading) return;
    showAlert(
      'Repartir d’ici ?',
      'Tous les messages suivants seront supprimés. Cette action est définitive.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Repartir',
          style: 'destructive',
          onPress: () => {
            if (activeConversation.kind === 'simulation') {
              const all = (activeConversation.messages ?? []) as any[];
              const idx = all.findIndex((m) => m.id === msgId);
              const removedIds = idx >= 0 ? all.slice(idx + 1).map((m) => m.id) : [];
              updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) =>
                clearSimulationEnding(undoChangesForMessages(sim, removedIds)),
              );
            }
            keepMessagesThrough(activeWorkspace.id, activeConversation.id, msgId);
            showToast('Suite de la conversation effacée — tu peux repartir d’ici', { tone: 'info' });
          },
        },
      ],
    );
  };

  const handleDeleteMessage = (msgId: string) => {
    if (!activeConversation || isLoading) return;
    showAlert('Supprimer ce message ?', 'Cette action est définitive.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => {
          if (activeConversation.kind === 'simulation') {
            const clearEnd = shouldClearEndingOnDelete((activeConversation.messages ?? []) as any[], msgId);
            updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) => {
              const next = undoChangesForMessages(sim, [msgId]);
              return clearEnd ? clearSimulationEnding(next) : next;
            });
          }
          deleteMessage(activeWorkspace.id, activeConversation.id, msgId);
        },
      },
    ]);
  };

  const handleEditAssistantMessage = (msgId: string, content: string) => {
    setEditingAssistant({ id: msgId, content });
  };

  const saveAssistantEdit = () => {
    if (!activeConversation || !editingAssistant) return;
    updateMessageContent(
      activeWorkspace.id,
      activeConversation.id,
      editingAssistant.id,
      editingAssistant.content,
    );
    setEditingAssistant(null);
  };

  if (needsSimSetup && activeConversation) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <SimulationSetupScreen
          initial={simData}
          workspaceName={activeWorkspace.name}
          knowledgeOptions={listKnowledgeFolderOptions((activeWorkspace.database?.folders ?? []) as any)}
          mode={simEditMode ?? 'full'}
          onCancel={
            simData?.setupComplete
              ? () => setSimEditMode(null)
              : () => {
                  // Marque comme terminé sans forcer les champs — évite de bloquer
                  const skipped = {
                    ...(simData as any),
                    setupComplete: true,
                    world: {
                      ...(simData?.world ?? {}),
                      title: simData?.world?.title?.trim() || 'Nouvelle simulation',
                    },
                  };
                  updateSimulation(activeWorkspace.id, activeConversation.id, skipped as any);
                  // « Passer » après une réinitialisation : afficher quand même le bienvenue à jour
                  updateMessagesWith(activeWorkspace.id, activeConversation.id, (msgs) =>
                    syncWelcomeMessage(msgs, undefined, simData?.world?.welcomeMessage));
                }
          }
          onComplete={handleSimSetupComplete}
        />
      </SafeAreaView>
    );
  }

  if (showSimSaves && isSimulation && simData && activeConversation) {
    const conv = activeConversation;
    const saves = simData.saves ?? [];
    const msgsUpTo = (s: SimulationSave) => {
      const all = conv.messages ?? [];
      if (!s.messageId) return [];
      const i = all.findIndex((m: any) => m.id === s.messageId);
      return i >= 0 ? all.slice(0, i + 1) : all.slice(0, s.messageCount);
    };
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SimulationSavesScreen
          saves={saves}
          onCreate={(label) => {
            const s = makeSave(simData, conv.messages ?? [], label);
            updateSimulation(activeWorkspace.id, conv.id, { ...simData, saves: [s, ...saves].slice(0, SIMULATION_SAVES_MAX) });
            showToast('Point de sauvegarde créé', { tone: 'success' });
          }}
          onRestore={(s) => {
            showAlert('Restaurer cette sauvegarde ?', 'Les messages postérieurs et l’état actuel (mémoire, inventaire, horloge…) seront remplacés. Astuce : « Brancher » garde l’original.', [
              { text: 'Annuler', style: 'cancel' },
              {
                text: 'Restaurer', style: 'destructive', onPress: () => {
                  replaceConversationMessages(activeWorkspace.id, conv.id, msgsUpTo(s) as any);
                  clockOverrideRef.current = s.snapshot?.world?.clock ?? null;
                  updateSimulation(activeWorkspace.id, conv.id, { ...s.snapshot, saves });
                  setShowSimSaves(false);
                  showToast(`Sauvegarde « ${s.label} » restaurée`, { tone: 'success' });
                },
              },
            ]);
          }}
          onBranch={(s) => {
            forkSimulationConversation(activeWorkspace.id, {
              title: `${conv.title} — branche`,
              messages: msgsUpTo(s) as any,
              simulation: buildBranchSimulation(simData, {
                baseSnapshot: s.snapshot,
                origin: {
                  conversationId: conv.id,
                  title: conv.title,
                  endingResult: simData.ending?.result,
                },
              }),
            });
            setShowSimSaves(false);
            showToast('Branche créée', { tone: 'success' });
          }}
          onDelete={(s) => updateSimulation(activeWorkspace.id, conv.id, { ...simData, saves: saves.filter((x) => x.id !== s.id) })}
          onClose={() => setShowSimSaves(false)}
        />
      </View>
    );
  }

  if (simFeatureScreen === 'needs' && isSimulation && simData) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SimulationNeedsScreen
          needs={emptyNeeds(simData.featureContent?.needs)}
          onChange={(needs) => {
            updateSimulation(activeWorkspace.id, activeConversation!.id, {
              ...simData,
              featureContent: { ...emptyFeatureContent(simData.featureContent), needs },
            });
          }}
          onClose={() => setSimFeatureScreen(null)}
        />
      </View>
    );
  }

  if (simFeatureScreen === 'messages' && phoneScreen !== 'lock' && isSimulation && simData) {
    const fcPhone = emptyFeatureContent(simData.featureContent);
    return (
      <PhoneFrame clock={simData.world?.clock} onClose={() => setSimFeatureScreen(null)}>
        {phoneScreen === 'home' ? (
          <PhoneHomeScreen
            content={fcPhone}
            albumEnabled={!!(simData.features as any)?.album}
            onOpenApp={(app) => {
              if (app === 'photos') { setSimFeatureScreen('album'); return; }
              setPhoneScreen(app === 'messages' ? 'apps' : app);
            }}
          />
        ) : phoneScreen === 'apps' ? (
          <PhoneMessagesApp
            content={fcPhone}
            onChange={(featureContent) => updateSimulation(activeWorkspace.id, activeConversation!.id, { ...simData, featureContent })}
            onBack={() => setPhoneScreen('home')}
          />
        ) : (
          <PhoneSimpleApp app={phoneScreen} clock={simData.world?.clock} content={fcPhone} onBack={() => setPhoneScreen('home')} />
        )}
      </PhoneFrame>
    );
  }

  if (simFeatureScreen === 'messages' && phoneScreen === 'lock' && isSimulation && simData) {
    return (
      <PhoneFrame clock={simData.world?.clock} onClose={() => setSimFeatureScreen(null)}>
        <PhoneLockScreen
          clock={simData.world?.clock}
          content={emptyFeatureContent(simData.featureContent)}
          onUnlock={() => setPhoneScreen('home')}
        />
      </PhoneFrame>
    );
  }

  if (simFeatureScreen && isSimulation && simData) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SimulationFeatureScreen
          featureId={simFeatureScreen}
          content={simData.featureContent ?? emptyFeatureContent()}
          onChange={(featureContent) => {
            updateSimulation(activeWorkspace.id, activeConversation!.id, {
              ...simData,
              featureContent,
            });
          }}
          onClose={() => setSimFeatureScreen(null)}
        />
      </View>
    );
  }

  if (showSimMemory && isSimulation && simData) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SimulationMemoryScreen
          memory={simData.memory ?? emptySimulationMemory()}
          generating={memoryGenerating}
          refreshError={memoryRefreshError}
          focusItemId={memoryFocusItemId}
          personaBaseHint={(simData.personas ?? [])
            .map((p) => {
              const bits = [
                p.name ? `« ${p.name} »` : '',
                p.identity, p.physique, p.personality, p.tastes, p.background,
              ].map((s) => String(s ?? '').trim()).filter(Boolean);
              return bits.join(' · ');
            })
            .filter(Boolean)
            .join('\n') || undefined}
          onClose={() => { setShowSimMemory(false); setMemoryFocusItemId(null); }}
          onRefresh={() => void runMemoryGeneration(simData.memory?.initialized ? 'refresh' : 'initial')}
          onAdd={(section, name, opts) => {
            updateSimMemory((m) => addManualMemoryItem(m, section, name, opts));
            if (isSimulation) pushSystemIndicator([manualEditIndicator(section, name, 'add')]);
          }}
          onRemove={(section, id) => {
            const nm = String(((simData.memory ?? emptySimulationMemory()) as any)[section]?.find((x: any) => x.id === id)?.name ?? '');
            updateSimMemory((m) => removeMemoryItem(m, section, id));
            if (isSimulation && nm) pushSystemIndicator([manualEditIndicator(section, nm, 'remove')]);
          }}
          onEditItem={(section, id, patch, opts) => {
            const curMem = (simDataRef.current ?? simData).memory ?? emptySimulationMemory();
            const prevItem = (curMem as any)[section]?.find((x: any) => x.id === id);
            // Édition sans effet (relecture, même valeur) : rien à enregistrer ni à notifier.
            if (applyManualMemoryEdit(curMem, section, id, patch) === curMem) return;
            const nm = String(prevItem?.name ?? '');
            updateSimMemory((m) => applyManualMemoryEdit(m, section, id, patch));
            // Optimisation technique silencieuse (réduction d'avatar) : pas de « par toi ».
            if (opts?.silent) return;
            const before = ((simData.memory ?? emptySimulationMemory()) as any)[section]?.find((x: any) => x.id === id);
            if (isSimulation && section === 'characters' && patch?.status !== undefined && before) {
              const statusLines = statusChangeIndicatorLines([before], [{ ...before, status: patch.status }], true);
              if (statusLines.length) pushSystemIndicator(statusLines);
            }
            if (isSimulation && nm) queueManualEditIndicator(`${section}:${id}`, manualEditIndicator(section, String(patch?.name ?? nm), 'edit'), section, id, prevItem);
          }}
          onMarkSeen={(section, id) => updateSimMemory((m) => markMemoryItemSeen(m, section, id))}
          onTogglePin={(section, id) => {
            const next = toggleMemoryPin((simDataRef.current ?? simData).memory ?? emptySimulationMemory(), section, id);
            if (!next) {
              showToast(`Maximum ${MEMORY_PIN_MAX} infos épinglées`, { tone: 'error' });
              return false;
            }
            persistSimMemory(next);
            return true;
          }}
        />
      </View>
    );
  }

  const themeBgUri = isSimulation ? simData?.themeBackgroundUri : undefined;
  const ChatRoot: any = themeBgUri ? ImageBackground : View;
  const chatRootProps = themeBgUri
    ? { source: { uri: themeBgUri }, style: { flex: 1 }, imageStyle: { opacity: 0.35 }, resizeMode: 'cover' as const }
    : { style: { flex: 1, backgroundColor: chatBg } };

  return (
    <ChatRoot {...chatRootProps}>
      {!themeBgUri ? null : <View style={{ ...({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: chatBg, opacity: 0.72 } as any) }} pointerEvents="none" />}
      <SafeAreaView style={{ flex: 1, backgroundColor: themeBgUri ? 'transparent' : undefined }} edges={['top']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>

          {/* Header — compact, sans sous-titre bot/OnSpace AI */}
          <View style={{
            flexDirection: 'row', alignItems: 'center', gap: 6,
            paddingHorizontal: Spacing.sm,
            paddingTop: 2,
            paddingBottom: 4,
            backgroundColor: isSimulation ? 'transparent' : chatBg,
            borderBottomWidth: isSimulation ? 0 : 1,
            borderBottomColor: C.border,
          }}>
            {/* Drawer toggle */}
            <View style={{ position: 'relative' }}>
              <IconButton icon="menu" label="Historique des conversations" onPress={() => setDrawerOpen(true)} backgroundColor={isSimulation ? 'rgba(0,0,0,0.25)' : C.bgCardAlt} boxSize={32} />
              <View style={{ position: 'absolute', top: -3, right: -3, backgroundColor: C.primary, borderRadius: 7, minWidth: 14, height: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }} pointerEvents="none">
                <Text style={{ fontSize: 8, color: '#fff', fontWeight: '700' }}>{activeWorkspace.conversations.length}</Text>
              </View>
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'nowrap' }}>
                <Text style={{ flexShrink: 1, fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '700' }} numberOfLines={1}>{activeConversation?.title || t('newConversation')}</Text>
                {activeConversation?.kind === 'simulation' ? (
                  <Text style={{ fontSize: 9, color: '#9B59B6', fontWeight: '800', letterSpacing: 0.3 }}>SIMU</Text>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5, paddingVertical: 1, borderRadius: Radius.pill, backgroundColor: activeWorkspace.color + '22' }}>
                  <MaterialIcons name={activeWorkspace.icon as any} size={10} color={activeWorkspace.color} />
                  <Text style={{ fontSize: 9, fontWeight: '600', color: activeWorkspace.color }} numberOfLines={1}>{activeWorkspace.name}</Text>
                </View>
              </View>
            </View>

            {isSimulation && simData ? (Object.keys(SIMULATION_FEATURE_META) as SimulationFeatureId[])
              .filter((id) => !!(simData.features as any)?.[id])
              .map((id) => {
                const newCount = countNewFeatureItems(simData.featureContent, id);
                return (
                <View key={id} style={{ position: 'relative' }}>
                  <IconButton
                    icon={(id === 'messages' ? 'smartphone' : SIMULATION_FEATURE_META[id].icon) as any}
                    label={id === 'messages' ? 'Téléphone' : SIMULATION_FEATURE_META[id].label}
                    onPress={() => { setPhoneScreen('lock'); setSimFeatureScreen(id); }}
                    boxSize={32}
                    backgroundColor="rgba(0,0,0,0.25)"
                    borderColor={C.border}
                    color="#9B59B6"
                  />
                  {newCount > 0 ? (
                    <Text
                      pointerEvents="none"
                      accessibilityLabel={`Nouveautés ${SIMULATION_FEATURE_META[id].label}`}
                      style={{ position: 'absolute', top: -2, right: -2, fontSize: 10, lineHeight: 12 }}
                    >
                      🔴
                    </Text>
                  ) : null}
                </View>
                );
              }) : null}

            {isSimulation ? (
              <View style={{ position: 'relative' }}>
                <IconButton
                  icon="psychology"
                  label="Mémoire du roleplay"
                  onPress={() => openSimMemory(null)}
                  boxSize={32}
                  backgroundColor={showSimMemory ? '#9B59B633' : (isSimulation ? 'rgba(0,0,0,0.25)' : C.bgCardAlt)}
                  borderColor={showSimMemory ? '#9B59B688' : C.border}
                  color="#9B59B6"
                />
                {memoryHasUnseen(simData?.memory) ? (
                  <Text
                    pointerEvents="none"
                    accessibilityLabel="Nouveautés mémoire"
                    style={{ position: 'absolute', top: -2, right: -2, fontSize: 10, lineHeight: 12 }}
                  >
                    🔴
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Classique uniquement — Simulation : Mémoire seulement (t208u) */}
            {!isSimulation ? (
              <>
                <SyncIndicator compact />
                <IconButton
                  icon="search"
                  label="Recherche globale (Ctrl+K)"
                  onPress={openPalette}
                  boxSize={32}
                  backgroundColor={C.bgCardAlt}
                  color={C.textMuted}
                />

                <IconButton
                  icon="download"
                  label="Exporter la conversation (.md)"
                  onPress={() => void handleExportConversation()}
                  boxSize={32}
                  backgroundColor={C.bgCardAlt}
                  color={C.textMuted}
                />

                <IconButton
                  icon="space-dashboard"
                  label="Panneau workspace (fichiers, instructions, sites)"
                  onPress={() => setShowSidePanel(v => !v)}
                  boxSize={32}
                  backgroundColor={showSidePanel ? C.accentGlow : C.bgCardAlt}
                  borderColor={showSidePanel ? C.accent + '55' : C.border}
                  color={showSidePanel ? C.accent : C.textMuted}
                />

                <IconButton
                  icon="delete-outline"
                  label="Effacer la conversation"
                  bare
                  size={22}
                  color={C.textMuted}
                  onPress={() => {
                    if (!activeConversation) return;
                    showAlert(t('clearConversation'), t('clearConversationMsg'), [
                      { text: t('cancel'), style: 'cancel' },
                      { text: t('delete'), style: 'destructive', onPress: () => clearConversation(activeWorkspace.id, activeConversation.id) },
                    ]);
                  }}
                />
              </>
            ) : null}
          </View>

          <AIProviderSwitch compact disabled={isLoading} />
          {/* Lien rapide vers la conversation d'origine (ex. partie terminée par une fin) */}
          {(() => {
            if (!isSimulation || !simData?.originConversation) return null;
            const loc = findConversationLocation(workspaces, simData.originConversation.conversationId);
            if (!loc || loc.conversation.id === activeConversation?.id) return null;
            const ended = loc.conversation.simulation?.ending?.result ?? simData.originConversation.endingResult;
            const accent = ended === 'won' ? '#43A047' : ended === 'lost' ? '#E53935' : '#9B59B6';
            const prefix = ended ? 'Revenir à la partie terminée' : 'Revenir à la conversation d’origine';
            return (
              <Pressable
                onPress={() => {
                  if (loc.workspaceId !== activeWorkspace.id) setActiveWorkspace(loc.workspaceId);
                  setActiveConversation(loc.workspaceId, loc.conversation.id);
                }}
                style={({ pressed }) => [{
                  flexDirection: 'row', alignItems: 'center', gap: 6,
                  paddingHorizontal: Spacing.md, paddingVertical: 6,
                  backgroundColor: accent + '16',
                  borderBottomWidth: 1, borderBottomColor: accent + '33',
                }, pressed && { opacity: 0.75 }]}
                accessibilityRole="button"
                accessibilityLabel={`${prefix} : ${loc.conversation.title}`}
              >
                <MaterialIcons name="arrow-back" size={14} color={accent} />
                <MaterialIcons name={ended === 'won' ? 'emoji-events' : 'history'} size={14} color={accent} />
                <Text style={{ flex: 1, fontSize: FontSize.xs, fontWeight: '700', color: accent }} numberOfLines={1}>
                  {prefix} : {loc.conversation.title}
                </Text>
              </Pressable>
            );
          })()}

          {/* Parties alternatives / suites issues de cette conversation : toujours accessibles,
              même après être revenu à la partie terminée (la branche n'est jamais supprimée). */}
          {(() => {
            if (!isSimulation || !activeConversation) return null;
            const derived = listDerivedConversations(workspaces, activeConversation.id);
            if (derived.length === 0) return null;
            const labelFor = (kind: string) =>
              kind === 'branch' ? 'Partie alternative' : kind === 'continuation' ? 'Suite' : 'Nouvelle partie';
            return (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ backgroundColor: '#9B59B60E', borderBottomWidth: 1, borderBottomColor: '#9B59B633', flexGrow: 0 }}
                contentContainerStyle={{ alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: 5 }}
              >
                <MaterialIcons name="call-split" size={14} color="#9B59B6" />
                {derived.map((d) => {
                  const n = d.conversation.messages?.length ?? 0;
                  const label = `${labelFor(d.kind)} : ${d.conversation.title} (${n} msg${n !== 1 ? 's' : ''})`;
                  return (
                    <Pressable
                      key={d.conversation.id}
                      onPress={() => {
                        if (d.workspaceId !== activeWorkspace.id) setActiveWorkspace(d.workspaceId);
                        setActiveConversation(d.workspaceId, d.conversation.id);
                      }}
                      style={({ pressed }) => [{
                        flexDirection: 'row', alignItems: 'center', gap: 4,
                        paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill,
                        borderWidth: 1, borderColor: '#9B59B666', backgroundColor: '#9B59B61A',
                      }, pressed && { opacity: 0.75 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Ouvrir — ${label}`}
                    >
                      <Text style={{ fontSize: FontSize.xs, fontWeight: '700', color: '#9B59B6' }} numberOfLines={1}>
                        {label}
                      </Text>
                      <MaterialIcons name="arrow-forward" size={13} color="#9B59B6" />
                    </Pressable>
                  );
                })}
              </ScrollView>
            );
          })()}

          {/* Active modes bar */}
          {activeModes.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ backgroundColor: chatBg, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <View style={{ flexDirection: 'row', gap: Spacing.xs, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs }}>
                {activeModes.map((mode: any) => (
                  <Pressable key={mode.id} onPress={() => toggleMode(activeWorkspace.id, mode.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, borderWidth: 1, backgroundColor: mode.color + '20', borderColor: mode.color + '55' }}>
                    <MaterialIcons name={mode.icon as any} size={12} color={mode.color} />
                    <Text style={{ fontSize: FontSize.xs, fontWeight: '600', color: mode.color }}>{mode.label}</Text>
                    <MaterialIcons name="close" size={11} color={mode.color} />
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : null}

          {/* Messages */}
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: Spacing.md, gap: 0, paddingBottom: insets.bottom + 80 }}
            showsVerticalScrollIndicator={false}
            onScroll={handleChatScroll}
            onContentSizeChange={handleChatContentSize}
            onLayout={(e) => { scrollMetricsRef.current = { ...scrollMetricsRef.current, viewportH: e.nativeEvent.layout.height }; }}
            scrollEventThrottle={120}
          >
            {chatMessages.length === 0 ? (
              activeConversation?.kind === 'simulation' && activeConversation.simulation?.setupComplete ? (
                <View style={{ alignItems: 'center', paddingVertical: Spacing.xl, gap: Spacing.md }}>
                  {activeConversation.simulation.world.iconUri ? (
                    <Image source={{ uri: activeConversation.simulation.world.iconUri }} style={{ width: 72, height: 72, borderRadius: 36, marginBottom: Spacing.sm }} />
                  ) : (
                    <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#9B59B6', alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm }}>
                      <MaterialIcons name="theater-comedy" size={32} color="#fff" />
                    </View>
                  )}
                  <Text style={{ fontSize: FontSize.lg, color: C.textPrimary, fontWeight: '700' }}>
                    {activeConversation.simulation.world.title?.trim() || 'Simulation'}
                  </Text>
                  {activeConversation.simulation.world.introduction?.trim() ? (
                    <View style={{ alignSelf: 'stretch', paddingHorizontal: Spacing.md }}>
                      <ChatBubble
                        message={{ id: 'sim-introduction', role: 'assistant', content: activeConversation.simulation.world.introduction.trim() } as any}
                        botName={bot.name}
                        botColor={bot.avatarColor}
                        roleplayMode
                        showActions={false}
                        simThemeColors={simThemeColors}
                        personaNames={(activeConversation.simulation.personas ?? []).map((p: any) => String(p?.name ?? '')).filter(Boolean)}
                        simCharacters={[
                          ...(activeConversation.simulation.characters ?? []).map((c: any) => ({ name: c.name, avatarUri: c.avatarUri, avatarColor: c.avatarColor })),
                          ...(activeConversation.simulation.memory?.characters ?? []).filter((c: any) => !c.isPlayerPersona).flatMap((c: any) => [c.name, ...aliasList(c)].map((name: string) => ({ name, avatarUri: c.avatarUri, avatarColor: c.avatarColor }))),
                        ]}
                      />
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => setSimEditMode('personas')}
                    style={({ pressed }) => [{
                      flexDirection: 'row', alignItems: 'center', gap: 6,
                      paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill,
                      borderWidth: 1, borderColor: '#9B59B655', backgroundColor: '#9B59B618',
                    }, pressed && { opacity: 0.8 }]}
                  >
                    <MaterialIcons name="tune" size={14} color="#9B59B6" />
                    <Text style={{ fontSize: FontSize.xs, fontWeight: '700', color: '#9B59B6' }}>Modifier le monde / persona</Text>
                  </Pressable>
                </View>
              ) : activeConversation?.kind === 'simulation' ? (
                <View style={{ height: 1 }} />
              ) : (
              <View style={{ alignItems: 'center', paddingVertical: Spacing.xl, gap: Spacing.md }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: bot.avatarColor, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm }}>
                  <MaterialIcons name="smart-toy" size={32} color="#fff" />
                </View>
                <Text style={{ fontSize: FontSize.lg, color: C.textPrimary, fontWeight: '700' }}>{t('newConversation')}</Text>
                <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, textAlign: 'center', lineHeight: 20, maxWidth: 280 }}>
                  {t('workspace')} <Text style={{ color: activeWorkspace.color, fontWeight: '600' }}>{activeWorkspace.name}</Text> · {bot.name}
                </Text>
                {activeWorkspace.modes.filter((m: any) => m.shortcut).length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, justifyContent: 'center' }}>
                    {activeWorkspace.modes.filter((m: any) => m.shortcut).map((m: any) => (
                      <Pressable key={m.id} onPress={() => setInput(m.shortcut || '')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.bgCardAlt, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, borderWidth: 1, borderColor: m.color + '55' }}>
                        <MaterialIcons name={m.icon as any} size={12} color={m.color} />
                        <Text style={{ fontSize: FontSize.xs, fontWeight: '600', fontFamily: 'monospace', color: m.color }}>{m.shortcut}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {/* Les outils disponibles sont consultables via le bouton « + » (mini-panneau) */}
                <View style={{ gap: Spacing.sm, width: '100%', paddingHorizontal: Spacing.sm }}>
                  {['Que peux-tu faire pour moi ?', 'Résume ta base de connaissances', 'Comment tu fonctionnes ?'].map(s => (
                    <Pressable key={s} onPress={() => setInput(s)} style={({ pressed }) => [{ backgroundColor: C.bgCard, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: C.border }, pressed && { opacity: 0.7 }]}>
                      <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, textAlign: 'center' }}>{s}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              )
            ) : null}


            {isSimulation && simData?.memory ? (() => {
              const pinnedChars = listPinnedMemoryItems(simData.memory)
                .filter((p) => p.section === 'characters' && p.item.avatarUri);
              const persona = activeSimPersona;
              if (!persona?.avatarUri && pinnedChars.length === 0) return null;
              return (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0, marginBottom: Spacing.sm }}
                  contentContainerStyle={{ gap: 10, paddingHorizontal: Spacing.xs, alignItems: 'center' }}
                >
                  {persona?.avatarUri ? (
                    <View style={{ alignItems: 'center', gap: 2 }}>
                      <Image source={{ uri: persona.avatarUri }} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#9B59B6' }} />
                      <Text style={{ fontSize: 9, color: C.textMuted, fontWeight: '700', maxWidth: 56 }} numberOfLines={1}>{persona.name || 'Moi'}</Text>
                    </View>
                  ) : null}
                  {pinnedChars.map(({ item }) => (
                    <View key={item.id} style={{ alignItems: 'center', gap: 2 }}>
                      <Image source={{ uri: item.avatarUri! }} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: C.border }} />
                      <Text style={{ fontSize: 9, color: C.textMuted, fontWeight: '700', maxWidth: 56 }} numberOfLines={1}>{item.name}</Text>
                    </View>
                  ))}
                </ScrollView>
              );
            })() : null}

            {chatMessages.map((msg: any, mi: number) => {
              // Indicateurs système consécutifs : un seul bloc (les suivants sont fusionnés dans le premier).
              const merged = isSystemIndicator(msg.content) ? mergedIndicatorContentAt(chatMessages, mi) : msg.content;
              if (merged === null) return null;
              return (
              <ChatBubble
                key={msg.id}
                message={merged === msg.content ? msg : { ...msg, content: merged }}
                botName={bot.name}
                botColor={bot.avatarColor}
                emphasizeRegenerate={!!isSimulation}
                roleplayMode={!!isSimulation}
                simThemeColors={simThemeColors}
                presentNpcNames={
                  isSimulation
                    ? selectPresentCharacters(
                        (simData?.memory?.characters ?? []).filter((c: any) => !c.isPlayerPersona),
                        [...chatMessages.slice(Math.max(0, mi - 6), mi + 1).map((m: any) => String(m.content ?? '')), String(msg.content ?? '')],
                        8,
                      ).map((c: any) => String(c.name ?? '')).filter(Boolean)
                    : undefined
                }
                personaNames={isSimulation ? (simData?.personas ?? []).map((p: any) => String(p?.name ?? '')).filter(Boolean) : undefined}
                personaLook={
                  isSimulation && activeSimPersona
                    ? {
                        name: activeSimPersona.name || 'Persona',
                        avatarUri: activeSimPersona.avatarUri,
                        avatarColor: '#9B59B6',
                      }
                    : null
                }
                simCharacters={
                  isSimulation
                    ? [
                        ...(simData?.characters ?? []).map((c: any) => ({
                          name: c.name,
                          avatarUri: c.avatarUri,
                          avatarColor: c.avatarColor,
                        })),
                        ...(simData?.memory?.characters ?? [])
                          .filter((c: any) => !c.isPlayerPersona)
                          .flatMap((c: any) => [c.name, ...aliasList(c)].map((name: string) => ({
                            name,
                            avatarUri: c.avatarUri,
                            avatarColor: c.avatarColor,
                          }))),
                      ]
                    : undefined
                }
                onWikilinkPress={isSimulation ? handleSimWikilink : undefined}
                indicatorChangeState={isSimulation ? (id: string) => stateOfChange(simData?.sceneLog, id) : undefined}
                onIndicatorChangeAction={isSimulation ? handleIndicatorChangeAction : undefined}
                indicatorRegenFor={isSimulation && !isLoading ? lastReplyId : undefined}
                onIndicatorRegenerate={isSimulation ? (id: string) => void handleRegenerate(id) : undefined}
                onCopy={() => handleCopyMessage(stripHistoryMarkers(msg.content))}
                onEdit={
                  !isLoading
                    ? (msg.role === 'user'
                        ? () => handleEditUserMessage(msg.id, msg.content)
                        : () => handleEditAssistantMessage(msg.id, msg.content))
                    : undefined
                }
                onRestartFromHere={
                  !isLoading ? () => handleRestartFromHere(msg.id) : undefined
                }
                onBranchFromHere={
                  isSimulation && simData && !isLoading ? () => {
                    const all = activeConversation?.messages ?? [];
                    const idx = all.findIndex((m: any) => m.id === msg.id);
                    if (idx < 0 || !activeConversation) return;
                    const save = nearestSaveAtOrBefore(simData.saves ?? [], all, idx);
                    const base = save && save.messageId === msg.id ? save.snapshot : undefined;
                    forkSimulationConversation(activeWorkspace.id, {
                      title: `${activeConversation.title} — branche`,
                      messages: all.slice(0, idx + 1) as any,
                      simulation: buildBranchSimulation(simData, {
                        baseSnapshot: base,
                        origin: {
                          conversationId: activeConversation.id,
                          title: activeConversation.title,
                          endingResult: simData.ending?.result,
                        },
                      }),
                    });
                    showToast('Branche créée à partir de ce message', { tone: 'success' });
                  } : undefined
                }
                onDelete={
                  !isLoading ? () => handleDeleteMessage(msg.id) : undefined
                }
                onRegenerate={
                  msg.role === 'assistant' && !isLoading
                    ? () => handleRegenerate(msg.id)
                    : undefined
                }
                onReport={
                  isSimulation && msg.role === 'assistant' && String(msg.id) === lastReplyId && !isLoading && !reportBusy
                    ? () => setReportTargetId(String(msg.id))
                    : undefined
                }
                dilemmaAnswered={
                  msg.dilemma ? chatMessages.slice(mi + 1).some((m: any) => m.role === 'user') : undefined
                }
                onDilemmaChoice={
                  msg.dilemma && !isLoading ? (opt: string) => {
                    // Dilemme durable : le choix est enregistré dans l'état de la
                    // simulation (donc dans les sauvegardes) avant l'envoi.
                    const latest = simDataRef.current;
                    if (latest && activeConversation) {
                      updateSimulation(activeWorkspace.id, activeConversation.id, {
                        ...latest,
                        dilemmaChoices: recordDilemmaChoice(latest.dilemmaChoices, {
                          question: msg.dilemma.question, choice: opt, options: msg.dilemma.options, turn: chatMessages.length,
                        }),
                      });
                    }
                    void handleSend(`${DILEMMA_PREFIX}${opt}`);
                  } : undefined
                }
                questionnaireAnswered={
                  msg.questionnaire
                    ? chatMessages.slice(mi + 1).some((m: any) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('[RÉPONSES AU QUESTIONNAIRE]'))
                    : undefined
                }
                onAnswerQuestionnaire={
                  msg.questionnaire && !isLoading
                    ? (answers) => handleQuestionnaireSubmit(answers)
                    : undefined
                }
              />
            );
            })}

            {streamingText ? (
              isSimulation ? (
                <View style={{ marginBottom: Spacing.md, paddingHorizontal: Spacing.xs, gap: Spacing.xs }}>
                  {thinkingText ? <ThinkingCard text={thinkingText} live={isLoading} /> : null}
                  <View style={{ flexDirection: 'row' }}>
                    <View style={{ flex: 1 }}>
                      <MarkdownView content={stripCommandTagsForDisplay(stripTimeMarker(throttledStream))} variant="narration" />
                    </View>
                    <View style={{ width: 2, height: 18, backgroundColor: '#9B59B6', marginLeft: 4, alignSelf: 'center' }} />
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-end', marginBottom: Spacing.md }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bot.avatarColor, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialIcons name="smart-toy" size={14} color="#fff" />
                  </View>
                  <View style={{ flex: 1, gap: Spacing.xs }}>
                    <ActivityFeed activities={activities} />
                    {thinkingText ? <ThinkingCard text={thinkingText} live={isLoading} /> : null}
                    <View style={{ paddingHorizontal: Spacing.xs, flexDirection: 'row' }}>
                      <View style={{ flex: 1 }}>
                        <MarkdownView content={throttledStream} />
                      </View>
                      <View style={{ width: 2, height: 18, backgroundColor: C.accent, marginLeft: 4, alignSelf: 'center' }} />
                    </View>
                  </View>
                </View>
              )
            ) : null}

            {isLoading && !streamingText ? (
              isSimulation ? (
                <View style={{ marginBottom: Spacing.md, paddingHorizontal: Spacing.xs, paddingTop: 4, gap: Spacing.xs }}>
                  {/* RP : le brouillon n'est pas affiché ; seul l'indicateur d'activité l'est (Rédaction… puis Relecture…) */}
                  {activities.length > 0 ? <ActivityFeed activities={activities} /> : null}
                  {thinkingText ? <ThinkingCard text={thinkingText} live /> : activities.length === 0 ? <ActivityIndicator size="small" color="#9B59B6" /> : null}
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, marginBottom: Spacing.md }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bot.avatarColor, alignItems: 'center', justifyContent: 'center' }}>
                    <ActivityIndicator size="small" color="#fff" />
                  </View>
                  <View style={{ flex: 1, paddingTop: 8 }}>
                    <ActivityFeed activities={activities} />
                    {thinkingText ? <ThinkingCard text={thinkingText} live /> : null}
                  </View>
                </View>
              )
            ) : null}

            {/* Suggestions de relance — Classique uniquement (Simulation : bouton » au-dessus d’Envoyer) */}
            {!isSimulation && !isLoading && !streamingText && chatMessages.length > 0 && chatMessages[chatMessages.length - 1].role === 'assistant' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.md, paddingLeft: 40 }}>
                {['Continue', 'Peux-tu détailler ?', 'Concrètement, je fais quoi ?'].map(s => (
                  <Pressable
                    key={s}
                    onPress={() => handleSend(s)}
                    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCard }, pressed && { opacity: 0.7 }]}
                  >
                    <MaterialIcons name="arrow-upward" size={11} color={C.accent} />
                    <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '600' }}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>

          {/* Défilement automatique désactivé : du nouveau texte est arrivé plus bas */}
          {hasNewBelow ? (
            <Pressable
              onPress={scrollChatToEnd}
              style={({ pressed }) => [{
                position: 'absolute', alignSelf: 'center', bottom: 96,
                flexDirection: 'row', alignItems: 'center', gap: 4,
                paddingHorizontal: Spacing.md, paddingVertical: 8, borderRadius: Radius.pill,
                backgroundColor: C.primary,
                shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, elevation: 5,
              }, pressed && { opacity: 0.8 }]}
              accessibilityLabel="Descendre au nouveau message"
            >
              <MaterialIcons name="arrow-downward" size={15} color="#fff" />
              <Text style={{ fontSize: FontSize.xs, color: '#fff', fontWeight: '700' }}>Nouveau message</Text>
            </Pressable>
          ) : null}

          {/* Bouton « revenir en bas » (visible quand on a remonté dans l'historique) */}
          {showScrollToBottom && !hasNewBelow ? (
            <Pressable
              onPress={scrollChatToEnd}
              style={({ pressed }) => [{
                position: 'absolute', right: Spacing.md, bottom: 96,
                width: 40, height: 40, borderRadius: 20,
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border,
                shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, elevation: 5,
              }, pressed && { opacity: 0.75 }]}
              accessibilityLabel="Revenir en bas de la conversation"
            >
              <MaterialIcons name="keyboard-arrow-down" size={22} color={C.textSecondary} />
            </Pressable>
          ) : null}

          {/* Pièces jointes en attente (vignettes + pastilles, conversations normales uniquement) */}
          {!isSimulation && pendingAttachments.length > 0 ? (
            <View style={{ backgroundColor: C.bgCard, borderTopWidth: 1, borderTopColor: C.border }}>
              <AttachmentChips
                items={pendingAttachments}
                variant="composer"
                onRemove={(id) => setPendingAttachments((cur) => cur.filter((a) => a.id !== id))}
              />
            </View>
          ) : null}

          {/* Bandeau d'édition d'un message antérieur (annulable sans perte) */}
          {editingMsg ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, backgroundColor: C.warning + '18', borderTopWidth: 1, borderTopColor: C.warning + '44' }}>
              <MaterialIcons name="edit" size={14} color={C.warning} />
              <Text style={{ flex: 1, fontSize: FontSize.xs, color: C.warning, fontWeight: '600' }} numberOfLines={1}>
                Modification du message — la suite sera remplacée à l’envoi
              </Text>
              <Pressable onPress={cancelEdit} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <MaterialIcons name="close" size={14} color={C.warning} />
                <Text style={{ fontSize: FontSize.xs, color: C.warning, fontWeight: '700' }}>Annuler</Text>
              </Pressable>
            </View>
          ) : null}

          {/* File d'attente : messages envoyés dès la fin de la génération */}
          {queuedMsgs.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flexWrap: 'wrap', paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border }}>
              <MaterialIcons name="low-priority" size={14} color={C.warning} />
              <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700' }}>En attente :</Text>
              {queuedMsgs.map((m, i) => (
                <View key={`${i}-${m.slice(0, 16)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.bgCardAlt, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, paddingHorizontal: 8, paddingVertical: 3, maxWidth: 260 }}>
                  <Text style={{ fontSize: 10, color: C.textSecondary, flexShrink: 1 }} numberOfLines={1}>{m}</Text>
                  <Pressable onPress={() => setQueuedMsgs(q => q.filter((_, j) => j !== i))} hitSlop={6} accessibilityLabel="Retirer de la file d'attente">
                    <MaterialIcons name="close" size={12} color={C.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {/* Astuce raccourci clavier (web/desktop uniquement) */}
          {Platform.OS === 'web' ? (
            <View style={{ paddingHorizontal: Spacing.md, paddingTop: 0, backgroundColor: 'transparent' }}>
              <Text style={{ fontSize: 10, color: C.textMuted }}>↵ Envoyer · Maj + ↵ Nouvelle ligne · Échap ferme les panneaux</Text>
            </View>
          ) : null}

          {/* Panneau + Simulation : soulève le bas (au-dessus du champ) */}
          {isSimulation && showPlusPopover ? (
            <SimulationPlusPanel
              onOpenSaves={() => { setShowPlusPopover(false); setSimPlusView('menu'); setShowSimSaves(true); }}
              view={simPlusView}
              onChangeView={setSimPlusView}
              onReset={() => {
                if (!activeConversation || !simData) return;
                showAlert(
                  'Réinitialiser le roleplay ?',
                  'La conversation et toute la mémoire de la partie (personnages, liens, lieux, factions, faits appris, scène suivie, dilemmes, inventaire et autres modules remplis par la partie) seront effacées ; tu reviendras à la page de création. Les fiches du monde, des personnages et des personas sont conservées.',
                  [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Réinitialiser',
                      style: 'destructive',
                      onPress: () => {
                        // Une passe de mémoire en cours ne doit pas réécrire l'ancienne mémoire
                        memoryResetEpochRef.current += 1;
                        // La mémoire se régénérera d'elle-même après la 1re réponse de l'IA de la nouvelle partie
                        firstReplyTriggeredRef.current.delete(activeConversation.id + '|first-ai-reply');
                        clearConversation(activeWorkspace.id, activeConversation.id);
                        // Sur l'état le plus récent (pas une copie capturée à l'ouverture du
                        // menu) : la page de création repart du dernier bienvenue sauvegardé.
                        updateSimulationWith(activeWorkspace.id, activeConversation.id, (sim) => resetSimulationForNewGame(sim));
                        setShowPlusPopover(false);
                        setSimPlusView('menu');
                        setSimEditMode(null);
                      },
                    },
                  ],
                );
              }}
              onPersona={() => {
                setShowPlusPopover(false);
                setSimPlusView('menu');
                setSimEditMode('personas');
              }}
              onRoleplay={() => {
                setShowPlusPopover(false);
                setSimPlusView('menu');
                setSimEditMode('world');
              }}
              onSelectModel={(id) => {
                if (!activeConversation || !simData) return;
                updateSimulation(activeWorkspace.id, activeConversation.id, { ...simData, narrationStyleId: id });
                showToast(`Style : ${getNarrationStyle(id).name}`, { tone: 'success' });
              }}
              currentModelId={simData?.narrationStyleId ?? DEFAULT_NARRATION_STYLE_ID}
              features={simData?.features ?? emptySimulationFeatures()}
              onToggleFeature={(id) => {
                if (!activeConversation || !simData) return;
                const next = emptySimulationFeatures({
                  ...simData.features,
                  [id]: !simData.features?.[id],
                });
                updateSimulation(activeWorkspace.id, activeConversation.id, {
                  ...simData,
                  features: next,
                });
              }}
              unreadMessagesCount={countUnreadMessages(simData?.featureContent)}
              featureNewCounts={{
                inventory: countNewFeatureItems(simData?.featureContent, 'inventory'),
                messages: countNewFeatureItems(simData?.featureContent, 'messages'),
                skills: countNewFeatureItems(simData?.featureContent, 'skills'),
              }}
              onOpenFeature={(id) => {
                setShowPlusPopover(false);
                setSimPlusView('menu');
                setSimFeatureScreen(id);
              }}
              themeId={simThemeId}
              themeBackgroundUri={simData?.themeBackgroundUri}
              onSelectTheme={(id) => {
                if (!activeConversation || !simData) return;
                updateSimulation(activeWorkspace.id, activeConversation.id, {
                  ...simData,
                  theme: id,
                });
                showToast(`Thème : ${simulationThemeLabel(id)}`, { tone: 'success' });
              }}
              onPickThemeBackground={async () => {
                if (!activeConversation || !simData) return;
                try {
                  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                  if (status !== 'granted') {
                    showAlert('Permission requise', "L'accès à la galerie est nécessaire pour importer un arrière-plan.");
                    return;
                  }
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ImagePicker.MediaTypeOptions.Images,
                    allowsEditing: true,
                    quality: 0.75,
                    base64: true,
                  });
                  if (result.canceled || !result.assets?.[0]) return;
                  const asset = result.assets[0];
                  const uri = asset.base64
                    ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
                    : asset.uri;
                  updateSimulation(activeWorkspace.id, activeConversation.id, {
                    ...simData,
                    themeBackgroundUri: uri,
                  });
                  showToast('Arrière-plan importé', { tone: 'success' });
                } catch (e: any) {
                  showAlert('Erreur', e?.message ?? "Impossible d'importer l'image");
                }
              }}
              onClearThemeBackground={() => {
                if (!activeConversation || !simData) return;
                updateSimulation(activeWorkspace.id, activeConversation.id, {
                  ...simData,
                  themeBackgroundUri: undefined,
                });
                showToast('Arrière-plan retiré', { tone: 'info' });
              }}
              C={C}
            />
          ) : null}

          {isSimulation && simData?.ending ? (
            <ScrollView
              style={{ maxHeight: '55%', flexGrow: 0 }}
              contentContainerStyle={{
                margin: Spacing.md, marginBottom: Math.max(insets.bottom, Spacing.md), padding: Spacing.md,
                borderRadius: Radius.lg, alignItems: 'center', gap: Spacing.sm, borderWidth: 2,
                borderColor: simData.ending.result === 'won' ? '#43A047' : '#E53935',
                backgroundColor: (simData.ending.result === 'won' ? '#43A047' : '#E53935') + '1F',
              }}
              nestedScrollEnabled
            >
              <MaterialIcons
                name={simData.ending.result === 'won' ? 'emoji-events' : 'sentiment-very-dissatisfied'}
                size={36}
                color={simData.ending.result === 'won' ? '#43A047' : '#E53935'}
              />
              <Text style={{
                fontSize: 28, fontWeight: '900', letterSpacing: 4,
                color: simData.ending.result === 'won' ? '#43A047' : '#E53935',
              }}>
                {simData.ending.result === 'won' ? 'GAGNÉ' : 'PERDU'}
              </Text>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, textAlign: 'center' }}>
                Cette partie est terminée. Tu peux revenir en arrière, recommencer ou explorer la suite.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 }}>
                <Pressable
                  onPress={promptRewindFromEnding}
                  style={({ pressed }) => [{
                    flexDirection: 'row', alignItems: 'center', gap: 5,
                    paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill,
                    backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border,
                  }, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <MaterialIcons name="undo" size={16} color={C.textPrimary} />
                  <Text style={{ color: C.textPrimary, fontWeight: '700', fontSize: FontSize.sm }}>
                    Revenir en arrière
                  </Text>
                </Pressable>
                <Pressable
                  onPress={promptRestartFromEnding}
                  style={({ pressed }) => [{
                    flexDirection: 'row', alignItems: 'center', gap: 5,
                    paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill,
                    backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border,
                  }, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <MaterialIcons name="replay" size={16} color={C.textPrimary} />
                  <Text style={{ color: C.textPrimary, fontWeight: '700', fontSize: FontSize.sm }}>
                    Recommencer
                  </Text>
                </Pressable>
                {(simData.saves?.length ?? 0) > 0 ? (
                  <Pressable
                    onPress={() => setShowSimSaves(true)}
                    style={({ pressed }) => [{
                      flexDirection: 'row', alignItems: 'center', gap: 5,
                      paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill,
                      backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border,
                    }, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <MaterialIcons name="bookmark-outline" size={16} color={C.textPrimary} />
                    <Text style={{ color: C.textPrimary, fontWeight: '700', fontSize: FontSize.sm }}>
                      Sauvegardes ({simData.saves?.length})
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  disabled={exploringNext}
                  onPress={() => { void handleExploreNext(); }}
                  style={({ pressed }) => [{
                    flexDirection: 'row', alignItems: 'center', gap: 6,
                    paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill,
                    backgroundColor: '#9B59B6',
                  }, (pressed || exploringNext) && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  {exploringNext ? <ActivityIndicator size="small" color="#fff" /> : <MaterialIcons name="explore" size={16} color="#fff" />}
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: FontSize.sm }}>
                    {exploringNext ? 'Préparation de la suite…' : 'Explorer la suite'}
                  </Text>
                </Pressable>
              </View>
              {simData.ending.result === 'won' ? (
                <AlternativeEndingsCard
                  recommendations={buildAlternativeEndingRecommendations(simData, chatMessages as any[])}
                  onAction={handleAlternativeEndingAction}
                  C={C}
                />
              ) : null}
            </ScrollView>
          ) : null}

          {/* Input bar — fond transparent (laisse voir l’arrière-plan), collée au bas */}
          <View
            ref={composerBarRef}
            style={{
              ...(dragOver && !isSimulation ? { borderTopWidth: 2, borderTopColor: C.accent, backgroundColor: C.accent + '14' } : null),
            ...(isSimulation && simData?.ending && !editingMsg ? { display: 'none' as const } : null),
            flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.xs,
            paddingHorizontal: Spacing.sm,
            paddingTop: 4,
            paddingBottom: Math.max(insets.bottom, 4),
            backgroundColor: isSimulation && showPlusPopover
              ? (simThemeColors?.bgCard ?? C.bgCard)
              : 'transparent',
            borderTopWidth: 0,
            zIndex: 160,
          }}>
            {/* Attach + mode + tools popover button */}
            <Pressable
              onPress={() => {
                setShowPlusPopover(v => {
                  const next = !v;
                  if (next) setSimPlusView('menu');
                  return next;
                });
              }}
              style={({ pressed }) => {
                const simOpen = isSimulation && showPlusPopover;
                const classicTint = !isSimulation && responseMode !== 'auto';
                return [{
                  width: 44, height: 44, borderRadius: 22,
                  alignItems: 'center', justifyContent: 'center',
                  backgroundColor: simOpen
                    ? '#9B59B633'
                    : showPlusPopover
                      ? (classicTint ? currentModeInfo.color + '33' : C.accentGlow)
                      : classicTint ? currentModeInfo.color + '22' : C.bgCard,
                  borderWidth: 1,
                  borderColor: simOpen
                    ? '#9B59B688'
                    : showPlusPopover
                      ? (classicTint ? currentModeInfo.color + '88' : C.accent + '66')
                      : classicTint ? currentModeInfo.color + '66' : C.border,
                }, pressed && { opacity: 0.7 }];
              }}
            >
              <MaterialIcons
                name={showPlusPopover ? 'close' : (!isSimulation && responseMode !== 'auto' ? currentModeInfo.icon as any : 'add')}
                size={20}
                color={
                  showPlusPopover
                    ? (isSimulation ? '#9B59B6' : C.textPrimary)
                    : (!isSimulation && responseMode !== 'auto' ? currentModeInfo.color : C.textSecondary)
                }
              />
            </Pressable>

            {isSimulation ? (
              <Pressable
                onPress={() => setShowSceneSheet(true)}
                accessibilityLabel="Scène : commandes"
                style={({ pressed }) => [{
                  width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: C.bgCard, borderWidth: 1, borderColor: '#9B59B655',
                }, pressed && { opacity: 0.7 }]}
              >
                <MaterialIcons name="theaters" size={19} color="#9B59B6" />
                <Text style={{ fontSize: 8, fontWeight: '800', color: '#9B59B6', marginTop: -1 }}>Scène</Text>
              </Pressable>
            ) : null}
            {isSimulation ? (
              <SceneCommandsSheet
                visible={showSceneSheet}
                onClose={() => setShowSceneSheet(false)}
                features={emptySimulationFeatures(simData?.features)}
                log={simData?.sceneLog}
                onChangeAction={handleIndicatorChangeAction}
                onPick={(def) => {
                  setShowSceneSheet(false);
                  setInput((prev) => (prev.trim() ? `${def.insert}\n${prev}` : def.insert));
                  setTimeout(() => inputRef.current?.focus(), 60);
                }}
              />
            ) : null}

            <View style={{ flex: 1, gap: 2 }}>
              <ComposerTextInput
                ref={inputRef}
                style={{ minHeight: 44, maxHeight: 120, backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: editingMsg ? C.warning : C.border, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, color: C.textPrimary, fontSize: FontSize.body }}
                transform={(v) => (isSimulation && v.length > inputMaxLength ? v.slice(0, inputMaxLength) : v)}
                onTextChange={(next) => {
                  if (activeConversation) scheduleDraftSave(activeWorkspace.id, activeConversation.id, next);
                }}
                placeholder={!isSimulation && pendingAttachments.length > 0 ? `Message + ${pendingAttachments.length} pièce${pendingAttachments.length > 1 ? 's' : ''} jointe${pendingAttachments.length > 1 ? 's' : ''}` : t('typeMessage')}
                placeholderTextColor={C.textMuted}
                maxLength={inputMaxLength}
                onSubmit={() => sendRef.current()}
              />
              {isSimulation ? (
                <ComposerCounter
                  max={inputMaxLength}
                  limitColor={C.error}
                  normalColor={C.textMuted}
                  style={{ alignSelf: 'flex-end', fontSize: 10, fontFamily: 'monospace', paddingHorizontal: 4 }}
                />
              ) : null}
            </View>

            <View style={{ alignItems: 'center', gap: 4 }}>
              {isSimulation && !isLoading && !streamingText && chatMessages.length > 0 && chatMessages[chatMessages.length - 1]?.role === 'assistant' ? (
                <Pressable
                  onPress={() => void handleContinueRoleplay()}
                  accessibilityLabel="Continuer le roleplay"
                  hitSlop={6}
                  style={({ pressed }) => [{
                    minWidth: 44, height: 28, borderRadius: Radius.pill,
                    alignItems: 'center', justifyContent: 'center',
                    paddingHorizontal: 10,
                    backgroundColor: '#9B59B622',
                    borderWidth: 1, borderColor: '#9B59B666',
                  }, pressed && { opacity: 0.75 }]}
                >
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#9B59B6', lineHeight: 20, letterSpacing: -1 }}>»</Text>
                </Pressable>
              ) : null}
              {isLoading ? (
                <IconButton
                  icon="stop"
                  label="Arrêter la génération"
                  onPress={handleStop}
                  boxSize={44}
                  backgroundColor={C.error}
                  borderColor="transparent"
                  color="#fff"
                  style={{ borderRadius: 22 }}
                />
              ) : (
                <IconButton
                  icon="send"
                  label="Envoyer"
                  onPress={() => handleSend()}
                  disabled={!composerHasText && (isSimulation || pendingAttachments.length === 0)}
                  boxSize={44}
                  backgroundColor={(composerHasText || (!isSimulation && pendingAttachments.length > 0)) ? C.accent : C.bgCardAlt}
                  borderColor="transparent"
                  color={(composerHasText || (!isSimulation && pendingAttachments.length > 0)) ? C.bg : C.textMuted}
                  style={{ borderRadius: 22 }}
                />
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Mini-panneau « + » Classique uniquement */}
      <PlusPopover
        visible={showPlusPopover && !isSimulation}
        onClose={() => setShowPlusPopover(false)}
        onPickFile={handlePickFile}
        onPickImage={handlePickImage}
        responseMode={responseMode}
        onChangeMode={changeResponseMode}
        capabilities={getActiveCapabilities(activeWorkspace, bot)}
        connectedApps={bot.connectedApps}
        onToggleConnectedApp={(id, enabled) => updateConnectedApp(id, { enabled })}
        agentTools={bot.agentTools}
        onToggleAgentTool={toggleAgentTool}
        bottomInset={insets.bottom}
      />

      {/* Panneau latéral droit (façon Grok) : fichiers, instructions, sites web / sandbox */}
      <WorkspaceSidePanel
        visible={showSidePanel}
        onClose={() => setShowSidePanel(false)}
        workspace={activeWorkspace}
        onOpenDatabase={openWorkspaceDatabase}
        onOpenSettings={openWorkspaceSettings}
      />

      {/* Fantôme du glisser-déposer (fichiers du panneau latéral) */}
      <DragLayer />

      {/* Side Drawer — en DERNIER enfant + zIndex élevé : garantit qu'il
          recouvre l'en-tête (sinon l'historique s'affiche dessous, bugué) */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeWorkspace={activeWorkspace}
        workspaces={workspaces}
        setActiveWorkspace={setActiveWorkspace}
        setActiveConversation={setActiveConversation}
        onRequestUnassignedConversation={() => {
          addUnassignedConversation();
          setDrawerOpen(false);
          setSimEditMode(null);
          setShowSimSaves(false);
          setSimFeatureScreen(null);
          setInput('');
        }}
        onRequestNewConversation={(wsId) => {
          setDrawerOpen(false);
          setNewConvModalWsId(wsId);
        }}
        removeConversation={removeConversation}
        renameConversation={renameConversation}
        toggleConversationPinned={setConversationPinned}
        reorderConversations={reorderConversations}
        onNavigate={handleNavigate}
      />

      {/* Édition in-place d'une réponse assistant */}
      {editingAssistant ? (
        <View style={{
          position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center',
          padding: Spacing.lg, zIndex: 100,
        }}>
          <View style={{
            width: '100%', maxWidth: 480, backgroundColor: C.bgCard, borderRadius: Radius.lg,
            padding: Spacing.lg, gap: Spacing.md, borderWidth: 1, borderColor: C.border,
          }}>
            <Text style={{ fontSize: FontSize.md, fontWeight: '700', color: C.textPrimary }}>Modifier la réponse</Text>
            <TextInput
              value={editingAssistant.content}
              onChangeText={(v) => setEditingAssistant({ ...editingAssistant, content: v })}
              multiline
              textAlignVertical="top"
              style={{
                minHeight: 160, maxHeight: 320, borderWidth: 1, borderColor: C.border,
                borderRadius: Radius.md, padding: Spacing.md, color: C.textPrimary,
                backgroundColor: C.bgCardAlt, fontSize: FontSize.body, lineHeight: 22,
              }}
            />
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <Pressable
                onPress={() => setEditingAssistant(null)}
                style={{ flex: 1, paddingVertical: 12, borderRadius: Radius.md, alignItems: 'center', backgroundColor: C.bgCardAlt }}
              >
                <Text style={{ color: C.textSecondary, fontWeight: '700' }}>Annuler</Text>
              </Pressable>
              <Pressable
                onPress={saveAssistantEdit}
                style={{ flex: 1, paddingVertical: 12, borderRadius: Radius.md, alignItems: 'center', backgroundColor: C.primary }}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Enregistrer</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      <RoleplayReportSheet
        visible={reportTargetId !== null}
        onCancel={() => setReportTargetId(null)}
        onSubmit={(kinds, detail) => void handleSubmitReport(kinds, detail)}
      />

      <NewConversationModal
        visible={newConvModalWsId !== null}
        onClose={() => setNewConvModalWsId(null)}
        onChoose={(kind: ConversationKind) => {
          const wsId = newConvModalWsId ?? activeWorkspace.id;
          const id = addConversation(wsId, { kind });
          setActiveWorkspace(wsId);
          setActiveConversation(wsId, id);
          setNewConvModalWsId(null);
        }}
      />
    </ChatRoot>
  );
}
