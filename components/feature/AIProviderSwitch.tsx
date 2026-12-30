import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useBot } from '@/hooks/useBot';
import { useThemeColors } from '@/hooks/useThemeColors';
import { Radius, Spacing } from '@/constants/theme';
import { normalizeGeminiModel, switchAIProvider } from '@/services/aiProvider';

export function AIProviderSwitch({ compact = false, disabled = false }: { compact?: boolean; disabled?: boolean }) {
  const { bot, updateLLMConfig } = useBot();
  const C = useThemeColors();
  const router = useRouter();
  const local = bot.llmConfig.localAI;
  const model = normalizeGeminiModel(bot.llmConfig.model ?? '');
  const hasLocal = !!local && !!(local.url && local.narrativeModel);
  const localActive = !!local?.enabled;
  const geminiActive = !localActive && model.startsWith('gemini');
  const hasGeminiKey = !!(bot.apiKey ?? '').trim();
  const localName = local?.narrativeModel || 'IA locale';

  // Dans la conversation : seulement une fois les deux IA configurées.
  if (compact && (!hasLocal || (!geminiActive && !(hasGeminiKey && (/^(AIza|AQ\.)/.test((bot.apiKey ?? '').trim()) || model.startsWith('gemini')))))) {
    return null;
  }

  const choose = (target: 'local' | 'gemini') => {
    if (disabled) return;
    if (compact && target === 'gemini' && !hasGeminiKey) {
      router.push('/settings?section=aiConfig' as any);
      return;
    }
    updateLLMConfig(switchAIProvider(bot.llmConfig, target));
  };

  const button = (target: 'local' | 'gemini', label: string, selected: boolean) => (
    <Pressable
      onPress={() => choose(target)}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={target === 'gemini' ? 'Utiliser Gemini' : 'Utiliser l’IA locale'}
      accessibilityState={{ selected, checked: selected, disabled }}
      style={{
        flex: compact ? undefined : 1,
        minHeight: compact ? 28 : 40,
        paddingHorizontal: compact ? 10 : 12,
        paddingVertical: compact ? 3 : 8,
        borderRadius: Radius.sm,
        borderWidth: 1,
        borderColor: selected ? C.accent : C.border,
        backgroundColor: selected ? C.accentGlow : C.bgCardAlt,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text numberOfLines={1} style={{ color: selected ? C.accent : C.textPrimary, fontSize: compact ? 11 : 14, fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );

  if (compact) {
    return (
      <View accessibilityRole="radiogroup" accessibilityLabel="IA utilisée" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.sm, paddingVertical: 3 }}>
        <Text style={{ color: C.textMuted, fontSize: 11 }}>IA</Text>
        {button('local', localName, localActive)}
        {button('gemini', 'Gemini', geminiActive)}
      </View>
    );
  }

  const active = localActive ? localName : model || 'claude-sonnet-5';
  return (
    <View style={{ backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
      <Text style={{ color: C.textSecondary, fontSize: 14, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 }}>Basculer entre les IA</Text>
      <Text style={{ color: C.textPrimary, fontSize: 14 }}>IA active : {active}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {hasLocal ? button('local', localName, localActive) : null}
        {button('gemini', 'Gemini', geminiActive)}
      </View>
      <Text style={{ color: C.textMuted, fontSize: 12 }}>
        S’applique aux prochaines réponses et à la mémoire de toutes les conversations. Les réglages de ton IA locale et les deux clés sont conservés.
        {' '}Avec Gemini, le contenu envoyé à l’IA passe par Supabase puis Google, avec la clé API ci-dessous.
      </Text>
      {geminiActive && !hasGeminiKey ? (
        <Text style={{ color: C.warning, fontSize: 12 }}>Colle ta clé Google AI Studio dans « Clé API » ci-dessous pour utiliser Gemini.</Text>
      ) : null}
    </View>
  );
}
