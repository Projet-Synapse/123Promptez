// Theme fix: inline styles with useThemeColors()
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Modal, Platform, Image } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Radius, Spacing, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import { ChatMessage } from '@/contexts/BotContext';
import { MarkdownView } from '@/components/feature/Markdown';
import { AttachmentChips, LegacyImageBadges } from '@/components/feature/AttachmentChips';
import { parseLegacyImageMessage } from '@/services/attachmentExtract';
import { ThinkingCard } from '@/components/feature/ThinkingCard';
import { QuestionnaireCard, QuestionnaireAnswer } from '@/components/feature/QuestionnaireCard';
import { layoutRoleplayBubbles } from '@/services/roleplayBubbles';
import { stripHistoryMarkers } from '@/services/historyMarker';
import { normalizeMemoryKey } from '@/types/simulationMemory';
import { TIME_MARKER_PREFIX } from '@/types/simulationClock';
import { isSystemIndicator, readSystemIndicator, parseIndicatorLine, compactIndicatorLines, summarizeIndicatorLines } from '@/services/systemIndicators';

const RP_ACCENT = '#9B59B6';

export type SimCharacterLook = {
  name: string;
  avatarUri?: string;
  avatarColor?: string;
};

interface ChatBubbleProps {
  message: ChatMessage;
  botName: string;
  botColor: string;
  onCopy?: () => void;
  onRegenerate?: () => void;
  onEdit?: () => void;
  onRestartFromHere?: () => void;
  /** Simulation : créer une branche jusqu’à ce message */
  onBranchFromHere?: () => void;
  dilemmaAnswered?: boolean;
  onDilemmaChoice?: (option: string) => void;
  onDelete?: () => void;
  /** Roleplay : signaler la dernière réponse de l’IA */
  onReport?: () => void;
  showActions?: boolean;
  emphasizeRegenerate?: boolean;
  questionnaireAnswered?: boolean;
  onAnswerQuestionnaire?: (answers: QuestionnaireAnswer[]) => void;
  onWikilinkPress?: (target: string) => void;
  /**
   * Simulation : réflexion repliable hors scène, pas d’avatar LLM / label bot,
   * narration en italique, bulles personnage dédiées.
   */
  roleplayMode?: boolean;
  /** PNJ connus pour résoudre icône / couleur par nom */
  simCharacters?: SimCharacterLook[];
  /** Couleurs de thème par conversation (Simulation) — bulles */
  simThemeColors?: { userBubble?: string; assistantBubble?: string; accent?: string } | null;
  /** Persona joueur (photo dans les bulles user en Simulation) */
  personaLook?: SimCharacterLook | null;
  /** Noms du persona joueur (jamais attribués à un PNJ) */
  personaNames?: string[];
  /** PNJ présents dans la scène pour ce message (attribution « un seul PNJ présent ») */
  presentNpcNames?: string[];
  /** Indicateurs système : état d'un changement du journal (⟦#id⟧ en fin de ligne) */
  indicatorChangeState?: (changeId: string) => 'applied' | 'undone' | 'suggested' | undefined;
  /** Indicateurs système : bouton Annuler / Appliquer / Rétablir d'un changement */
  onIndicatorChangeAction?: (changeId: string) => void;
  /** Indicateurs système : bouton Régénérer, seulement pour cette réponse (la dernière) */
  indicatorRegenFor?: string;
  onIndicatorRegenerate?: (messageId: string) => void;
}

function colorFromName(name: string): string {
  const palette = ['#9B59B6', '#3498DB', '#E67E22', '#1ABC9C', '#E74C3C', '#8E44AD', '#16A085', '#D35400'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

function resolveLook(name: string, chars?: SimCharacterLook[]): SimCharacterLook {
  const key = normalizeMemoryKey(name);
  const hits = (chars ?? []).filter((c) => normalizeMemoryKey(c.name) === key);
  // Un personnage du monde sans photo ne doit pas masquer la photo de sa fiche mémoire (même nom, listée après).
  const hit = hits.find((c) => !!c.avatarUri) ?? hits[0];
  return {
    name,
    avatarUri: hit?.avatarUri,
    avatarColor: hit?.avatarColor || colorFromName(name),
  };
}

function StageNote({ stage, align }: { stage?: string; align?: 'left' | 'right' }) {
  const C = useThemeColors();
  if (!stage) return null;
  return (
    <Text style={{ fontSize: FontSize.xs, fontStyle: 'italic', color: C.textMuted, marginBottom: 4, textAlign: align ?? 'left' }}>
      ({stage})
    </Text>
  );
}

const UNNAMED_COLOR = '#8A8F98';

function CharAvatar({ look, size = 28 }: { look: SimCharacterLook; size?: number }) {
  const bg = look.avatarColor || RP_ACCENT;
  if (look.avatarUri) {
    return (
      <Image
        source={{ uri: look.avatarUri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg }}
      />
    );
  }
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: bg, alignItems: 'center', justifyContent: 'center',
    }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.4 }}>
        {(look.name || '?').trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

export function ChatBubble({
  message, botName, botColor, onCopy, onRegenerate, onEdit,
  onRestartFromHere, onBranchFromHere, dilemmaAnswered, onDilemmaChoice, onDelete, onReport, showActions, emphasizeRegenerate: _emphasizeRegenerate,
  questionnaireAnswered, onAnswerQuestionnaire, onWikilinkPress,
  roleplayMode, simCharacters, simThemeColors, personaLook, personaNames, presentNpcNames,
  indicatorChangeState, onIndicatorChangeAction, indicatorRegenFor, onIndicatorRegenerate,
}: ChatBubbleProps) {
  void _emphasizeRegenerate;
  const C = useThemeColors();
  const userBubbleBg = simThemeColors?.userBubble || C.primary;
  const charBubbleBg = simThemeColors?.assistantBubble || C.bgCard;
  const themeAccent = simThemeColors?.accent || RP_ACCENT;
  const [menuOpen, setMenuOpen] = useState(false);
  const [indicatorExpanded, setIndicatorExpanded] = useState(false);
  const isUser = message.role === 'user';
  const isToolResults = isUser && message.content.startsWith('[RÉSULTATS D\'OUTILS');
  const isQuestionnaireAnswers = isUser && message.content.startsWith('[RÉPONSES AU QUESTIONNAIRE]');
  const isSyntheticCard = isToolResults || isQuestionnaireAnswers;
  const hasLongPress = !isSyntheticCard && (!!onEdit || !!onRestartFromHere || !!onDelete || !!onCopy);
  const actionsVisible = !isSyntheticCard && showActions !== false && (
    !!onCopy || (!isUser && !!onRegenerate) || !!onEdit || !!onRestartFromHere || !!onDelete || (!isUser && !!onReport)
  );

  const rpNames = useMemo(() => (simCharacters ?? []).map((c) => c.name).filter(Boolean), [simCharacters]);
  const rpPersonaNames = useMemo(
    () => [...(personaNames ?? []), ...(personaLook?.name ? [personaLook.name] : [])],
    [personaNames, personaLook],
  );
  // Bulles gérées par l'interface : toute réplique entre guillemets devient une bulle.
  // Affichage seulement : le message enregistré n'est pas modifié.
  const rpSegments = useMemo(() => {
    if (!roleplayMode || isUser) return null;
    return layoutRoleplayBubbles(stripHistoryMarkers(message.content), {
      npcNames: rpNames,
      personaNames: rpPersonaNames,
      presentNpcNames,
    });
  }, [roleplayMode, isUser, message.content, rpNames, rpPersonaNames, presentNpcNames]);
  const playerSegments = useMemo(() => {
    if (!roleplayMode || !isUser || isSyntheticCard) return null;
    return layoutRoleplayBubbles(message.content, {
      npcNames: rpNames,
      personaNames: rpPersonaNames,
      presentNpcNames,
      player: true,
    });
  }, [roleplayMode, isUser, isSyntheticCard, message.content, rpNames, rpPersonaNames, presentNpcNames]);

  if (isSystemIndicator(message.content)) {
    const rawLines = compactIndicatorLines(readSystemIndicator(message.content));
    const lines = rawLines.map(parseIndicatorLine);
    const { collapsible, summary } = summarizeIndicatorLines(rawLines);
    const hasAction = (line: ReturnType<typeof parseIndicatorLine>) =>
      (!!line.changeId && !!indicatorChangeState?.(line.changeId) && !!onIndicatorChangeAction)
      || (!!line.regenFor && line.regenFor === indicatorRegenFor && !!onIndicatorRegenerate);
    // Replié : seules les lignes avec un bouton (Annuler, Régénérer…) restent visibles.
    const shown = collapsible && !indicatorExpanded ? lines.filter(hasAction) : lines;
    return (
      <View style={{ alignItems: 'center', marginVertical: Spacing.xs, gap: 2 }}>
        {collapsible ? (
          <Pressable
            onPress={() => setIndicatorExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={indicatorExpanded ? 'Afficher moins' : 'Afficher plus'}
            style={({ pressed }) => [{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.pill,
              backgroundColor: 'rgba(12,12,18,0.35)', borderWidth: 1, borderColor: themeAccent + '33', maxWidth: '96%',
            }, pressed && { opacity: 0.6 }]}
          >
            <MaterialIcons name="info-outline" size={11} color="rgba(255,255,255,0.7)" />
            <Text style={{ fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.75)', flexShrink: 1 }}>{summary}</Text>
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#fff' }}>{indicatorExpanded ? 'Afficher moins' : 'Afficher plus'}</Text>
            <MaterialIcons name={indicatorExpanded ? 'expand-less' : 'expand-more'} size={12} color="#fff" />
          </Pressable>
        ) : null}
        {shown.map((line, i) => {
          const state = line.changeId ? indicatorChangeState?.(line.changeId) : undefined;
          const actionLabel = state === 'applied' ? 'Annuler' : state === 'suggested' ? 'Appliquer' : state === 'undone' ? 'Rétablir' : null;
          return (
            <View key={`sys-${i}`} style={{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.pill,
              backgroundColor: 'rgba(12,12,18,0.35)', borderWidth: 1, borderColor: themeAccent + '33',
              maxWidth: '96%',
            }}>
              <MaterialIcons name="info-outline" size={11} color="rgba(255,255,255,0.7)" />
              <Text style={{ fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.75)', flexShrink: 1, textDecorationLine: state === 'undone' ? 'line-through' : 'none' }}>{line.text}</Text>
              {actionLabel && onIndicatorChangeAction && line.changeId ? (
                <Pressable
                  onPress={() => onIndicatorChangeAction(line.changeId!)}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.pill, borderWidth: 1, borderColor: themeAccent + '88' }, pressed && { opacity: 0.6 }]}
                >
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#fff' }}>{actionLabel}</Text>
                </Pressable>
              ) : null}
              {line.regenFor && line.regenFor === indicatorRegenFor && onIndicatorRegenerate ? (
                <Pressable
                  onPress={() => onIndicatorRegenerate(line.regenFor!)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Régénérer la réponse"
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.pill, borderWidth: 1, borderColor: themeAccent + '88' }, pressed && { opacity: 0.6 }]}
                >
                  <MaterialIcons name="refresh" size={10} color="#fff" />
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#fff' }}>Régénérer</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
    );
  }

  if (message.content.startsWith(TIME_MARKER_PREFIX)) {
    const label = message.content.slice(TIME_MARKER_PREFIX.length).trim();
    return (
      <View style={{ alignItems: 'center', marginVertical: Spacing.md }}>
        <View style={{
          flexDirection: 'row', alignItems: 'center', gap: 6,
          paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.pill,
          backgroundColor: 'rgba(12,12,18,0.55)', borderWidth: 1, borderColor: themeAccent + '66',
        }}>
          <MaterialIcons name="schedule" size={14} color="#fff" />
          <Text style={{ fontSize: FontSize.sm, fontWeight: '800', color: '#fff', letterSpacing: 0.3 }}>{label}</Text>
        </View>
      </View>
    );
  }

  if (isSyntheticCard) {
    return (
      <View style={{ alignSelf: 'center', width: '92%', marginVertical: Spacing.sm, backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: isQuestionnaireAnswers ? '#00CC6A' + '55' : C.border, padding: Spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
          <MaterialIcons name={isQuestionnaireAnswers ? 'task-alt' : 'precision-manufacturing'} size={13} color={isQuestionnaireAnswers ? '#00CC6A' : C.accent} />
          <Text style={{ fontSize: FontSize.xs, color: isQuestionnaireAnswers ? '#00CC6A' : C.accent, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            {isQuestionnaireAnswers ? 'Réponses au questionnaire' : 'Résultats d’outils — transmis à l’IA'}
          </Text>
        </View>
        <Text style={{ fontSize: 11, lineHeight: 16, color: C.textSecondary, fontFamily: 'monospace' }} numberOfLines={8}>
          {message.content.replace('[RÉPONSES AU QUESTIONNAIRE]\n', '').replace('[RÉSULTATS D\'OUTILS', '—')}
        </Text>
      </View>
    );
  }

  const openMenu = () => { if (hasLongPress) setMenuOpen(true); };

  const menuItems: { key: string; label: string; icon: React.ComponentProps<typeof MaterialIcons>['name']; color?: string; action?: () => void }[] = [
    onCopy ? { key: 'copy', label: 'Copier', icon: 'content-copy', action: onCopy } : null,
    onEdit ? { key: 'edit', label: 'Modifier', icon: 'edit', action: onEdit } : null,
    onRestartFromHere ? { key: 'restart', label: 'Repartir d’ici', icon: 'subdirectory-arrow-left', action: onRestartFromHere } : null,
    onBranchFromHere ? { key: 'branch', label: 'Créer une branche d’ici', icon: 'call-split', action: onBranchFromHere } : null,
    onDelete ? { key: 'delete', label: 'Supprimer', icon: 'delete-outline', color: C.error, action: onDelete } : null,
  ].filter(Boolean) as any[];

  /** Pastille semi-opaque : lisible sur fond custom clair/foncé (Simulation). */
  const actionIconColor = 'rgba(255,255,255,0.92)';
  const actionIconBtn = ({ pressed }: { pressed: boolean }) => [{
    width: 30, height: 30, borderRadius: 8,
    alignItems: 'center' as const, justifyContent: 'center' as const,
  }, pressed && { opacity: 0.55 }];

  const actionsRow = (
    <View style={{
      alignSelf: isUser ? 'flex-end' : 'flex-start',
      marginTop: 6,
      marginLeft: roleplayMode && !isUser ? 0 : 4,
      marginRight: isUser ? 4 : 0,
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 2,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.pill,
      backgroundColor: 'rgba(12,12,18,0.55)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.14)',
    }}>
      <Text style={{
        fontSize: FontSize.xs,
        color: actionIconColor,
        fontWeight: '600',
        paddingHorizontal: 4,
        textShadowColor: 'rgba(0,0,0,0.55)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 2,
      }}>
        {new Date(message.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
      </Text>
      {actionsVisible ? (
        <>
          {onCopy ? (
            <Pressable onPress={onCopy} hitSlop={6} accessibilityLabel="Copier" style={actionIconBtn}>
              <MaterialIcons name="content-copy" size={15} color={actionIconColor} />
            </Pressable>
          ) : null}
          {onEdit ? (
            <Pressable onPress={onEdit} hitSlop={6} accessibilityLabel="Modifier" style={actionIconBtn}>
              <MaterialIcons name="edit" size={15} color={actionIconColor} />
            </Pressable>
          ) : null}
          {!isUser && onRegenerate ? (
            <Pressable onPress={onRegenerate} hitSlop={6} accessibilityLabel="Régénérer" style={actionIconBtn}>
              <MaterialIcons name="refresh" size={16} color={actionIconColor} />
            </Pressable>
          ) : null}
          {onRestartFromHere ? (
            <Pressable onPress={onRestartFromHere} hitSlop={6} accessibilityLabel="Repartir d’ici" style={actionIconBtn}>
              <MaterialIcons name="undo" size={16} color={actionIconColor} />
            </Pressable>
          ) : null}
          {!isUser && onReport ? (
            <Pressable onPress={onReport} hitSlop={6} accessibilityLabel="Signaler cette réponse" style={actionIconBtn}>
              <MaterialIcons name="flag" size={15} color={actionIconColor} />
            </Pressable>
          ) : null}
          {onDelete ? (
            <Pressable onPress={onDelete} hitSlop={6} accessibilityLabel="Supprimer" style={actionIconBtn}>
              <MaterialIcons name="delete-outline" size={16} color="#FF8A80" />
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  );

  const menuModal = (
    <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
      <Pressable
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
        onPress={() => setMenuOpen(false)}
      >
        <Pressable
          onPress={(e) => e.stopPropagation?.()}
          style={{
            backgroundColor: C.bgCard,
            borderTopLeftRadius: Radius.lg,
            borderTopRightRadius: Radius.lg,
            paddingTop: Spacing.md,
            paddingBottom: Spacing.xl,
            paddingHorizontal: Spacing.md,
            gap: 2,
            borderWidth: Platform.OS === 'web' ? 1 : 0,
            borderColor: C.border,
            maxWidth: 480,
            width: '100%',
            alignSelf: 'center',
          }}
        >
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontWeight: '700', marginBottom: Spacing.sm, letterSpacing: 0.5 }}>
            MESSAGE
          </Text>
          {menuItems.map((it) => (
            <Pressable
              key={it.key}
              onPress={() => { setMenuOpen(false); it.action?.(); }}
              style={({ pressed }) => [{
                flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
                paddingVertical: 14, paddingHorizontal: Spacing.sm, borderRadius: Radius.md,
              }, pressed && { backgroundColor: C.bgCardAlt }]}
            >
              <MaterialIcons name={it.icon} size={20} color={it.color || C.textPrimary} />
              <Text style={{ fontSize: FontSize.body, fontWeight: '600', color: it.color || C.textPrimary }}>{it.label}</Text>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );

  // ── Simulation RP : segments narration / personnage ──────────────────────
  if (roleplayMode && !isUser && rpSegments) {
    return (
      <View style={{ marginBottom: Spacing.md, gap: Spacing.sm }}>
        {message.thinking ? <ThinkingCard text={message.thinking} /> : null}
        <Pressable
          onLongPress={openMenu}
          delayLongPress={380}
          {...(Platform.OS === 'web' ? { onContextMenu: (e: any) => { e?.preventDefault?.(); openMenu(); } } as any : null)}
        >
          <View style={{ gap: Spacing.sm }}>
            {rpSegments.map((seg, idx) => {
              if (seg.kind === 'persona') {
                const personaName = personaLook?.name?.trim() || 'Persona';
                return (
                  <View key={`apersona-${idx}`} style={{ flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' }}>
                    {personaLook ? <CharAvatar look={{ ...personaLook, name: personaName }} /> : null}
                    <View style={{
                      flex: 1, backgroundColor: charBubbleBg, borderRadius: Radius.lg, borderBottomLeftRadius: 4,
                      borderWidth: 1, borderColor: (personaLook?.avatarColor || '#9B59B6') + '66',
                      paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2,
                    }}>
                      <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: personaLook?.avatarColor || '#9B59B6', letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase' }}>
                        {personaName}
                      </Text>
                      <StageNote stage={seg.stage} />
                      <MarkdownView content={seg.content} variant="narration" onWikilinkPress={onWikilinkPress} />
                    </View>
                  </View>
                );
              }
              if (seg.kind === 'char') {
                const unnamed = !seg.name;
                const look = unnamed
                  ? { name: '?', avatarColor: UNNAMED_COLOR }
                  : resolveLook(seg.name!, simCharacters);
                return (
                  <View
                    key={`char-${idx}-${look.name}`}
                    style={{
                      flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start',
                    }}
                  >
                    {unnamed ? (
                      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: UNNAMED_COLOR }}>
                        <MaterialIcons name="chat-bubble-outline" size={14} color="#fff" />
                      </View>
                    ) : <CharAvatar look={look} />}
                    <View style={{
                      flex: 1,
                      backgroundColor: charBubbleBg,
                      borderRadius: Radius.lg,
                      borderBottomLeftRadius: 4,
                      borderWidth: 1,
                      borderColor: (look.avatarColor || themeAccent) + '44',
                      borderStyle: unnamed ? 'dashed' : 'solid',
                      paddingHorizontal: Spacing.md,
                      paddingVertical: Spacing.sm + 2,
                    }}>
                      {unnamed ? null : (
                        <Text style={{
                          fontSize: FontSize.xs, fontWeight: '800', color: look.avatarColor || RP_ACCENT,
                          letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase',
                        }}>
                          {look.name}
                        </Text>
                      )}
                      <StageNote stage={seg.stage} />
                      <MarkdownView content={seg.content} variant="narration" onWikilinkPress={onWikilinkPress} />
                    </View>
                  </View>
                );
              }
              // Narration générale — pas d’icône LLM, italique
              return (
                <View key={`narr-${idx}`} style={{ paddingHorizontal: Spacing.xs }}>
                  <MarkdownView content={seg.content} variant="narration" onWikilinkPress={onWikilinkPress} />
                </View>
              );
            })}
            {message.dilemma ? (
              <View style={{
                borderWidth: 1, borderColor: themeAccent + '88', borderRadius: Radius.lg,
                backgroundColor: themeAccent + '14', padding: Spacing.md, gap: Spacing.sm,
                opacity: dilemmaAnswered ? 0.6 : 1,
              }}>
                <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: themeAccent, letterSpacing: 0.6 }}>
                  ⚖ DILEMME
                </Text>
                <Text style={{ fontSize: FontSize.body, fontWeight: '700', color: C.textPrimary }}>{message.dilemma.question}</Text>
                {message.dilemma.options.map((opt, i) => (
                  <Pressable
                    key={`${i}-${opt}`}
                    disabled={!!dilemmaAnswered || !onDilemmaChoice}
                    onPress={() => onDilemmaChoice?.(opt)}
                    style={({ pressed }) => [{
                      borderRadius: Radius.md, borderWidth: 1, borderColor: themeAccent + '66',
                      paddingVertical: 10, paddingHorizontal: Spacing.md, backgroundColor: C.bgCard,
                    }, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '600' }}>{opt}</Text>
                  </Pressable>
                ))}
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontStyle: 'italic' }}>
                  {dilemmaAnswered ? 'Choix fait.' : 'Ou réponds librement dans le champ de saisie.'}
                </Text>
              </View>
            ) : null}
            {message.questionnaire ? (
              <QuestionnaireCard
                data={message.questionnaire}
                answered={questionnaireAnswered}
                onSubmit={onAnswerQuestionnaire}
              />
            ) : null}
          </View>
        </Pressable>
        {actionsRow}
        {menuModal}
      </View>
    );
  }

  // ── Simulation RP : messages de la joueuse structurés comme le RP ─────────
  // *…* italique, **…** gras (markdown), « … » / "…" = bulle du persona, le reste = narration.
  // Affichage seulement : le texte enregistré et envoyé à l'IA ne change pas.
  if (roleplayMode && isUser && !isSyntheticCard && playerSegments) {
    const personaName = personaLook?.name?.trim() || 'Persona';
    const personaColor = personaLook?.avatarColor || '#9B59B6';
    return (
      <View style={{ marginBottom: Spacing.md, gap: Spacing.sm }}>
        <Pressable
          onLongPress={openMenu}
          delayLongPress={380}
          {...(Platform.OS === 'web' ? { onContextMenu: (e: any) => { e?.preventDefault?.(); openMenu(); } } as any : null)}
        >
          <View style={{ gap: Spacing.sm }}>
            {playerSegments.map((seg, idx) => {
              if (seg.kind === 'persona') {
                return (
                  <View key={`persona-${idx}`} style={{ flexDirection: 'row-reverse', gap: Spacing.sm, alignItems: 'flex-start' }}>
                    {personaLook ? <CharAvatar look={{ ...personaLook, name: personaName }} /> : null}
                    <View style={{
                      flex: 1,
                      backgroundColor: userBubbleBg,
                      borderRadius: Radius.lg,
                      borderBottomRightRadius: 4,
                      borderWidth: 1,
                      borderColor: personaColor + '66',
                      paddingHorizontal: Spacing.md,
                      paddingVertical: Spacing.sm + 2,
                    }}>
                      <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: '#FFFFFF', opacity: 0.85, letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase', textAlign: 'right' }}>
                        {personaName}
                      </Text>
                      <StageNote stage={seg.stage} align="right" />
                      <MarkdownView content={seg.content} variant="user" onWikilinkPress={onWikilinkPress} />
                    </View>
                  </View>
                );
              }
              if (seg.kind === 'char') {
                const unnamed = !seg.name;
                const look = unnamed ? { name: '?', avatarColor: UNNAMED_COLOR } : resolveLook(seg.name!, simCharacters);
                return (
                  <View key={`pchar-${idx}`} style={{ flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' }}>
                    {unnamed ? (
                      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: UNNAMED_COLOR }}>
                        <MaterialIcons name="chat-bubble-outline" size={14} color="#fff" />
                      </View>
                    ) : <CharAvatar look={look} />}
                    <View style={{
                      flex: 1, backgroundColor: charBubbleBg, borderRadius: Radius.lg, borderBottomLeftRadius: 4,
                      borderWidth: 1, borderColor: (look.avatarColor || themeAccent) + '44',
                      borderStyle: unnamed ? 'dashed' : 'solid',
                      paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2,
                    }}>
                      {unnamed ? null : (
                        <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: look.avatarColor || RP_ACCENT, letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase' }}>
                          {look.name}
                        </Text>
                      )}
                      <StageNote stage={seg.stage} />
                      <MarkdownView content={seg.content} variant="narration" onWikilinkPress={onWikilinkPress} />
                    </View>
                  </View>
                );
              }
              return (
                <View key={`pnarr-${idx}`} style={{ paddingHorizontal: Spacing.xs, alignItems: 'flex-end' }}>
                  <View style={{ maxWidth: '92%' }}>
                    <MarkdownView content={seg.content} variant="narration" onWikilinkPress={onWikilinkPress} />
                  </View>
                </View>
              );
            })}
          </View>
        </Pressable>
        {actionsRow}
        {menuModal}
      </View>
    );
  }

  // ── Classique (et user Simulation) ───────────────────────────────────────
  return (
    <View style={{
      flexDirection: 'row',
      marginBottom: Spacing.md,
      gap: Spacing.sm,
      alignItems: 'flex-end',
      justifyContent: isUser ? 'flex-end' : 'flex-start',
    }}>
      {!isUser ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexShrink: 0, backgroundColor: botColor }}>
          <MaterialIcons name="smart-toy" size={14} color="#fff" />
        </View>
      ) : null}

      <View style={{ flex: 1, alignItems: isUser ? 'flex-end' : 'flex-start' }}>
        {!isUser ? (
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginBottom: 4, marginLeft: 4, letterSpacing: 0.5, textTransform: 'uppercase' }}>
            {botName}
          </Text>
        ) : null}

        <Pressable
          onLongPress={openMenu}
          delayLongPress={380}
          {...(Platform.OS === 'web' ? { onContextMenu: (e: any) => { e?.preventDefault?.(); openMenu(); } } as any : null)}
          style={{ maxWidth: isUser ? '85%' : '100%', alignSelf: isUser ? 'flex-end' : 'stretch' }}
        >
          <View style={[
            isUser
              ? {
                  borderRadius: Radius.lg,
                  paddingHorizontal: Spacing.md,
                  paddingVertical: Spacing.sm + 2,
                  backgroundColor: userBubbleBg,
                  borderBottomRightRadius: 4,
                }
              : {
                  flex: 1,
                  paddingHorizontal: Spacing.xs,
                },
          ]}>
            {isUser ? (() => {
              const hasRefs = Boolean(message.attachments && message.attachments.length > 0);
              const legacy = !hasRefs ? parseLegacyImageMessage(message.content) : { cleanText: message.content, legacyImages: [] };
              const textToShow = hasRefs ? message.content : legacy.cleanText;
              return (
                <>
                  {hasRefs ? <AttachmentChips items={message.attachments!} variant="bubble" /> : null}
                  {legacy.legacyImages.length > 0 ? <LegacyImageBadges items={legacy.legacyImages} /> : null}
                  {textToShow ? <MarkdownView content={textToShow} variant="user" onWikilinkPress={onWikilinkPress} /> : null}
                </>
              );
            })() : (
              <>
                {message.thinking ? <ThinkingCard text={message.thinking} /> : null}
                <MarkdownView content={stripHistoryMarkers(message.content)} variant="assistant" onWikilinkPress={onWikilinkPress} />
                {message.questionnaire ? (
                  <QuestionnaireCard
                    data={message.questionnaire}
                    answered={questionnaireAnswered}
                    onSubmit={onAnswerQuestionnaire}
                  />
                ) : null}
              </>
            )}
          </View>
        </Pressable>

        {message.toolsUsed && message.toolsUsed.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, marginLeft: 4 }}>
            <MaterialIcons name="bolt" size={12} color={C.accent} />
            <Text style={{ fontSize: FontSize.xs, color: C.accent }}>{message.toolsUsed.join(', ')}</Text>
          </View>
        ) : null}

        {actionsRow}
      </View>

      {isUser ? (
        roleplayMode && personaLook ? (
          <CharAvatar look={personaLook} size={28} />
        ) : (
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexShrink: 0, backgroundColor: userBubbleBg }}>
            <MaterialIcons name="person" size={14} color="#fff" />
          </View>
        )
      ) : null}

      {menuModal}
    </View>
  );
}
