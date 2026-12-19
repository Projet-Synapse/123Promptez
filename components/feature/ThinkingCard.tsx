// ThinkingCard — bloc « Réflexion de l’IA » repliable (modèles locaux, Ollama, Claude, Gemini).
// Replié par défaut (y compris pendant le streaming), consultable en un tap.
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Radius, Spacing, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';

interface ThinkingCardProps {
  text: string;
  /** true pendant la génération : spinner + libellé « Réflexion… » */
  live?: boolean;
  /** État ouvert initial (défaut : false — replié par défaut) */
  defaultOpen?: boolean;
}

export function ThinkingCard({ text, live = false, defaultOpen = false }: ThinkingCardProps) {
  const C = useThemeColors();
  const [open, setOpen] = useState(defaultOpen);

  // Fin de génération → on replie automatiquement si defaultOpen est false.
  useEffect(() => {
    if (!live) setOpen(defaultOpen);
  }, [live, defaultOpen]);

  if (!text || text.trim().length === 0) return null;
  const label = live ? 'Réflexion…' : 'Réflexion de l’IA';
  return (
    <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: live ? C.accent + '44' : C.border, marginBottom: Spacing.xs, overflow: 'hidden' }}>
      <Pressable onPress={() => setOpen(o => !o)} accessibilityLabel={open ? 'Replier la réflexion de l’IA' : 'Déplier la réflexion de l’IA'} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }, pressed && { opacity: 0.7 }]}>
        <MaterialIcons name="psychology" size={14} color={C.accent} />
        <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '700', flex: 1 }}>{label}</Text>
        {live ? <ActivityIndicator size="small" color={C.accent} /> : null}
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={16} color={C.textMuted} />
      </Pressable>
      {open ? (
        <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm + 2 }} showsVerticalScrollIndicator={false}>
          <Text style={{ fontSize: FontSize.xs, lineHeight: 18, color: C.textMuted, fontStyle: 'italic' }}>{text}</Text>
        </ScrollView>
      ) : null}
    </View>
  );
}
