import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import type { AlternativeEndingAction, AlternativeEndingRecommendation } from '@/services/simulationEndingActions';

interface Props {
  recommendations: AlternativeEndingRecommendation[];
  onAction: (action: AlternativeEndingAction) => void;
  C: {
    bg: string;
    bgCard: string;
    bgCardAlt: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    primary: string;
  };
}

const BADGE_ICON: Record<string, string> = {
  Dilemme: 'call-split',
  'Objectif du scénario': 'flag',
  Sauvegarde: 'bookmark',
  'Autre point de vue': 'person-outline',
  'Autre issue': 'undo',
  'Nouvelle partie': 'replay',
};

export function AlternativeEndingsCard({ recommendations, onAction, C }: Props) {
  if (!recommendations.length) return null;

  return (
    <View
      style={{
        width: '100%',
        marginTop: Spacing.xs,
        paddingTop: Spacing.sm,
        borderTopWidth: 1,
        borderTopColor: C.border,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialIcons name="auto-awesome" size={14} color="#43A047" />
        <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: C.textPrimary, letterSpacing: 0.3 }}>
          Fins alternatives recommandées
        </Text>
      </View>

      {recommendations.map((rec) => {
        const iconName = BADGE_ICON[rec.badge] ?? 'explore';
        return (
          <View
            key={rec.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Spacing.sm,
              padding: Spacing.sm,
              borderRadius: Radius.md,
              backgroundColor: C.bgCard,
              borderWidth: 1,
              borderColor: C.border,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialIcons name={iconName as any} size={12} color="#9B59B6" />
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#9B59B6', textTransform: 'uppercase' }}>
                  {rec.badge}
                </Text>
              </View>
              <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: C.textPrimary }} numberOfLines={2}>
                {rec.title}
              </Text>
              <Text style={{ fontSize: FontSize.xs, color: C.textSecondary }} numberOfLines={2}>
                {rec.detail}
              </Text>
            </View>
            <Pressable
              onPress={() => onAction(rec.action)}
              style={({ pressed }) => [
                {
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: Radius.pill,
                  backgroundColor: '#9B59B61F',
                  borderWidth: 1,
                  borderColor: '#9B59B666',
                  flexShrink: 0,
                },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${rec.actionLabel} — ${rec.title}`}
            >
              <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: '#9B59B6' }}>
                {rec.actionLabel}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
