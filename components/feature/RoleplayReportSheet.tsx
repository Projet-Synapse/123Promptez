// RoleplayReportSheet — fenêtre de signalement d'une réponse de roleplay,
// façon signalement de réseau social : types de faute cochables (plusieurs à la
// fois) et petit champ libre facultatif. L'envoi lance l'examen par l'IA.
import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Radius, Spacing, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import { REPORT_KINDS, REPORT_DETAIL_MAX, type ReportKind } from '@/services/roleplayReports';

export function RoleplayReportSheet({
  visible,
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  onCancel: () => void;
  onSubmit: (kinds: ReportKind[], detail: string) => void;
}) {
  const C = useThemeColors();
  const [kinds, setKinds] = useState<ReportKind[]>([]);
  const [detail, setDetail] = useState('');
  useEffect(() => {
    if (visible) {
      setKinds([]);
      setDetail('');
    }
  }, [visible]);
  const toggle = (id: ReportKind) => setKinds((prev) => (prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id]));
  const canSend = kinds.length > 0;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: Spacing.md }}>
        <View style={{ width: '100%', maxWidth: 460, maxHeight: '90%', backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            <MaterialIcons name="flag" size={20} color={C.error ?? '#FF6B6B'} />
            <Text style={{ flex: 1, fontSize: FontSize.body, color: C.textPrimary, fontWeight: '700' }}>Signaler cette réponse</Text>
          </View>
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
            Coche les fautes importantes de la réponse. L’IA examine ensuite ce qui s’est passé, écrit un rapport, puis régénère la réponse.
          </Text>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
            {REPORT_KINDS.map((k) => {
              const on = kinds.includes(k.id);
              return (
                <Pressable
                  key={k.id}
                  onPress={() => toggle(k.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={k.label}
                  style={({ pressed }) => [{
                    flexDirection: 'row', alignItems: 'center', gap: 8,
                    paddingHorizontal: Spacing.sm, paddingVertical: 8, borderRadius: Radius.md,
                    borderWidth: 1, borderColor: on ? C.accent : C.border, backgroundColor: on ? C.accentGlow : C.bg,
                  }, pressed && { opacity: 0.8 }]}
                >
                  <MaterialIcons name={on ? 'check-box' : 'check-box-outline-blank'} size={18} color={on ? C.accent : C.textMuted} />
                  <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: on ? '700' : '500' }}>{k.label}</Text>
                </Pressable>
              );
            })}
            <TextInput
              value={detail}
              onChangeText={setDetail}
              multiline
              maxLength={REPORT_DETAIL_MAX}
              placeholder="Détail (facultatif)"
              placeholderTextColor={C.textMuted}
              accessibilityLabel="Détail du signalement (facultatif)"
              style={{
                borderWidth: 1, borderColor: C.border, borderRadius: Radius.md,
                paddingHorizontal: Spacing.sm, paddingVertical: 8, minHeight: 64, maxHeight: 140,
                color: C.textPrimary, backgroundColor: C.bg, fontSize: FontSize.sm, textAlignVertical: 'top',
              }}
            />
          </ScrollView>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.sm }}>
            <Pressable
              onPress={onCancel}
              accessibilityLabel="Annuler le signalement"
              style={({ pressed }) => [{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border }, pressed && { opacity: 0.8 }]}
            >
              <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '600' }}>Annuler</Text>
            </Pressable>
            <Pressable
              onPress={() => canSend && onSubmit(kinds, detail.trim())}
              disabled={!canSend}
              accessibilityLabel="Envoyer le signalement"
              style={({ pressed }) => [{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, backgroundColor: C.primary, opacity: !canSend ? 0.45 : pressed ? 0.8 : 1 }]}
            >
              <Text style={{ fontSize: FontSize.xs, color: '#fff', fontWeight: '700' }}>Signaler et régénérer</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
