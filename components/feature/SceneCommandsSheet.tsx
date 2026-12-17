// Bouton « Scène » du roleplay : liste des commandes de scène (lot MJ-3).
// Toucher une commande l'insère dans le champ de message ; une commande dont le
// module est désactivé est grisée avec la raison.
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useThemeColors } from '@/hooks/useThemeColors';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { MODULE_LABELS, SCENE_COMMANDS, type SceneCommandDef, type SceneModule } from '@/services/sceneCommands';

export function SceneCommandsSheet({ visible, onClose, onPick, features }: {
  visible: boolean;
  onClose: () => void;
  onPick: (def: SceneCommandDef) => void;
  features: Partial<Record<SceneModule, boolean>>;
}) {
  const C = useThemeColors();
  const groups = [...new Set(SCENE_COMMANDS.map((c) => c.group))];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ maxHeight: '80%', backgroundColor: C.bgCard, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, padding: Spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm, gap: 6 }}>
            <MaterialIcons name="theaters" size={18} color="#9B59B6" />
            <Text style={{ flex: 1, fontSize: FontSize.md, fontWeight: '800', color: C.textPrimary }}>Scène</Text>
            <Pressable onPress={onClose} hitSlop={10}><MaterialIcons name="close" size={20} color={C.textSecondary} /></Pressable>
          </View>
          <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, marginBottom: Spacing.sm }}>
            Appliqué tout de suite par l’application, sans attendre l’IA, avec un bouton Annuler. Tu peux aussi taper la commande au début de ton message.
          </Text>
          <ScrollView>
            {groups.map((g) => (
              <View key={g} style={{ marginBottom: Spacing.sm }}>
                <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: C.textSecondary, textTransform: 'uppercase', marginBottom: 4 }}>{g}</Text>
                {SCENE_COMMANDS.filter((c) => c.group === g).map((c) => {
                  const off = !!c.module && !features[c.module];
                  return (
                    <Pressable
                      key={c.name}
                      disabled={off}
                      onPress={() => onPick(c)}
                      style={({ pressed }) => [{ paddingVertical: 8, paddingHorizontal: 10, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, marginBottom: 4, opacity: off ? 0.45 : 1 }, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: C.textPrimary }}>{c.usage}</Text>
                      <Text style={{ fontSize: FontSize.xs, color: C.textSecondary }}>
                        {off ? `Module « ${MODULE_LABELS[c.module!]} » désactivé dans ce roleplay` : c.description}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
