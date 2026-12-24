// RoleplayReportsCard — Paramètres ▸ Roleplay : rapports des réponses signalées
// dans le roleplay. Consultation (dépliable), copie et suppression.
import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Radius, Spacing, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatReportText, reportKindLabel, type RoleplayReport } from '@/services/roleplayReports';

export function RoleplayReportsCard({
  reports,
  onDelete,
  onToast,
}: {
  reports: RoleplayReport[];
  onDelete: (id: string) => void;
  onToast: (message: string) => void;
}) {
  const C = useThemeColors();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const list = [...reports].reverse();
  const copy = async (text: string, message: string) => {
    try {
      await Clipboard.setStringAsync(text);
      onToast(message);
    } catch {
      onToast('Copie impossible');
    }
  };
  const pill = (label: string, icon: string, onPress: () => void, color?: string) => (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg }, pressed && { opacity: 0.8 }]}
    >
      <MaterialIcons name={icon as any} size={14} color={color ?? C.textSecondary} />
      <Text style={{ fontSize: FontSize.xs, color: color ?? C.textSecondary, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
      <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>Rapports de signalement</Text>
      <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
        Rapports écrits par l’IA quand tu signales la dernière réponse d’un roleplay (bouton « Signaler »). Les plus récents sont rappelés à l’IA aux tours suivants. Toutes tes parties confondues.
      </Text>
      {list.length === 0 ? (
        <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>Aucun rapport pour l’instant.</Text>
      ) : (
        <>
          {pill('Tout copier', 'content-copy', () => void copy(list.map(formatReportText).join('\n\n———\n\n'), 'Rapports copiés'))}
          {list.map((r) => {
            const open = openId === r.id;
            const date = r.at ? new Date(r.at) : null;
            const when = date && !Number.isNaN(date.getTime()) ? date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
            return (
              <View key={r.id} style={{ borderWidth: 1, borderColor: C.border, borderRadius: Radius.md, backgroundColor: C.bg, padding: Spacing.sm, gap: 6 }}>
                <Pressable onPress={() => setOpenId(open ? null : r.id)} accessibilityLabel={open ? 'Replier le rapport' : 'Ouvrir le rapport'} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={18} color={C.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '600' }}>
                      {r.kinds.map(reportKindLabel).join(', ') || 'Signalement'}
                    </Text>
                    <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
                      {[when, r.conversationTitle, r.status === 'raw' ? 'signalement brut' : ''].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
                {open ? (
                  <Text selectable style={{ fontSize: FontSize.xs, color: C.textSecondary, lineHeight: 18 }}>{formatReportText(r)}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {pill('Copier', 'content-copy', () => void copy(formatReportText(r), 'Rapport copié'))}
                  {confirmId === r.id ? (
                    <>
                      {pill('Confirmer la suppression', 'delete-outline', () => { onDelete(r.id); setConfirmId(null); }, C.error)}
                      {pill('Annuler', 'close', () => setConfirmId(null))}
                    </>
                  ) : (
                    pill('Supprimer', 'delete-outline', () => setConfirmId(r.id), C.error)
                  )}
                </View>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}
