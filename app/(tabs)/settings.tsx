import { LocalAISettings } from '@/components/feature/LocalAISettings';
// Theme fix: createStyles(C) pattern — styles are generated inside the component
// using the reactive color object from useThemeColors(), NOT static StyleSheet.create() at module level.
//
// Settings is split into top-level sections
// (Paramètres généraux / Apparence / Config IA / Instructions IA / Mémoire IA / Roleplay / Compte / À propos).
// Paramètres généraux = langue de l'appli + groupe « Interface » (actions de l'interface : défilement…) ;
// Apparence = thème et couleurs.
// Config IA = authentification de l'IA (clé, modèle, IA locale) ;
// Instructions IA = comportement (température, prompt système…) ;
// Compte = session, synchronisation et gestion des données.
// Keep new settings inside these sections, or add a new section rather than a flat list.
import React, { useState, useEffect, useMemo } from 'react';
import { secretStorageKind } from '@/services/secretStore';
import { View, Text, ScrollView, Pressable, Linking, TextInput, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useBot } from '@/hooks/useBot';
import { ThemedInput, SliderRow, IconButton, Toggle } from '@/components';
import { Spacing, Radius, FontSize, FontWeight, normalizeHex, buildThemeColors } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import { LLM_MODELS, WEB_SEARCH_ENGINES, APP_LANGUAGES } from '@/constants/config';
import { AIProviderSwitch } from '@/components/feature/AIProviderSwitch';
import { normalizeGeminiModel } from '@/services/aiProvider';
import {
  listLocalModels, isOllamaModel, ollamaModelName, pingOllamaModel,
  OLLAMA_PROVIDER, type LocalModel,
} from '@/services/ollamaService';
import { useAlert, useAuth } from '@/template';
import { useTheme, type ResolvedTheme } from '@/contexts/ThemeContext';
import { useLanguage, type LangCode } from '@/contexts/LanguageContext';
import { checkForUpdate, type UpdateCheckResult } from '@/services/updateService';
import { collectDiagnostics } from '@/services/diagnostics';
import * as Clipboard from 'expo-clipboard';
import { normalizeBannedPhrases } from '@/services/roleplayRepetition';
import { useDesktopUpdates } from '@/hooks/useDesktopUpdates';
import { ReleaseNotesCard } from '@/components/feature/ReleaseNotesCard';
import { WritingGuidesCard } from '@/components/feature/WritingGuidesCard';
import { RoleplayRulesScreen } from '@/components/feature/RoleplayRulesScreen';
import { RoleplayReportsCard } from '@/components/feature/RoleplayReportsCard';
import { removeRoleplayReport } from '@/services/roleplayReports';
import { ROLEPLAY_RULES } from '@/services/roleplayRules';
import {
  useProfile,
  type AiMemoryItem,
  getRoleplaySettings,
  getGeneralSettings,
  ROLEPLAY_CHAR_BOUNDS,
  DEFAULT_ROLEPLAY_SETTINGS,
} from '@/contexts/ProfileContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useAppData } from '@/contexts/AppDataContext';
import { buildExportBundle, downloadJson, parseImportBundle } from '@/services/exportService';
import { useToast } from '@/contexts/ToastContext';
import * as DocumentPicker from 'expo-document-picker';

type SettingsSection = 'general' | 'ui' | 'aiConfig' | 'aiInstructions' | 'aiMemory' | 'roleplay' | 'account' | 'about';

const SETTINGS_SECTIONS: { id: SettingsSection; label: string; icon: string }[] = [
  { id: 'general', label: 'Paramètres généraux', icon: 'tune' },
  { id: 'ui', label: 'Apparence', icon: 'palette' },
  { id: 'aiConfig', label: 'Config IA', icon: 'key' },
  { id: 'aiInstructions', label: 'Instructions IA', icon: 'psychology' },
  { id: 'aiMemory', label: 'Mémoire IA', icon: 'auto-stories' },
  { id: 'roleplay', label: 'Roleplay', icon: 'theater-comedy' },
  { id: 'account', label: 'Compte', icon: 'person' },
  { id: 'about', label: 'À propos', icon: 'info' },
];


const MEMORY_CATEGORIES: { id: AiMemoryItem['category']; label: string; icon: string; color: string; desc: string }[] = [
  { id: 'preference', label: 'Préférence', icon: 'tune', color: '#3D7EFF', desc: 'Style, ton, format préféré' },
  { id: 'fact', label: 'Fait', icon: 'info', color: '#00CC6A', desc: 'Information sur vous' },
  { id: 'goal', label: 'Objectif', icon: 'flag', color: '#FFB800', desc: 'Vos buts et ambitions' },
  { id: 'context', label: 'Contexte', icon: 'work', color: '#FF6B35', desc: 'Contexte professionnel' },
  { id: 'constraint', label: 'Contrainte', icon: 'block', color: '#FF4455', desc: 'Limites à respecter' },
];

function ColorRow({
  label, hint, value, isCustom, onChange,
}: {
  label: string;
  hint: string;
  value: string;
  isCustom: boolean;
  onChange: (hex: string | undefined) => void;
}) {
  const C = useThemeColors();
  const [draft, setDraft] = useState(value);

  useEffect(() => { setDraft(value); }, [value]);

  const commit = (raw: string) => {
    const next = normalizeHex(raw, value);
    setDraft(next);
    onChange(next);
  };

  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
      backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1,
      borderColor: isCustom ? C.primary + '66' : C.border, padding: Spacing.sm + 2,
    }}>
      <View style={{
        width: 36, height: 36, borderRadius: Radius.sm,
        backgroundColor: normalizeHex(draft, value),
        borderWidth: 1, borderColor: C.border, overflow: 'hidden',
        alignItems: 'center', justifyContent: 'center',
      }}>
        {Platform.OS === 'web'
          ? React.createElement('input', {
              type: 'color',
              value: normalizeHex(draft, '#000000'),
              onChange: (e: any) => commit(e?.target?.value ?? draft),
              style: {
                width: '140%', height: '140%', border: 'none', padding: 0,
                background: 'transparent', cursor: 'pointer',
              },
            })
          : (
            <Pressable
              onPress={() => {
                // Mobile: cycle a small preset if user clears via long hex edit — hex TextInput remains primary
              }}
              style={{ width: '100%', height: '100%' }}
            />
          )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '600' }}>{label}</Text>
        <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{hint}</Text>
      </View>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onBlur={() => commit(draft)}
        onSubmitEditing={() => commit(draft)}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="#000000"
        placeholderTextColor={C.textMuted}
        style={{
          minWidth: 92, maxWidth: 110, paddingHorizontal: 8, paddingVertical: 6,
          borderRadius: Radius.sm, borderWidth: 1, borderColor: C.border,
          backgroundColor: C.bg, color: C.textMono, fontFamily: 'monospace',
          fontSize: FontSize.sm,
        }}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { bot, updateBot, updateLLMConfig, updateAgentToolConfig, resetBot, hydrateFromCloud: hydrateBotFromHook } = useBot();
  const { showAlert } = useAlert();
  const { mode, resolvedMode, toggleTheme, setTheme, customPalette, setCustomColor, resetCustomPalette } = useTheme();
  const { lang, setLang, t } = useLanguage();
  const C = useThemeColors();
  const { profile, updateProfile, addMemory, updateMemory, removeMemory, hydrateFromCloud: hydrateProfile } = useProfile();
  const roleplay = getRoleplaySettings(profile);
  const general = getGeneralSettings(profile);
  const [draftUserChars, setDraftUserChars] = useState(String(roleplay.maxUserChars));
  const [draftBotChars, setDraftBotChars] = useState(String(roleplay.maxBotChars));
  const [draftBanned, setDraftBanned] = useState(roleplay.bannedPhrases.join('\n'));

  useEffect(() => {
    const r = getRoleplaySettings(profile);
    setDraftUserChars(String(r.maxUserChars));
    setDraftBotChars(String(r.maxBotChars));
    setDraftBanned(r.bannedPhrases.join('\n'));
  }, [profile.roleplay?.maxUserChars, profile.roleplay?.maxBotChars, profile.roleplay?.bannedPhrases]);
  const { workspaces, hydrateFromCloud: hydrateWorkspaces } = useWorkspace();
  const { isSyncing, lastSyncAt, syncError, retrySync, reloadFromCloud } = useAppData();
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState<SettingsSection>('general');
  const params = useLocalSearchParams<{ section?: string }>();
  useEffect(() => {
    if (params.section === 'aiConfig') setSection('aiConfig');
  }, [params.section]);
  const [showRulesScreen, setShowRulesScreen] = useState(false);
  const [showModels, setShowModels] = useState(false);
  const [apiKeyVisible, setApiKeyVisible] = useState(false);

  // Couleurs personnalisées : chaque thème (sombre / clair) possède sa
  // propre palette. Par défaut on édite le thème actuellement affiché ;
  // l'utilisatrice peut viser l'autre via les sous-onglets.
  const [editTheme, setEditTheme] = useState<ResolvedTheme | null>(null);
  const paletteTarget: ResolvedTheme = editTheme ?? resolvedMode;
  const targetColors = useMemo(
    () => buildThemeColors(paletteTarget, customPalette[paletteTarget]),
    [paletteTarget, customPalette],
  );

  // Mémoire IA (section dédiée)
  const [showAddMemory, setShowAddMemory] = useState(false);
  const [memContent, setMemContent] = useState('');
  const [memCategory, setMemCategory] = useState<AiMemoryItem['category']>('preference');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editMemContent, setEditMemContent] = useState('');

  // Test immédiat de la clé API (appel réel au fournisseur du modèle choisi)
  const [keyTest, setKeyTest] = useState<{ state: 'testing' | 'ok' | 'error'; message: string } | null>(null);
  const testApiKey = async () => {
    const key = (bot.apiKey ?? '').trim();
    const model = normalizeGeminiModel(bot.llmConfig.model) || 'claude-sonnet-5';
    // Modèle local : pas de clé — on vérifie qu'Ollama répond avec ce modèle.
    if (isOllamaModel(model)) {
      setKeyTest({ state: 'testing', message: 'Test du modèle local…' });
      const r = await pingOllamaModel(ollamaModelName(model));
      setKeyTest({ state: r.ok ? 'ok' : 'error', message: r.message });
      return;
    }
    if (key.length < 10) {
      showToast('Colle d’abord une clé API', { tone: 'error' });
      return;
    }
    setKeyTest({ state: 'testing', message: 'Test en cours…' });
    try {
      let res: Response;
      if (model.startsWith('gemini')) {
        // Deux formats de clés AI Studio existent : AIza… (ancien) et AQ.…
        // (nouveau). On ne rejette que ce qui n'est clairement ni l'un ni l'autre.
        if (!/^(AIza|AQ\.)/.test(key)) {
          setKeyTest({ state: 'error', message: 'Ce n’est pas une clé AI Studio : une clé Gemini commence par « AIza… » ou « AQ.… ». Copie la valeur complète depuis aistudio.google.com ▸ Obtenir une clé API.' });
          return;
        }
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Dis: ok' }] }], generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: 'minimal' } } }),
        });
      } else {
        res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({ model: 'claude-haiku-4-5', max_tokens: 8, messages: [{ role: 'user', content: 'Dis: ok' }] }),
        });
      }
      const body: any = await res.json().catch(() => ({}));
      if (res.ok) setKeyTest({ state: 'ok', message: `Clé valide et utilisable avec ${model} ✓` });
      else setKeyTest({ state: 'error', message: `Échec (${res.status}) : ${body?.error?.message ?? 'inconnue'}` });
    } catch (e: any) {
      setKeyTest({ state: 'error', message: e?.message ?? 'Réseau indisponible' });
    }
  };

  // Persisted on the web_search agent tool config so it survives reloads
  // and cloud sync, instead of living only in local component state.
  const webSearchTool = bot.agentTools.find(tool => tool.id === 'web_search');
  const selectedSearchEngine = webSearchTool?.config?.engine ?? 'google';
  const setSelectedSearchEngine = (engine: string) => updateAgentToolConfig('web_search', { ...webSearchTool?.config, engine });

  const appVersion = Constants.expoConfig?.version ?? '1.1.0';
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const desktopUpdates = useDesktopUpdates();

  const runUpdateCheck = async () => {
    if (desktopUpdates.isDesktop) {
      await desktopUpdates.checkForUpdates();
      return;
    }
    setCheckingUpdate(true);
    const result = await checkForUpdate(appVersion);
    setCheckingUpdate(false);
    setUpdateCheck(result);
  };

  // Silent check on mount — no popup if nothing's new or the check fails
  // (e.g. repo not public yet, offline). The button below is for an
  // explicit, visible check.
  useEffect(() => {
    runUpdateCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modèles locaux (Ollama sur ce PC) : découverts à l'ouverture des Paramètres.
  // null = Ollama injoignable depuis cette page (site web, mobile, Ollama éteint).
  const [localModels, setLocalModels] = useState<LocalModel[] | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void listLocalModels().then(list => { if (alive) setLocalModels(list); });
    return () => { alive = false; };
  }, []);

  const currentModelId = normalizeGeminiModel(bot.llmConfig.model);
  const selectedModel = LLM_MODELS.find(m => m.id === currentModelId)
    ?? localModels?.find(m => m.id === currentModelId)
    ?? (isOllamaModel(currentModelId)
      ? { id: currentModelId, label: ollamaModelName(currentModelId), provider: OLLAMA_PROVIDER, tokens: 16384 }
      : LLM_MODELS[0]);
  const usingLocalModel = isOllamaModel(currentModelId);

  // Journal des nouveautés : dès qu'une mise à jour est détectée (desktop
  // disponible/téléchargée ou web plus récente), on affiche les notes sous le
  // détecteur — toutes les versions entre l'installée et la dernière.
  const notesLatestVersion = desktopUpdates.isDesktop
    ? (['available', 'downloading', 'ready'].includes(desktopUpdates.stage) ? desktopUpdates.latestVersion : null)
    : (updateCheck?.available ? updateCheck.latestVersion : null);
  const notesCurrentVersion = desktopUpdates.isDesktop ? (desktopUpdates.currentVersion ?? appVersion) : appVersion;

  const desktopStatusLabel = (): string => {
    switch (desktopUpdates.stage) {
      case 'checking': return 'Vérification…';
      case 'available': return desktopUpdates.latestVersion ? `Version ${desktopUpdates.latestVersion} disponible` : 'Mise à jour disponible';
      case 'downloading': return 'Téléchargement…';
      case 'ready': return 'Prête à installer';
      case 'error': return 'Échec de la vérification';
      case 'up-to-date': return 'À jour ✓';
      default: return 'Non vérifié';
    }
  };

  const providerColor: Record<string, string> = {
    OpenAI: '#10A37F',
    Anthropic: '#D97706',
    Google: '#4285F4',
    'Meta / Local': '#3b5998',
    'Mistral AI': '#FF6B35',
    [OLLAMA_PROVIDER]: '#00CC6A',
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: FontSize.xl, color: C.textPrimary, fontWeight: FontWeight.bold }}>{t('settings')}</Text>
            <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, marginBottom: Spacing.sm }}>Langue, interface, apparence, IA et configuration avancée</Text>
          </View>
          {/* Le compte est une section à part entière ci-dessous (onglet Compte) */}
        </View>
        {/* Diagnostic : rapport compact à coller à l'agent — fini les devinettes */}
        <Pressable
          onPress={async () => {
            try {
              const report = await collectDiagnostics('rapport demandé depuis les paramètres');
              await Clipboard.setStringAsync(report);
              showToast('Diagnostic copié — colle-le dans la conversation avec l’agent', { tone: 'success' });
            } catch (e: any) {
              showToast(e?.message ?? 'Copie impossible', { tone: 'error' });
            }
          }}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: Spacing.md, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCardAlt, marginTop: Spacing.xs }, pressed && { opacity: 0.75 }]}
          accessibilityLabel="Copier le diagnostic de l'application"
        >
          <MaterialIcons name="troubleshoot" size={15} color={C.textSecondary} />
          <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '700' }}>Copier le diagnostic (en cas de bug)</Text>
        </Pressable>
      </View>

      {/* ── Section tabs ─────────────────────────────────────────────── */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.md, gap: Spacing.sm, marginBottom: Spacing.sm, justifyContent: 'center' }}>
        {SETTINGS_SECTIONS.map(s => (
          <Pressable
            key={s.id}
            onPress={() => setSection(s.id)}
            accessibilityRole="button"
            accessibilityLabel={s.label}
            // @ts-expect-error web title
            title={s.label}
            style={({ pressed }) => [{
              width: 52, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.sm,
              borderRadius: Radius.md, borderWidth: 1,
              borderColor: section === s.id ? C.accent : C.border,
              backgroundColor: section === s.id ? C.accentGlow : C.bgCard,
              opacity: pressed ? 0.8 : 1,
            }]}
          >
            <MaterialIcons name={s.icon as any} size={22} color={section === s.id ? C.accent : C.textMuted} />
          </Pressable>
        ))}
      </View>
      <Text style={{ textAlign: 'center', fontSize: FontSize.xs, color: C.textMuted, marginBottom: Spacing.sm }}>
        {SETTINGS_SECTIONS.find(s => s.id === section)?.label}
      </Text>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: Spacing.md, paddingTop: 0, gap: Spacing.lg, paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
      >
        {section === 'general' ? (
          <>
            {/* ── Interface Language ─────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                {t('interfaceLanguage')}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                  {APP_LANGUAGES.map(l => (
                    <Pressable
                      key={l.code}
                      onPress={() => setLang(l.code as LangCode)}
                      style={{
                        paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                        borderRadius: Radius.pill, borderWidth: 1,
                        borderColor: lang === l.code ? C.primaryLight : C.border,
                        backgroundColor: lang === l.code ? C.primary : C.bgCardAlt,
                        flexDirection: 'row', alignItems: 'center', gap: 6,
                      }}
                    >
                      <Text style={{ fontSize: 16 }}>{l.flag}</Text>
                      <Text style={{ fontSize: FontSize.sm, color: lang === l.code ? '#fff' : C.textSecondary, fontWeight: '600' }}>{l.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>

            {/* ── Interface : actions de l'interface (d'autres réglages viendront ici) ── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Interface
              </Text>
              {([
                {
                  key: 'autoScroll' as const,
                  label: 'Défilement automatique pendant les réponses de l’IA',
                  hint: general.autoScroll
                    ? 'Le chat suit le texte de l’IA pendant qu’il s’écrit et descend à chaque nouvelle réponse.'
                    : 'L’écran reste là où tu lis (pas de spoiler en roleplay). Un bouton « ↓ Nouveau message » permet de descendre quand tu veux.',
                },
                {
                  key: 'scrollOnSend' as const,
                  label: 'Descendre en bas à l’envoi de mon message',
                  hint: 'Après l’envoi, le chat affiche ton message en bas de l’écran.',
                },
              ]).map(row => (
                <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>{row.label}</Text>
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }}>{row.hint}</Text>
                  </View>
                  <Toggle
                    value={general[row.key]}
                    onToggle={() => updateProfile({ general: { ...general, [row.key]: !general[row.key] } })}
                  />
                </View>
              ))}
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                S’applique au chat normal comme au roleplay. Réglages enregistrés avec ton profil (synchronisés entre tes appareils).
              </Text>
            </View>
          </>
        ) : null}

        {section === 'ui' ? (
          <>
            {/* ── Theme ──────────────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                {t('appearance')}
              </Text>

              <Pressable
                onPress={toggleTheme}
                style={({ pressed }) => [{
                  flexDirection: 'row' as const, alignItems: 'center' as const, gap: Spacing.md,
                  backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1,
                  borderColor: C.border, padding: Spacing.md,
                }, pressed && { opacity: 0.8 }]}
              >
                <View style={{ width: 44, height: 44, borderRadius: Radius.sm, backgroundColor: resolvedMode === 'dark' ? '#1E2535' : '#E8ECF8', alignItems: 'center', justifyContent: 'center' }}>
                  <MaterialIcons name={resolvedMode === 'dark' ? 'dark-mode' : 'light-mode'} size={22} color={resolvedMode === 'dark' ? '#A0CFFF' : '#D97706'} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                    {mode === 'system'
                      ? `Thème système · ${resolvedMode === 'dark' ? 'sombre' : 'clair'}`
                      : resolvedMode === 'dark' ? 'Thème sombre' : 'Thème clair'}
                  </Text>
                  <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }}>
                    {mode === 'system'
                      ? 'Suit le réglage de votre appareil — appuyez pour forcer un thème.'
                      : `Appuyez pour basculer vers le thème ${resolvedMode === 'dark' ? 'clair' : 'sombre'}`}
                  </Text>
                </View>
                <View style={{
                  width: 52, height: 28, borderRadius: 14,
                  backgroundColor: resolvedMode === 'dark' ? '#1E2535' : '#D97706',
                  borderWidth: 1, borderColor: C.border, justifyContent: 'center', paddingHorizontal: 3,
                }}>
                  <View style={{
                    width: 22, height: 22, borderRadius: 11,
                    backgroundColor: resolvedMode === 'dark' ? '#A0CFFF' : '#fff',
                    alignItems: 'center', justifyContent: 'center',
                    alignSelf: resolvedMode === 'dark' ? 'flex-start' : 'flex-end',
                  }}>
                    <MaterialIcons name={resolvedMode === 'dark' ? 'dark-mode' : 'light-mode'} size={12} color={resolvedMode === 'dark' ? '#0A0C10' : '#D97706'} />
                  </View>
                </View>
              </Pressable>

              <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                {([
                  ['dark', '#0A0C10', '#3D7EFF', 'Sombre', 'dark-mode'],
                  ['light', '#F4F6FB', '#2563EB', 'Clair', 'light-mode'],
                  ['system', '#EDF0F7', '#4B5A78', 'Système', 'brightness-auto'],
                ] as const).map(([m, bg, acc, label, icon]) => (
                  <Pressable
                    key={m}
                    onPress={() => m !== mode && setTheme(m)}
                    style={[{
                      flex: 1, borderRadius: Radius.md, padding: Spacing.md, gap: 6,
                      flexDirection: 'row' as const, alignItems: 'center' as const,
                      backgroundColor: bg,
                      borderWidth: 2, borderColor: mode === m ? acc : 'transparent',
                    }]}
                  >
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: acc }} />
                    <Text style={{ fontSize: FontSize.sm, fontWeight: '600', flex: 1, color: m === 'dark' ? '#F0F4FF' : '#111827' }}>{label}</Text>
                    {mode === m
                      ? <MaterialIcons name="check-circle" size={14} color={acc} />
                      : <MaterialIcons name={icon} size={14} color={m === 'dark' ? '#8899BB' : '#4B5A78'} />}
                  </Pressable>
                ))}
              </View>

              <View style={{ height: 1, backgroundColor: C.border, marginVertical: Spacing.xs }} />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                  <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>Couleurs personnalisées</Text>
                  <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }}>
                    Texte, boutons, bordures et fond — mémorisés séparément pour le thème sombre et le thème clair. Le contraste s’adapte à la luminance du fond.
                  </Text>
                </View>
                <Pressable
                  onPress={() => resetCustomPalette(paletteTarget)}
                  hitSlop={8}
                  style={({ pressed }) => [{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCardAlt }, pressed && { opacity: 0.75 }]}
                >
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '600' }}>
                    Réinitialiser ({paletteTarget === 'dark' ? 'sombre' : 'clair'})
                  </Text>
                </Pressable>
              </View>

              {/* Palette visée : sombre ou clair, indépendamment du thème affiché */}
              <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
                {([['dark', 'Personnaliser : sombre'], ['light', 'Personnaliser : clair']] as const).map(([m, label]) => (
                  <Pressable
                    key={m}
                    onPress={() => setEditTheme(m)}
                    style={[{
                      flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: Radius.md,
                      borderWidth: 1, borderColor: paletteTarget === m ? C.primary : C.border,
                      backgroundColor: paletteTarget === m ? C.primary + '18' : C.bgCardAlt,
                    }, paletteTarget === m && { borderWidth: 2 }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: paletteTarget === m }}
                  >
                    <Text style={{ fontSize: FontSize.xs, color: paletteTarget === m ? C.primary : C.textSecondary, fontWeight: '700' }}>{label}</Text>
                  </Pressable>
                ))}
              </View>

              {([
                { key: 'bg' as const, label: 'Fond', hint: 'Arrière-plan principal', live: targetColors.bg },
                { key: 'bgCard' as const, label: 'Surfaces', hint: 'Cartes et panneaux', live: targetColors.bgCard },
                { key: 'textPrimary' as const, label: 'Texte', hint: 'Police principale', live: targetColors.textPrimary },
                { key: 'primary' as const, label: 'Boutons', hint: 'Actions primaires', live: targetColors.primary },
                { key: 'accent' as const, label: 'Accent', hint: 'Badges et toggles', live: targetColors.accent },
                { key: 'border' as const, label: 'Bordures', hint: 'Contours et séparateurs', live: targetColors.border },
              ]).map(row => (
                <ColorRow
                  key={row.key}
                  label={row.label}
                  hint={row.hint}
                  value={customPalette[paletteTarget][row.key] ?? row.live}
                  isCustom={Boolean(customPalette[paletteTarget][row.key])}
                  onChange={hex => setCustomColor(row.key, hex, paletteTarget)}
                />
              ))}
            </View>

          </>
        ) : null}

        {section === 'aiConfig' ? (
          <>
            <AIProviderSwitch />

            {/* ── API Key ────────────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Clé API
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <ThemedInput
                  value={bot.apiKey}
                  onChangeText={v => updateBot({ apiKey: v })}
                  placeholder={(bot.llmConfig.model || '').startsWith('gemini') ? 'Clé Gemini : AIza… ou AQ.…' : 'sk-... (OpenAI, Anthropic, etc.)'}
                  secureTextEntry={!apiKeyVisible}
                  mono
                  style={{ flex: 1 }}
                />
                <IconButton
                  icon={apiKeyVisible ? 'visibility-off' : 'visibility'}
                  label={apiKeyVisible ? 'Masquer la clé API' : 'Afficher la clé API'}
                  onPress={() => setApiKeyVisible(v => !v)}
                  backgroundColor={C.bgCardAlt}
                />
                <IconButton
                  icon={keyTest?.state === 'testing' ? 'hourglass-empty' : 'play-circle'}
                  label="Tester la clé"
                  onPress={() => void testApiKey()}
                  backgroundColor={C.bgCardAlt}
                />
              </View>
              {keyTest ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: keyTest.state === 'ok' ? C.accentGlow : C.error + '15', borderRadius: Radius.sm, padding: Spacing.sm, borderWidth: 1, borderColor: keyTest.state === 'ok' ? C.accent + '33' : C.error + '33' }}>
                  <MaterialIcons name={keyTest.state === 'ok' ? 'check-circle' : keyTest.state === 'testing' ? 'hourglass-empty' : 'error-outline'} size={14} color={keyTest.state === 'ok' ? C.accent : keyTest.state === 'testing' ? C.textMuted : C.error} />
                  <Text style={{ fontSize: FontSize.xs, color: keyTest.state === 'ok' ? C.accent : keyTest.state === 'testing' ? C.textMuted : C.error, flex: 1 }}>{keyTest.message}</Text>
                </View>
              ) : null}
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                {secretStorageKind() === 'session'
                  ? '🔒 Navigateur : la clé reste sur cet onglet seulement (effacée à la fermeture), jamais envoyée au cloud.'
                  : '🔒 La clé est gardée chiffrée sur cet appareil, jamais synchronisée dans le cloud.'}
              </Text>
              {usingLocalModel ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: C.accentGlow, borderRadius: Radius.sm, padding: Spacing.sm, borderWidth: 1, borderColor: C.accent + '33' }}>
                  <MaterialIcons name="computer" size={14} color={C.accent} />
                  <Text style={{ fontSize: FontSize.xs, color: C.accent, flex: 1 }}>
                    Modèle local : tout tourne sur ton PC via Ollama — aucune clé, aucun quota. Fonctionne dans l’appli desktop (le site web n’a pas accès à ton PC). Utilise « Tester » pour vérifier qu’il répond.
                  </Text>
                </View>
              ) : !bot.apiKey ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: C.warning + '15', borderRadius: Radius.sm, padding: Spacing.sm, borderWidth: 1, borderColor: C.warning + '33' }}>
                  <MaterialIcons name="info-outline" size={14} color={C.warning} />
                  <Text style={{ fontSize: FontSize.xs, color: C.warning, flex: 1 }}>
                    {(bot.llmConfig.model || '').startsWith('gemini')
                      ? 'Pour Gemini (gratuit) : crée ta clé sur aistudio.google.com — aucune carte bancaire requise.'
                      : 'Sans clé : c’est la clé du projet qui est utilisée (crédits partagés, limités).'}
                  </Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: C.accentGlow, borderRadius: Radius.sm, padding: Spacing.sm, borderWidth: 1, borderColor: C.accent + '33' }}>
                  <MaterialIcons name="check-circle" size={14} color={C.accent} />
                  <Text style={{ fontSize: FontSize.xs, color: C.accent, flex: 1 }}>
                    {(bot.llmConfig.model || '').startsWith('gemini')
                      ? 'Ta clé Google AI Studio est utilisée pour Gemini (gratuit, limites quotidiennes). Utilise le bouton Tester pour vérifier.'
                      : 'Ta clé personnelle est utilisée en priorité : paiement à l’usage, indépendant des crédits du projet. Clé Anthropic : console.anthropic.com ▸ API Keys (recharge à partir de 5&nbsp;$).'}
                  </Text>
                </View>
              )}
            </View>

            <LocalAISettings value={bot.llmConfig.localAI} onChange={localAI => updateLLMConfig({ localAI })} />
            <Pressable
              onPress={() => router.push('/local-ai')}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: C.accentGlow, borderRadius: Radius.md, borderWidth: 1, borderColor: C.accent + '44', padding: Spacing.md }, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir le Studio IA locale"
            >
              <MaterialIcons name="auto-fix-high" size={18} color={C.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: FontSize.body, color: C.accent, fontWeight: '700' }}>Studio IA locale</Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textSecondary }}>Gérez vos modèles : télécharger, supprimer, créer votre assistant personnalisé</Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={C.accent} />
            </Pressable>

            {/* ── Model Selector ─────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Modèle LLM
              </Text>
              {bot.llmConfig.localAI?.enabled ? (
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                  Choisis ici le modèle Gemini à utiliser. L’IA locale reste active tant que tu ne cliques pas sur « Gemini » en haut de cette page.
                </Text>
              ) : null}
              <Pressable
                onPress={() => setShowModels(v => !v)}
                style={({ pressed }) => [{
                  flexDirection: 'row' as const, alignItems: 'center' as const, gap: Spacing.md,
                  backgroundColor: C.bgCardAlt, borderRadius: Radius.md,
                  borderWidth: 1, borderColor: C.border, padding: Spacing.md,
                }, pressed && { opacity: 0.8 }]}
              >
                <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.sm, backgroundColor: (providerColor[selectedModel.provider] || C.primary) + '22' }}>
                  <Text style={{ fontSize: FontSize.xs, fontWeight: '700', letterSpacing: 0.5, color: providerColor[selectedModel.provider] || C.primary }}>
                    {selectedModel.provider}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>{selectedModel.label}</Text>
                  <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2, fontFamily: 'monospace' }}>{selectedModel.tokens.toLocaleString('fr-FR')} tokens max</Text>
                </View>
                <MaterialIcons name={showModels ? 'expand-less' : 'expand-more'} size={22} color={C.textSecondary} />
              </Pressable>

              {showModels ? (
                <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, overflow: 'hidden' }}>
                  {LLM_MODELS.map(model => (
                    <Pressable
                      key={model.id}
                      onPress={() => { updateLLMConfig({ model: model.id }); setShowModels(false); }}
                      style={({ pressed }) => [{
                        flexDirection: 'row' as const, alignItems: 'center' as const, padding: Spacing.md,
                        borderBottomWidth: 1, borderBottomColor: C.border,
                        backgroundColor: model.id === currentModelId ? C.accentGlow : 'transparent',
                      }, pressed && { opacity: 0.75 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: FontSize.body, color: model.id === currentModelId ? C.accent : C.textPrimary, fontWeight: '500' }}>
                          {model.label}
                        </Text>
                        <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }}>{model.provider}</Text>
                      </View>
                      {model.id === currentModelId ? <MaterialIcons name="check" size={18} color={C.accent} /> : null}
                    </Pressable>
                  ))}

                  {/* Modèles locaux découverts via Ollama */}
                  <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md, paddingBottom: Spacing.xs, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="computer" size={13} color={providerColor[OLLAMA_PROVIDER]} />
                    <Text style={{ fontSize: FontSize.xs, color: providerColor[OLLAMA_PROVIDER], fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                      Sur ce PC · sans quota
                    </Text>
                  </View>
                  {localModels === undefined ? (
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted, paddingHorizontal: Spacing.md, paddingBottom: Spacing.md }}>Recherche d’Ollama…</Text>
                  ) : localModels === null ? (
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted, paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, lineHeight: 17 }}>
                      Ollama n’est pas joignable d’ici. Sur desktop, les modèles locaux s’utilisent directement. Pour une IA locale depuis le mobile : configure « IA locale / xAI » ci-dessous avec l’adresse du PC sur ton Wi-Fi (ex. http://192.168.1.20:11434, Ollama lancé avec OLLAMA_HOST=0.0.0.0).
                    </Text>
                  ) : localModels.length === 0 ? (
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted, paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, lineHeight: 17 }}>
                      Ollama est lancé mais aucun modèle local n’est installé (ex. : ollama pull qwen2.5:7b).
                    </Text>
                  ) : (
                    localModels.map(model => (
                      <Pressable
                        key={model.id}
                        onPress={() => { updateLLMConfig({ model: model.id }); setShowModels(false); }}
                        style={({ pressed }) => [{
                          flexDirection: 'row' as const, alignItems: 'center' as const, padding: Spacing.md,
                          borderTopWidth: 1, borderTopColor: C.border,
                          backgroundColor: model.id === bot.llmConfig.model ? C.accentGlow : 'transparent',
                        }, pressed && { opacity: 0.75 }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: FontSize.body, color: model.id === bot.llmConfig.model ? C.accent : C.textPrimary, fontWeight: '500' }}>
                            {model.label}
                          </Text>
                          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }}>{OLLAMA_PROVIDER} · {model.sizeGb} Go</Text>
                        </View>
                        {model.id === bot.llmConfig.model ? <MaterialIcons name="check" size={18} color={C.accent} /> : null}
                      </Pressable>
                    ))
                  )}
                </View>
              ) : null}
            </View>

            {/* ── Couleur de l'avatar (identité du bot, déplacée ici) ── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Couleur de l’avatar
              </Text>
              <View style={{ flexDirection: 'row', gap: Spacing.md, flexWrap: 'wrap' }}>
                {['#3D7EFF', '#00CC6A', '#FF6B35', '#9B59B6', '#FFB800', '#FF4455'].map(c => (
                  <Pressable
                    key={c}
                    onPress={() => updateBot({ avatarColor: c })}
                    style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, borderWidth: bot.avatarColor === c ? 3 : 0, borderColor: '#fff' }}
                  />
                ))}
              </View>
            </View>
          </>
        ) : null}

        {section === 'aiInstructions' ? (
          <>
            {/* ── Generation Params ──────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Paramètres de génération
              </Text>
              {!bot.llmConfig.localAI?.enabled && (bot.llmConfig.model || '').startsWith('gemini') ? (
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                  Les modèles Gemini actuels n’utilisent plus la température ni le Top P. Ces réglages restent enregistrés et s’appliquent à ton IA locale.
                </Text>
              ) : null}

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.xs }}>
                <SliderRow label="Température" value={bot.llmConfig.temperature} min={0} max={2} step={0.05}
                  onChange={v => updateLLMConfig({ temperature: Math.round(v * 20) / 20 })} />
                <View style={{ backgroundColor: C.bg, borderRadius: Radius.sm, padding: Spacing.sm }}>
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, lineHeight: 18 }}>
                    {bot.llmConfig.temperature < 0.4 ? '❄️ Déterministe · Réponses précises et répétables' :
                      bot.llmConfig.temperature < 0.9 ? '⚖️ Équilibré · Bon compromis créativité/précision' :
                        '🔥 Créatif · Réponses variées et imprévisibles'}
                  </Text>
                </View>
              </View>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.xs }}>
                {/* Plancher réel imposé par le serveur (thinking adaptatif) :
                    toute valeur sous 16384 était silencieusement écrasée. */}
                <SliderRow label="Max Tokens" value={Math.max(16384, bot.llmConfig.maxTokens)} min={16384} max={32000} step={1024}
                  onChange={v => updateLLMConfig({ maxTokens: Math.round(v / 1024) * 1024 })}
                  format={v => `${Math.round(v).toLocaleString('fr-FR')}`} />
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 16 }}>
                  Plancher de 16 384 imposé par le « thinking » adaptatif des modèles (il puise dans ce budget) · plafond 32 000.
                </Text>
              </View>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md }}>
                <SliderRow label="Top P (Nucleus Sampling)" value={bot.llmConfig.topP} min={0.1} max={1} step={0.05}
                  onChange={v => updateLLMConfig({ topP: Math.round(v * 20) / 20 })} />
              </View>
            </View>

            {/* ── Web Search Engine ──────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <Text style={{ flex: 1, fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                  Moteur de recherche web
                </Text>
                <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radius.pill, backgroundColor: C.warning + '22', borderWidth: 1, borderColor: C.warning + '55' }}>
                  <Text style={{ fontSize: 9, color: C.warning, fontWeight: '700' }}>À VENIR</Text>
                </View>
              </View>
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 16 }}>
                La recherche web n’est pas encore branchée : ce choix est conservé pour la prochaine version.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                {WEB_SEARCH_ENGINES.map(engine => (
                  <Pressable
                    key={engine.id}
                    onPress={() => setSelectedSearchEngine(engine.id)}
                    style={{
                      flexDirection: 'row', alignItems: 'center', gap: 8,
                      paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                      borderRadius: Radius.md, borderWidth: 1,
                      borderColor: selectedSearchEngine === engine.id ? engine.color : C.border,
                      backgroundColor: selectedSearchEngine === engine.id ? engine.color + '18' : C.bgCardAlt,
                      flex: 1, minWidth: '45%',
                    }}
                  >
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: engine.color + '22', alignItems: 'center', justifyContent: 'center' }}>
                      <MaterialIcons name={engine.icon as any} size={16} color={engine.color} />
                    </View>
                    <Text style={{ fontSize: FontSize.sm, color: selectedSearchEngine === engine.id ? engine.color : C.textSecondary, fontWeight: '600', flex: 1 }}>
                      {engine.label}
                    </Text>
                    {selectedSearchEngine === engine.id ? <MaterialIcons name="check" size={16} color={engine.color} /> : null}
                  </Pressable>
                ))}
              </View>
            </View>

            {/* ── System Prompt ──────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Prompt système
              </Text>
              <ThemedInput
                value={bot.llmConfig.systemPrompt}
                onChangeText={v => updateLLMConfig({ systemPrompt: v })}
                placeholder="Définissez le comportement et la personnalité de votre assistant..."
                multiline
                numberOfLines={6}
                textAlignVertical="top"
                style={{ minHeight: 140, lineHeight: 20 }}
                mono
              />
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontFamily: 'monospace' }}>
                {bot.llmConfig.systemPrompt.length} caractères · Votre base de connaissances sera injectée automatiquement
              </Text>
            </View>


          </>
        ) : null}

        {section === 'aiMemory' ? (
          <>
            {/* ── Mémoire IA ─────────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                  <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                    Mémoire IA
                  </Text>
                  <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 3 }}>
                    Souvenirs injectés dans les conversations de l’assistant et des agents
                  </Text>
                </View>
                <IconButton icon="add" label="Ajouter un souvenir" onPress={() => setShowAddMemory(true)} color={C.bg} backgroundColor={C.accent} borderColor={C.accent} size={18} />
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing.xs, alignItems: 'flex-start', backgroundColor: C.accentGlow, borderRadius: Radius.sm, padding: Spacing.sm, borderWidth: 1, borderColor: C.accent + '33' }}>
                <MaterialIcons name="info-outline" size={14} color={C.accent} />
                <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, flex: 1, lineHeight: 17 }}>
                  Ces informations personnalisent les réponses de l’assistant et des agents.
                </Text>
              </View>
              {profile.aiMemory.length === 0 ? (
                <Text style={{ fontSize: FontSize.sm, color: C.textMuted, textAlign: 'center', paddingVertical: Spacing.md }}>Aucun souvenir — ajoutez ce que l’IA doit retenir</Text>
              ) : (
                profile.aiMemory.map(item => {
                  const cat = MEMORY_CATEGORIES.find(c => c.id === item.category);
                  return (
                    <View key={item.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, backgroundColor: C.bgCardAlt, borderRadius: Radius.sm, borderWidth: 1, borderColor: C.border, borderLeftWidth: 3, borderLeftColor: (cat?.color || C.primary) + '66', padding: Spacing.sm + 2 }}>
                      {editingMemId === item.id ? (
                        <TextInput style={{ flex: 1, backgroundColor: C.bgCard, borderRadius: Radius.sm, borderWidth: 1, borderColor: C.primary, color: C.textPrimary, fontSize: FontSize.sm, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs }} value={editMemContent} onChangeText={setEditMemContent} onBlur={() => { if (editMemContent.trim()) updateMemory(item.id, editMemContent.trim()); setEditingMemId(null); }} autoFocus multiline />
                      ) : (
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 10, color: cat?.color || C.textMuted, fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 }}>{cat?.label || item.category}</Text>
                          <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, lineHeight: 19 }}>{item.content}</Text>
                        </View>
                      )}
                      <IconButton icon="edit" label="Modifier" bare size={14} color={C.textMuted} onPress={() => { setEditingMemId(item.id); setEditMemContent(item.content); }} />
                      <IconButton icon="delete-outline" label="Supprimer" bare size={14} color={C.textMuted} onPress={() => showAlert('Supprimer ce souvenir ?', item.content.slice(0, 80), [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: () => removeMemory(item.id) }])} />
                    </View>
                  );
                })
              )}
              {showAddMemory ? (
                <View style={{ gap: Spacing.sm, borderTopWidth: 1, borderTopColor: C.border, paddingTop: Spacing.md }}>
                  <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '700' }}>Nouveau souvenir</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs }}>
                    {MEMORY_CATEGORIES.map(cat => (
                      <Pressable key={cat.id} onPress={() => setMemCategory(cat.id)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1, borderColor: memCategory === cat.id ? cat.color : C.border, backgroundColor: memCategory === cat.id ? cat.color + '22' : C.bgCardAlt }}>
                        <Text style={{ fontSize: FontSize.xs, color: memCategory === cat.id ? cat.color : C.textMuted, fontWeight: '700' }}>{cat.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <ThemedInput value={memContent} onChangeText={setMemContent} placeholder="Ex: Je préfère des réponses courtes…" multiline numberOfLines={3} style={{ minHeight: 72 }} />
                  <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                    <Pressable onPress={() => { setShowAddMemory(false); setMemContent(''); }} style={{ flex: 1, alignItems: 'center', paddingVertical: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border }}>
                      <Text style={{ color: C.textSecondary, fontWeight: '600' }}>Annuler</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        if (!memContent.trim()) return;
                        addMemory({ content: memContent.trim(), category: memCategory });
                        setMemContent(''); setMemCategory('preference'); setShowAddMemory(false);
                      }}
                      style={{ flex: 1, alignItems: 'center', paddingVertical: Spacing.sm, borderRadius: Radius.md, backgroundColor: C.accent }}
                    >
                      <Text style={{ color: C.bg, fontWeight: '700' }}>Enregistrer</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>


          </>
        ) : null}

        {section === 'account' ? (
          <>
            {/* ── Compte ─────────────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Compte
              </Text>
              {user ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: FontSize.body, color: '#fff', fontWeight: '700' }}>
                        {profile.name
                          ? profile.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
                          : user.email?.[0]?.toUpperCase() ?? '?'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }} numberOfLines={1}>
                        {profile.name || 'Mon compte'}
                      </Text>
                      <Text style={{ fontSize: FontSize.xs, color: C.textMuted }} numberOfLines={1}>{user.email}</Text>
                    </View>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill, backgroundColor: C.accentGlow, borderWidth: 1, borderColor: C.accent + '33' }}>
                      <Text style={{ fontSize: 9, color: C.accent, fontWeight: '700' }}>CONNECTÉ</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' }}>
                    <Pressable
                      onPress={() => router.push('/(tabs)/profile')}
                      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCardAlt }, pressed && { opacity: 0.75 }]}
                      accessibilityLabel="Modifier mon profil"
                    >
                      <MaterialIcons name="edit" size={15} color={C.primary} />
                      <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '600' }}>Modifier mon profil</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => showAlert('Se déconnecter ?', 'Vos données sont sauvegardées sur le cloud.', [
                        { text: 'Annuler', style: 'cancel' },
                        { text: 'Déconnexion', style: 'destructive', onPress: () => logout() },
                      ])}
                      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: C.error + '33', backgroundColor: C.error + '15' }, pressed && { opacity: 0.75 }]}
                      accessibilityLabel="Se déconnecter"
                    >
                      <MaterialIcons name="logout" size={15} color={C.error} />
                      <Text style={{ fontSize: FontSize.sm, color: C.error, fontWeight: '600' }}>Déconnexion</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <Pressable
                  onPress={() => router.push('/login' as any)}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: C.primary + '15', borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: C.primary + '33' }, pressed && { opacity: 0.8 }]}
                  accessibilityLabel="Se connecter"
                >
                  <MaterialIcons name="cloud-off" size={16} color={C.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: FontSize.sm, color: C.primary, fontWeight: '600' }}>Données locales uniquement</Text>
                    <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, lineHeight: 17 }}>Connectez-vous pour sauvegarder workspaces, conversations et réglages sur le cloud.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={16} color={C.primary} />
                </Pressable>
              )}
            </View>

            {/* ── Synchronisation ─────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Synchronisation
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <MaterialIcons name={isSyncing ? 'sync' : lastSyncAt ? 'cloud-done' : 'cloud-queue'} size={16} color={isSyncing ? C.accent : C.textMuted} />
                <Text style={{ flex: 1, fontSize: FontSize.sm, color: C.textSecondary }}>
                  {isSyncing
                    ? 'Synchronisation en cours…'
                    : lastSyncAt
                      ? `Dernière sauvegarde : ${lastSyncAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                      : user
                        ? 'Pas encore synchronisée — modifiez une donnée ou forcez ci-dessous.'
                        : 'Connectez-vous pour activer la sauvegarde cloud.'}
                </Text>
              </View>
              {syncError ? (
                <Text style={{ fontSize: FontSize.xs, color: C.error, lineHeight: 17 }}>{syncError}</Text>
              ) : null}
              {user ? (
                <View style={{ flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' }}>
                  <Pressable
                    onPress={() => void retrySync()}
                    disabled={isSyncing}
                    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.md, backgroundColor: C.primary + '18', borderWidth: 1, borderColor: C.primary + '44', opacity: isSyncing ? 0.5 : pressed ? 0.75 : 1 }]}
                    accessibilityLabel="Renvoyer les données locales vers le cloud"
                  >
                    <MaterialIcons name="cloud-upload" size={15} color={C.primary} />
                    <Text style={{ fontSize: FontSize.sm, color: C.primary, fontWeight: '700' }}>Renvoyer vers le cloud</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void reloadFromCloud()}
                    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCardAlt }, pressed && { opacity: 0.75 }]}
                    accessibilityLabel="Recharger les données depuis le cloud"
                  >
                    <MaterialIcons name="cloud-download" size={15} color={C.textSecondary} />
                    <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '700' }}>Recharger depuis le cloud</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* ── Export / Import ─────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
              <View>
                <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                  Export / Import
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 3, lineHeight: 17 }}>
                  Téléchargez un JSON (workspaces, base de connaissances, mémoire IA). Les jetons GitHub sont masqués à l’export.
                </Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                <Pressable
                  onPress={() => {
                    const bundle = buildExportBundle({ workspaces, bot, profile, includeWorkspaces: true, includeKB: true, includeMemory: true });
                    const ok = downloadJson(`123promptez-export-${new Date().toISOString().slice(0, 10)}.json`, bundle);
                    if (ok) showToast('Export JSON téléchargé', { tone: 'success' });
                    else {
                      Clipboard.setStringAsync(JSON.stringify(bundle, null, 2));
                      showToast('JSON copié dans le presse-papiers', { tone: 'info' });
                    }
                  }}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.md, backgroundColor: C.primary + '18', borderWidth: 1, borderColor: C.primary + '44' }, pressed && { opacity: 0.75 }]}
                >
                  <MaterialIcons name="download" size={16} color={C.primary} />
                  <Text style={{ fontSize: FontSize.sm, color: C.primary, fontWeight: '700' }}>Exporter JSON</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    try {
                      const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
                      if (result.canceled || !result.assets?.length) return;
                      const raw = await (await fetch(result.assets[0].uri)).text();
                      const parsed = parseImportBundle(raw);
                      if (!parsed.ok) { showAlert('Import impossible', parsed.error); return; }
                      showAlert(
                        'Importer ces données ?',
                        'Les workspaces / KB / mémoire présents dans le fichier remplaceront les données locales correspondantes.',
                        [
                          { text: 'Annuler', style: 'cancel' },
                          {
                            text: 'Importer', style: 'destructive', onPress: () => {
                              const b = parsed.bundle;
                              if (b.workspaces) hydrateWorkspaces(b.workspaces);
                              if (b.bot_config) hydrateBotFromHook(b.bot_config as any);
                              if (b.profile) hydrateProfile(b.profile as any);
                              showToast('Import terminé', { tone: 'success' });
                            },
                          },
                        ]
                      );
                    } catch (e: any) {
                      showAlert('Erreur', e?.message ?? 'Import échoué');
                    }
                  }}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.md, backgroundColor: C.bgCardAlt, borderWidth: 1, borderColor: C.border }, pressed && { opacity: 0.75 }]}
                >
                  <MaterialIcons name="upload-file" size={16} color={C.textSecondary} />
                  <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '700' }}>Importer JSON</Text>
                </Pressable>
              </View>
            </View>

            {/* ── Zone de danger ──────────────────────────────────────── */}
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.error + '33', padding: Spacing.md, gap: Spacing.md }}>
              <Text style={{ fontSize: FontSize.sm, color: C.error, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                Zone de danger
              </Text>
              <Pressable
                onPress={() => showAlert(
                  'Réinitialiser le bot ?',
                  'Toutes vos sources, paramètres et applications connectées seront supprimés.',
                  [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Réinitialiser', style: 'destructive', onPress: () => {
                        resetBot();
                        showToast('Configuration réinitialisée', { tone: 'success' });
                      },
                    },
                  ]
                )}
                style={({ pressed }) => [{
                  flexDirection: 'row' as const, alignItems: 'center' as const, gap: Spacing.sm,
                  backgroundColor: C.error + '15', borderRadius: Radius.md,
                  padding: Spacing.md, borderWidth: 1, borderColor: C.error + '33',
                }, pressed && { opacity: 0.8 }]}
              >
                <MaterialIcons name="delete-forever" size={18} color={C.error} />
                <Text style={{ fontSize: FontSize.body, color: C.error, fontWeight: '600' }}>Réinitialiser la configuration</Text>
              </Pressable>
            </View>

          </>
        ) : null}


        {section === 'roleplay' ? (
          <View style={{ gap: Spacing.md }}>
            <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: '#9B59B655', padding: Spacing.md, gap: Spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <MaterialIcons name="theater-comedy" size={20} color="#9B59B6" />
                <Text style={{ flex: 1, fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
                  Gestion du roleplay
                </Text>
              </View>
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
                Ces limites s’appliquent uniquement aux conversations en mode Simulation.
                Pour toi : compteur dans le champ de saisie et blocage au-delà.
                Pour le chatbot : consigne claire dans le prompt (il doit s’adapter).
              </Text>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                  Max caractères — toi
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                  Défaut {DEFAULT_ROLEPLAY_SETTINGS.maxUserChars} · entre {ROLEPLAY_CHAR_BOUNDS.user.min} et {ROLEPLAY_CHAR_BOUNDS.user.max}
                </Text>
                <TextInput
                  value={draftUserChars}
                  onChangeText={(v) => setDraftUserChars(v.replace(/[^\d]/g, ''))}
                  onBlur={() => {
                    const n = Number(draftUserChars);
                    const next = getRoleplaySettings({
                      ...profile,
                      roleplay: { ...roleplay, maxUserChars: Number.isFinite(n) ? n : roleplay.maxUserChars },
                    });
                    updateProfile({ roleplay: next });
                    setDraftUserChars(String(next.maxUserChars));
                  }}
                  keyboardType="number-pad"
                  placeholder={String(DEFAULT_ROLEPLAY_SETTINGS.maxUserChars)}
                  placeholderTextColor={C.textMuted}
                  style={{
                    borderWidth: 1, borderColor: C.border, borderRadius: Radius.md,
                    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                    color: C.textPrimary, backgroundColor: C.bg, fontSize: FontSize.body,
                    fontFamily: 'monospace',
                  }}
                />
              </View>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                  Max caractères — chatbot
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                  Défaut {DEFAULT_ROLEPLAY_SETTINGS.maxBotChars} · entre {ROLEPLAY_CHAR_BOUNDS.bot.min} et {ROLEPLAY_CHAR_BOUNDS.bot.max}
                </Text>
                <TextInput
                  value={draftBotChars}
                  onChangeText={(v) => setDraftBotChars(v.replace(/[^\d]/g, ''))}
                  onBlur={() => {
                    const n = Number(draftBotChars);
                    const next = getRoleplaySettings({
                      ...profile,
                      roleplay: { ...roleplay, maxBotChars: Number.isFinite(n) ? n : roleplay.maxBotChars },
                    });
                    updateProfile({ roleplay: next });
                    setDraftBotChars(String(next.maxBotChars));
                  }}
                  keyboardType="number-pad"
                  placeholder={String(DEFAULT_ROLEPLAY_SETTINGS.maxBotChars)}
                  placeholderTextColor={C.textMuted}
                  style={{
                    borderWidth: 1, borderColor: C.border, borderRadius: Radius.md,
                    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                    color: C.textPrimary, backgroundColor: C.bg, fontSize: FontSize.body,
                    fontFamily: 'monospace',
                  }}
                />
              </View>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                  Anti-répétition
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
                  Si une réponse reprend des phrases des 3 réponses précédentes ou contient un cliché de la liste
                  ci-dessous, l’appli la fait réécrire UNE seule fois (jamais plus) et garde la meilleure version.
                  Avec un modèle local lent, la réponse peut alors prendre deux fois plus de temps : tu peux désactiver.
                </Text>
                <Pressable
                  onPress={() => updateProfile({ roleplay: { ...roleplay, antiRepeat: !roleplay.antiRepeat } })}
                  style={({ pressed }) => [{
                    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
                    paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1,
                    borderColor: roleplay.antiRepeat ? C.accent : C.border,
                    backgroundColor: roleplay.antiRepeat ? C.accentGlow : C.bg,
                  }, pressed && { opacity: 0.8 }]}
                >
                  <MaterialIcons name={roleplay.antiRepeat ? 'check-circle' : 'radio-button-unchecked'} size={16} color={roleplay.antiRepeat ? C.accent : C.textMuted} />
                  <Text style={{ fontSize: FontSize.xs, color: C.textPrimary, fontWeight: '600' }}>
                    {roleplay.antiRepeat ? 'Activée' : 'Désactivée'}
                  </Text>
                </Pressable>
              </View>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                  Relecture des réponses (roleplay)
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
                  Après le brouillon, l’IA relit sa réponse dans un second appel : elle corrige l’orthographe, retire ce qui
                  n’est pas la scène (préparation, plan, raisonnement) et vérifie ce qui a été demandé. La réponse n’est
                  affichée qu’une fois relue. Si la relecture échoue ou donne un texte suspect, le brouillon est gardé.
                  La réponse prend alors environ deux fois plus de temps. La consigne de relecture se modifie dans
                  « Règles de l’IA », rubrique « Relecture et mise au propre ».
                </Text>
                <Pressable
                  onPress={() => updateProfile({ roleplay: { ...roleplay, proofread: !roleplay.proofread } })}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: roleplay.proofread }}
                  accessibilityLabel="Relecture des réponses en roleplay"
                  style={({ pressed }) => [{
                    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
                    paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1,
                    borderColor: roleplay.proofread ? C.accent : C.border,
                    backgroundColor: roleplay.proofread ? C.accentGlow : C.bg,
                  }, pressed && { opacity: 0.8 }]}
                >
                  <MaterialIcons name={roleplay.proofread ? 'check-circle' : 'radio-button-unchecked'} size={16} color={roleplay.proofread ? C.accent : C.textMuted} />
                  <Text style={{ fontSize: FontSize.xs, color: C.textPrimary, fontWeight: '600' }}>
                    {roleplay.proofread ? 'Activée' : 'Désactivée'}
                  </Text>
                </Pressable>
              </View>

              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                  Liste noire de clichés
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
                  Une expression par ligne. Sans tenir compte des majuscules, des accents ni de la ponctuation.
                  Utilise * pour remplacer 0 à 3 mots (ex. « un frisson * l’échine »). Appliquée à toutes tes parties de roleplay.
                </Text>
                <TextInput
                  value={draftBanned}
                  onChangeText={setDraftBanned}
                  onBlur={() => {
                    const next = getRoleplaySettings({
                      ...profile,
                      roleplay: { ...roleplay, bannedPhrases: normalizeBannedPhrases(draftBanned) },
                    });
                    updateProfile({ roleplay: next });
                    setDraftBanned(next.bannedPhrases.join('\n'));
                  }}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="comme un prédateur"
                  placeholderTextColor={C.textMuted}
                  style={{
                    borderWidth: 1, borderColor: C.border, borderRadius: Radius.md,
                    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
                    color: C.textPrimary, backgroundColor: C.bg, fontSize: FontSize.body,
                    minHeight: 160, maxHeight: 320, textAlignVertical: 'top',
                  }}
                />
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                  {roleplay.bannedPhrases.length} expression(s) · l’enregistrement se fait en quittant le champ.
                </Text>
              </View>

              {/* ── Règles de l'IA (roleplay) : blocs injectés, visibles et modifiables ── */}
              <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                  Règles de l’IA (roleplay, simulation et chat)
                </Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
                  Les {ROLEPLAY_RULES.length} blocs de texte que l’application envoie à l’IA : roleplay (narration, ton, langue, longueur, horloge, dilemmes, rappel de scène, fiche condensée, anti-répétition, format), styles de narration, mémoire de partie et modules, mémoire automatique et résumé de fin, consignes du chat. Lis-les, modifie-les, réinitialise-les ; et vois le dernier prompt réellement envoyé.
                  {Object.keys(roleplay.ruleOverrides).length ? ' ' + Object.keys(roleplay.ruleOverrides).length + ' bloc(s) modifié(s).' : ''}
                </Text>
                <Pressable
                  onPress={() => setShowRulesScreen(true)}
                  style={({ pressed }) => [{
                    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
                    paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, backgroundColor: C.primary,
                  }, pressed && { opacity: 0.8 }]}
                  accessibilityLabel="Ouvrir les règles de l'IA"
                >
                  <MaterialIcons name="rule" size={16} color="#fff" />
                  <Text style={{ fontSize: FontSize.xs, color: '#fff', fontWeight: '700' }}>Ouvrir les règles</Text>
                </Pressable>
              </View>
              <RoleplayRulesScreen
                visible={showRulesScreen}
                onClose={() => setShowRulesScreen(false)}
                overrides={roleplay.ruleOverrides}
                onChange={(ruleOverrides) => updateProfile({ roleplay: { ...roleplay, ruleOverrides } })}
                onToast={(message, tone) => showToast(message, { tone: tone ?? 'success' })}
              />

              <RoleplayReportsCard
                reports={roleplay.reports}
                onDelete={(id) => updateProfile({ roleplay: { ...roleplay, reports: removeRoleplayReport(roleplay.reports, id) } })}
                onToast={(message) => showToast(message, { tone: 'success' })}
              />

              <WritingGuidesCard
                guides={roleplay.writingGuides}
                onChange={(writingGuides) => updateProfile({ roleplay: { ...roleplay, writingGuides } })}
                onError={(message) => showAlert('Guides d’écriture', message)}
              />

              <Pressable
                onPress={() => {
                  // Les guides importés et les Règles de l'IA modifiées ne font pas partie
                  // des « valeurs par défaut » de cette carte : on les garde (elles ont leur propre écran).
                  const defaults = { ...getRoleplaySettings(null), writingGuides: roleplay.writingGuides, ruleOverrides: roleplay.ruleOverrides, reports: roleplay.reports };
                  updateProfile({ roleplay: defaults });
                  setDraftUserChars(String(defaults.maxUserChars));
                  setDraftBotChars(String(defaults.maxBotChars));
                  setDraftBanned(defaults.bannedPhrases.join('\n'));
                }}
                style={({ pressed }) => [{
                  alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8,
                  borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg,
                }, pressed && { opacity: 0.8 }]}
              >
                <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '600' }}>
                  Remettre les valeurs par défaut
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {section === 'about' ? (
          <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.md }}>
            <Text style={{ fontSize: FontSize.sm, color: C.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>
              À propos
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: FontSize.body, color: C.textPrimary }}>Version installée</Text>
              <Text style={{ fontSize: FontSize.body, color: C.textMuted, fontFamily: 'monospace' }}>
                {desktopUpdates.isDesktop ? desktopUpdates.currentVersion : appVersion}
              </Text>
            </View>

            {desktopUpdates.isDesktop ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: FontSize.body, color: C.textPrimary }}>Statut</Text>
                  <Text style={{ fontSize: FontSize.body, color: C.textMuted }}>{desktopStatusLabel()}</Text>
                </View>

                {desktopUpdates.error ? (
                  <Text style={{ fontSize: FontSize.xs, color: C.error }}>{desktopUpdates.error}</Text>
                ) : null}

                {desktopUpdates.stage === 'downloading' ? (
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontSize: FontSize.xs, color: C.textSecondary }}>
                      Téléchargement… {typeof desktopUpdates.progress === 'number' ? `${desktopUpdates.progress}%` : ''}
                    </Text>
                    <View style={{ height: 4, borderRadius: 2, backgroundColor: C.bgCardAlt }}>
                      <View style={{
                        height: 4, borderRadius: 2,
                        width: `${Math.max(4, desktopUpdates.progress ?? 4)}%`,
                        backgroundColor: C.accent,
                      }} />
                    </View>
                  </View>
                ) : null}

                {desktopUpdates.stage === 'ready' ? (
                  <Pressable
                    onPress={desktopUpdates.installUpdate}
                    style={({ pressed }) => [{
                      flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                      backgroundColor: C.accent, borderRadius: Radius.md,
                      padding: Spacing.md,
                    }, pressed && { opacity: 0.8 }]}
                  >
                    <MaterialIcons name="restart-alt" size={18} color={C.bg} />
                    <Text style={{ fontSize: FontSize.body, color: C.bg, fontWeight: '600' }}>
                      Redémarrer et installer{desktopUpdates.latestVersion ? ` · v${desktopUpdates.latestVersion}` : ''}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={runUpdateCheck}
                    disabled={desktopUpdates.stage === 'checking'}
                    style={({ pressed }) => [{
                      flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                      backgroundColor: C.bgCardAlt, borderRadius: Radius.md,
                      padding: Spacing.md, borderWidth: 1, borderColor: C.border,
                    }, pressed && { opacity: 0.75 }]}
                  >
                    <MaterialIcons name="refresh" size={18} color={C.textSecondary} />
                    <Text style={{ fontSize: FontSize.body, color: C.textSecondary }}>
                      {desktopUpdates.stage === 'checking' ? 'Vérification…' : 'Vérifier les mises à jour'}
                    </Text>
                  </Pressable>
                )}

                {/* Option « mise à jour automatique » (desktop uniquement). */}
                <Pressable
                  onPress={() => void desktopUpdates.setAutoUpdate(!desktopUpdates.autoUpdate)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: desktopUpdates.autoUpdate }}
                  style={({ pressed }) => [{
                    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
                    backgroundColor: C.bgCardAlt, borderRadius: Radius.md,
                    borderWidth: 1, borderColor: C.border, padding: Spacing.md,
                  }, pressed && { opacity: 0.8 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>
                      Mise à jour automatique
                    </Text>
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }}>
                      Télécharge les nouvelles versions en arrière-plan et les installe à la fermeture de l&apos;application.
                    </Text>
                  </View>
                  <View style={{
                    width: 52, height: 28, borderRadius: 14,
                    backgroundColor: desktopUpdates.autoUpdate ? C.accent : C.bg,
                    borderWidth: 1, borderColor: C.border, justifyContent: 'center', paddingHorizontal: 3,
                  }}>
                    <View style={{
                      width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff',
                      alignItems: 'center', justifyContent: 'center',
                      alignSelf: desktopUpdates.autoUpdate ? 'flex-end' : 'flex-start',
                    }} />
                  </View>
                </Pressable>
              </>
            ) : updateCheck?.available ? (
              <Pressable
                onPress={() => Linking.openURL(updateCheck.url)}
                style={({ pressed }) => [{
                  flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                  backgroundColor: C.accent + '15', borderRadius: Radius.md,
                  padding: Spacing.md, borderWidth: 1, borderColor: C.accent + '33',
                }, pressed && { opacity: 0.8 }]}
              >
                <MaterialIcons name="system-update" size={18} color={C.accent} />
                <Text style={{ flex: 1, fontSize: FontSize.body, color: C.accent, fontWeight: '600' }}>
                  Nouvelle version disponible · v{updateCheck.latestVersion}
                </Text>
                <MaterialIcons name="chevron-right" size={18} color={C.accent} />
              </Pressable>
            ) : (
              <Pressable
                onPress={runUpdateCheck}
                disabled={checkingUpdate}
                style={({ pressed }) => [{
                  flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
                  backgroundColor: C.bgCardAlt, borderRadius: Radius.md,
                  padding: Spacing.md, borderWidth: 1, borderColor: C.border,
                }, pressed && { opacity: 0.75 }]}
              >
                <MaterialIcons name="refresh" size={18} color={C.textSecondary} />
                <Text style={{ fontSize: FontSize.body, color: C.textSecondary }}>
                  {checkingUpdate ? 'Vérification…' : 'Vérifier les mises à jour'}
                </Text>
              </Pressable>
            )}

            {/* Journal des nouveautés, sous le détecteur de mise à jour */}
            {notesLatestVersion ? (
              <ReleaseNotesCard currentVersion={notesCurrentVersion} latestVersion={notesLatestVersion} />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
