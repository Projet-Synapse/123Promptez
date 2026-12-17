// Bouton « Scène » du roleplay : liste des commandes de scène (lot MJ-3).
// Toucher une commande l'insère dans le champ de message ; une commande dont le
// module est désactivé est grisée avec la raison.
import React, { useState } from 'react';
import type { SceneChange } from '@/services/sceneChanges';
import { journalDays, type JournalFilter } from '@/services/sceneJournal';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useThemeColors } from '@/hooks/useThemeColors';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { MODULE_LABELS, SCENE_COMMANDS, type SceneCommandDef, type SceneModule } from '@/services/sceneCommands';

export function SceneCommandsSheet({ visible, onClose, onPick, features, log, onChangeAction }: {
  visible: boolean;
  onClose: () => void;
  onPick: (def: SceneCommandDef) => void;
  features: Partial<Record<SceneModule, boolean>>;
  /** Journal de la scène (sim.sceneLog) */
  log?: SceneChange[];
  /** Annuler / Appliquer / Rétablir un changement du journal */
  onChangeAction?: (changeId: string) => void;
}) {
  const C = useThemeColors();
  const [tab, setTab] = useState<'commandes' | 'journal'>('commandes');
  const [filter, setFilter] = useState<JournalFilter>('all');
  const days = tab === 'journal' ? journalDays(log, filter) : [];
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
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: Spacing.sm }}>
            {(['commandes', 'journal'] as const).map((t) => (
              <Pressable key={t} onPress={() => setTab(t)} style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.pill, borderWidth: 1, borderColor: tab === t ? '#9B59B6' : C.border, backgroundColor: tab === t ? '#9B59B628' : 'transparent' }}>
                <Text style={{ fontSize: FontSize.xs, fontWeight: '700', color: tab === t ? '#9B59B6' : C.textSecondary }}>{t === 'commandes' ? 'Commandes' : `Journal (${log?.length ?? 0})`}</Text>
              </Pressable>
            ))}
          </View>
          {tab === 'journal' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: Spacing.sm, flexWrap: 'wrap' }}>
                {([['all', 'Tout'], ['applied', 'Appliqués'], ['suggested', 'Proposés'], ['undone', 'Annulés']] as const).map(([f, l]) => (
                  <Pressable key={f} onPress={() => setFilter(f)} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill, borderWidth: 1, borderColor: filter === f ? '#9B59B6' : C.border }}>
                    <Text style={{ fontSize: 11, color: filter === f ? '#9B59B6' : C.textSecondary, fontWeight: '600' }}>{l}</Text>
                  </Pressable>
                ))}
              </View>
              <ScrollView>
                {days.length === 0 ? (
                  <Text style={{ fontSize: FontSize.sm, color: C.textSecondary }}>Aucun changement pour l’instant.</Text>
                ) : days.map((d) => (
                  <View key={d.day} style={{ marginBottom: Spacing.sm }}>
                    <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: C.textSecondary, marginBottom: 4 }}>{d.day}</Text>
                    {d.entries.map((e) => (
                      <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, textDecorationLine: e.state === 'undone' ? 'line-through' : 'none' }}>{e.label}</Text>
                          <Text style={{ fontSize: 11, color: C.textMuted }}>{[e.when, e.source, e.stateLabel].filter(Boolean).join(' · ')}</Text>
                        </View>
                        {onChangeAction ? (
                          <Pressable onPress={() => onChangeAction(e.id)} hitSlop={6} style={({ pressed }) => [{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border }, pressed && { opacity: 0.7 }]}>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: e.action === 'Annuler' ? C.error : '#9B59B6' }}>{e.action}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ))}
              </ScrollView>
            </>
          ) : (
          <>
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
          </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
