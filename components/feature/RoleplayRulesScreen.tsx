// Écran « Règles de l'IA » (Paramètres ▸ Roleplay) : chaque bloc de
// règles injecté dans le prompt, avec son texte par défaut (code), un texte
// modifiable, un badge « modifié » et « Réinitialiser ». Seules les surcharges
// sont enregistrées (profil synchronisé → roleplay.ruleOverrides).
// Les parties techniques lues par l'application (<<<narr>>>, <<<char:Nom>>>,
// [CHOIX: …], [TEMPS:…], [FIN:…]) sont protégées : si une surcharge les retire,
// l'application rajoute sa consigne de format (voir services/roleplayRules.ts).
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, ScrollView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  PLACEMENT_LABELS,
  ROLEPLAY_RULES,
  RULE_GROUPS,
  completeOverride,
  normalizeRuleOverrides,
  validateRuleOverride,
  type RoleplayRuleDef,
  type RoleplayRuleId,
  type RuleOverrides,
} from '@/services/roleplayRules';
import { estimateTokens, formatLastPrompt, getLastPrompt, subscribeLastPrompt, type LastPrompt } from '@/services/lastPrompt';

interface Props {
  visible: boolean;
  onClose: () => void;
  overrides: RuleOverrides;
  onChange: (next: RuleOverrides) => void;
  onToast?: (message: string, tone?: 'success' | 'error') => void;
}

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

function useLastPrompt(): LastPrompt | null {
  const [p, setP] = useState<LastPrompt | null>(getLastPrompt());
  useEffect(() => subscribeLastPrompt(() => setP(getLastPrompt())), []);
  return p;
}

export function RoleplayRulesScreen({ visible, onClose, overrides, onChange, onToast }: Props) {
  const C = useThemeColors();
  const [openId, setOpenId] = useState<RoleplayRuleId | null>(null);
  const [draft, setDraft] = useState('');
  const [showDefault, setShowDefault] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const lastPrompt = useLastPrompt();
  const modifiedCount = Object.keys(overrides).length;

  const open = (def: RoleplayRuleDef) => {
    if (openId === def.id) { setOpenId(null); return; }
    setOpenId(def.id);
    setDraft(overrides[def.id] ?? def.defaultText);
    setShowDefault(false);
  };

  const save = (id: RoleplayRuleId) => {
    const next = normalizeRuleOverrides({ ...overrides, [id]: draft });
    onChange(next);
    onToast?.(next[id] ? 'Règle enregistrée' : 'Identique au texte par défaut : rien à enregistrer', 'success');
  };

  const reset = (def: RoleplayRuleDef) => {
    const next = { ...overrides };
    delete next[def.id];
    onChange(next);
    setDraft(def.defaultText);
    onToast?.('Règle réinitialisée (texte par défaut)', 'success');
  };

  const pill = (label: string, onPress: () => void, opts: { icon?: keyof typeof MaterialIcons.glyphMap; primary?: boolean; disabled?: boolean } = {}) => (
    <Pressable
      onPress={onPress}
      disabled={opts.disabled}
      style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
        paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1,
        borderColor: opts.primary ? C.primary : C.border,
        backgroundColor: opts.primary ? C.primary : C.bg,
        opacity: opts.disabled ? 0.45 : 1,
      }, pressed && { opacity: 0.8 }]}
    >
      {opts.icon ? <MaterialIcons name={opts.icon} size={14} color={opts.primary ? '#fff' : C.textSecondary} /> : null}
      <Text style={{ fontSize: FontSize.xs, fontWeight: '700', color: opts.primary ? '#fff' : C.textSecondary }}>{label}</Text>
    </Pressable>
  );

  const validation = useMemo(() => (openId ? validateRuleOverride(openId, draft) : null), [openId, draft]);

  const renderRule = (def: RoleplayRuleDef) => {
    const isOpen = openId === def.id;
    const modified = overrides[def.id] !== undefined;
    const dirty = isOpen && draft !== (overrides[def.id] ?? def.defaultText);
    return (
      <View key={def.id} style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: modified ? C.accent + '88' : C.border, overflow: 'hidden' }}>
        <Pressable onPress={() => open(def)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md }, pressed && { opacity: 0.85 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>{def.title}</Text>
              {modified ? (
                <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radius.pill, backgroundColor: C.accent }}>
                  <Text style={{ fontSize: 10, color: '#fff', fontWeight: '800' }}>modifié</Text>
                </View>
              ) : null}
              {def.requirements.length ? <MaterialIcons name="lock" size={13} color={C.textMuted} /> : null}
            </View>
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{PLACEMENT_LABELS[def.placement]}</Text>
          </View>
          <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={22} color={C.textMuted} />
        </Pressable>
        {isOpen ? (
          <View style={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, gap: Spacing.sm }}>
            <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, lineHeight: 18 }}>{def.description}</Text>
            {def.variables.length ? (
              <View style={{ gap: 2 }}>
                <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '700' }}>Balises de ce bloc</Text>
                {def.variables.map((v) => (
                  <Text key={v.name} style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                    <Text style={{ fontFamily: MONO, color: C.textMono }}>{'{' + v.name + '}'}</Text>
                    {' — ' + v.description + (v.required ? ' (ajoutée par l’appli si tu la retires)' : '')}
                  </Text>
                ))}
              </View>
            ) : null}
            {def.requirements.length ? (
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                🔒 Partie technique lue par l’application : {def.requirements.map((r) => r.label).join(', ')}. Si tu la retires, l’application rajoute sa consigne de format.
              </Text>
            ) : null}
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={def.defaultText === '' ? 'Vide par défaut (aucune consigne ajoutée par l’application)' : undefined}
              placeholderTextColor={C.textMuted}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                borderWidth: 1, borderColor: validation?.errors.length ? C.error : C.border, borderRadius: Radius.md,
                paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                color: C.textPrimary, backgroundColor: C.bg, fontSize: FontSize.sm,
                minHeight: 140, maxHeight: 420, textAlignVertical: 'top',
              }}
            />
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{draft.length} caractères · défaut {def.defaultText.length}</Text>
            {validation?.errors.map((e) => (
              <Text key={e} style={{ fontSize: FontSize.xs, color: C.error }}>⛔ {e}</Text>
            ))}
            {validation?.warnings.map((w) => (
              <Text key={w} style={{ fontSize: FontSize.xs, color: '#D97706' }}>⚠️ {w}</Text>
            ))}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
              {pill('Enregistrer', () => save(def.id), { icon: 'save', primary: true, disabled: !dirty || !!validation?.errors.length })}
              {dirty ? pill('Annuler', () => setDraft(overrides[def.id] ?? def.defaultText), { icon: 'undo' }) : null}
              {modified || draft !== def.defaultText ? pill('Réinitialiser', () => reset(def), { icon: 'restart-alt' }) : null}
              {modified ? pill(showDefault ? 'Masquer le défaut' : 'Voir le texte par défaut', () => setShowDefault(!showDefault), { icon: 'visibility' }) : null}
            </View>
            {modified && showDefault ? (
              <Text selectable style={{ fontSize: FontSize.xs, color: C.textSecondary, fontFamily: MONO, backgroundColor: C.bg, borderRadius: Radius.sm, padding: Spacing.sm }}>{def.defaultText}</Text>
            ) : null}
            {modified && overrides[def.id] && completeOverride(def.id, overrides[def.id]!) !== overrides[def.id] ? (
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>L’application complète ta version enregistrée (balise ou consigne technique ajoutée à la fin).</Text>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: C.border }}>
          <MaterialIcons name="rule" size={22} color="#9B59B6" />
          <Text style={{ flex: 1, fontSize: FontSize.lg, color: C.textPrimary, fontWeight: '700' }}>Règles de l’IA</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
            <MaterialIcons name="close" size={24} color={C.textSecondary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md, paddingBottom: 80 }}>
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
            En mode Simulation (roleplay), les consignes de réponse sont vides par défaut (page blanche : seuls tes propres prompts et tes données sont envoyés). Tu peux personnaliser n’importe quel bloc ci-dessous :
            seules tes modifications sont enregistrées (avec ton profil, synchronisé). Un bloc non modifié suit le texte de
            l’application, qui peut s’améliorer d’une version à l’autre. Les balises entre accolades, comme {'{limite}'}, sont
            remplacées par l’application au moment de l’envoi (nom, limite de caractères, scène…) : la liste de chaque bloc est
            indiquée quand tu l’ouvres. Les règles s’appliquent au prochain message envoyé.
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, alignItems: 'center' }}>
            {pill(showPrompt ? 'Masquer le prompt envoyé' : 'Voir le prompt envoyé', () => setShowPrompt(!showPrompt), { icon: 'visibility', primary: true })}
            {modifiedCount > 0
              ? pill(confirmResetAll ? 'Confirmer : tout réinitialiser' : 'Tout réinitialiser (' + modifiedCount + ')', () => {
                  if (!confirmResetAll) { setConfirmResetAll(true); return; }
                  setConfirmResetAll(false);
                  onChange({});
                  if (openId) setDraft(ROLEPLAY_RULES.find((r) => r.id === openId)?.defaultText ?? '');
                  onToast?.('Toutes les règles sont revenues au texte par défaut', 'success');
                }, { icon: 'restart-alt' })
              : null}
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{modifiedCount} bloc(s) modifié(s) sur {ROLEPLAY_RULES.length}</Text>
          </View>

          {showPrompt ? (
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
              {lastPrompt ? (
                <>
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary }}>
                    Dernier envoi : {new Date(lastPrompt.at).toLocaleString()} · {lastPrompt.roleplay ? 'roleplay' : 'chat normal'} · {lastPrompt.messageCount} message(s)
                  </Text>
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary }}>
                    Système : {lastPrompt.system.length} car. (≈ {estimateTokens(lastPrompt.system.length)} jetons) · Dernier message : {lastPrompt.last.length} car. (≈ {estimateTokens(lastPrompt.last.length)} jetons) · Requête entière, historique compris : {lastPrompt.totalChars} car. (≈ {estimateTokens(lastPrompt.totalChars)} jetons)
                  </Text>
                  {pill('Copier', async () => {
                    try { await Clipboard.setStringAsync(formatLastPrompt(lastPrompt)); onToast?.('Prompt copié', 'success'); }
                    catch (e: any) { onToast?.(e?.message ?? 'Copie impossible', 'error'); }
                  }, { icon: 'content-copy' })}
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '700' }}>Système</Text>
                  <ScrollView style={{ maxHeight: 360, backgroundColor: C.bg, borderRadius: Radius.sm }} nestedScrollEnabled>
                    <Text selectable style={{ fontSize: 11, color: C.textPrimary, fontFamily: MONO, padding: Spacing.sm }}>{lastPrompt.system}</Text>
                  </ScrollView>
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '700' }}>Dernier message</Text>
                  <ScrollView style={{ maxHeight: 360, backgroundColor: C.bg, borderRadius: Radius.sm }} nestedScrollEnabled>
                    <Text selectable style={{ fontSize: 11, color: C.textPrimary, fontFamily: MONO, padding: Spacing.sm }}>{lastPrompt.last}</Text>
                  </ScrollView>
                  <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>Gardé en mémoire seulement (perdu en fermant l’application). Estimation ≈ 4 caractères par jeton.</Text>
                </>
              ) : (
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>Aucun message envoyé depuis l’ouverture de l’application. Envoie un message (roleplay ou chat), puis reviens ici.</Text>
              )}
            </View>
          ) : null}

          {RULE_GROUPS.map((g) => {
            const rules = ROLEPLAY_RULES.filter((r) => r.group === g.id);
            if (!rules.length) return null;
            return (
              <View key={g.id} style={{ gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>{g.label}</Text>
                {rules.map(renderRule)}
              </View>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
