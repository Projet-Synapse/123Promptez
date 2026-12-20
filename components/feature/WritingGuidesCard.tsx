// Carte « Guides d'écriture » (Paramètres ▸ Roleplay) : la joueuse importe ou
// colle ses propres guides (.md / .mdx). L'appli les condense en règles courtes
// (titres et règles, sans emojis ni ornements) et affiche le budget injecté.
import React, { useState } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  WRITING_GUIDE_MAX,
  WRITING_GUIDES_MAX_COUNT,
  makeWritingGuide,
  writingGuidesUsage,
  type WritingGuide,
} from '@/services/writingGuides';
import { textPickerTypes } from '@/services/textFileTypes';

interface Props {
  guides: WritingGuide[];
  onChange: (next: WritingGuide[]) => void;
  onError: (message: string) => void;
}

export function WritingGuidesCard({ guides, onChange, onError }: Props) {
  const C = useThemeColors();
  const [pasteName, setPasteName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const usage = writingGuidesUsage(guides);
  const full = guides.length >= WRITING_GUIDES_MAX_COUNT;

  const add = (name: string, raw: string) => {
    if (full) { onError(`8 guides au maximum.`); return; }
    const g = makeWritingGuide(name, raw);
    if (!g.condensed.trim()) { onError('Ce texte ne contient aucune règle exploitable.'); return; }
    onChange([...guides, g]);
  };

  const importFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: textPickerTypes(), copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const raw = await (await fetch(asset.uri)).text();
      add(asset.name ?? 'Guide', raw);
    } catch (e: any) {
      onError(e?.message ?? 'Import impossible');
    }
  };

  const chip = (label: string, icon: keyof typeof MaterialIcons.glyphMap, onPress: () => void, disabled = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1,
        borderColor: C.border, backgroundColor: C.bg, opacity: disabled ? 0.5 : 1,
      }, pressed && { opacity: 0.8 }]}
    >
      <MaterialIcons name={icon} size={16} color={C.textSecondary} />
      <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );

  const inputStyle = {
    borderWidth: 1, borderColor: C.border, borderRadius: Radius.md,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    color: C.textPrimary, backgroundColor: C.bg, fontSize: FontSize.body,
  } as const;

  return (
    <View style={{ backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1, borderColor: C.border, padding: Spacing.md, gap: Spacing.sm }}>
      <Text style={{ fontSize: FontSize.body, color: C.textPrimary, fontWeight: '600' }}>Guides d’écriture</Text>
      <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 18 }}>
        Importe ou colle tes propres guides (.md, .mdx). L’appli les condense en règles courtes (titres et règles, sans emojis
        ni ornements) et les donne à l’IA comme méthode d’écriture pour toutes tes parties. Tu peux retoucher la version condensée.
      </Text>
      <Text style={{ fontSize: FontSize.xs, color: usage.over ? C.error ?? C.accent : C.textSecondary, fontWeight: '600' }}>
        {usage.used} / {usage.budget} caractères injectés{usage.over ? ' — budget dépassé : la fin des derniers guides est coupée' : ''}
      </Text>

      {guides.map((g) => {
        const open = openId === g.id;
        return (
          <View key={g.id} style={{ borderWidth: 1, borderColor: C.border, borderRadius: Radius.md, padding: Spacing.sm, gap: 6, backgroundColor: C.bg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable onPress={() => onChange(guides.map((x) => (x.id === g.id ? { ...x, enabled: !x.enabled } : x)))} accessibilityLabel={g.enabled ? 'Désactiver ce guide' : 'Activer ce guide'}>
                <MaterialIcons name={g.enabled ? 'check-box' : 'check-box-outline-blank'} size={20} color={g.enabled ? C.accent : C.textMuted} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: FontSize.sm, color: C.textPrimary, fontWeight: '600' }} numberOfLines={1}>{g.name}</Text>
                <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{g.sourceChars} → {g.condensed.length} caractères</Text>
              </View>
              <Pressable onPress={() => { setOpenId(open ? null : g.id); setDraft(g.condensed); }} accessibilityLabel="Voir ou retoucher la version condensée">
                <MaterialIcons name={open ? 'expand-less' : 'edit'} size={20} color={C.textSecondary} />
              </Pressable>
              <Pressable onPress={() => onChange(guides.filter((x) => x.id !== g.id))} accessibilityLabel="Supprimer ce guide">
                <MaterialIcons name="delete-outline" size={20} color={C.textSecondary} />
              </Pressable>
            </View>
            {open ? (
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onBlur={() => {
                  const text = draft.trim().slice(0, WRITING_GUIDE_MAX);
                  if (text) onChange(guides.map((x) => (x.id === g.id ? { ...x, condensed: text } : x)));
                }}
                multiline
                style={{ ...inputStyle, minHeight: 160, maxHeight: 360, textAlignVertical: 'top', fontSize: FontSize.xs }}
              />
            ) : null}
          </View>
        );
      })}

      {chip('Importer un fichier .md / .mdx', 'upload-file', () => { void importFile(); }, full)}
      <TextInput value={pasteName} onChangeText={setPasteName} placeholder="Nom du guide (pour le coller)" placeholderTextColor={C.textMuted} style={inputStyle} />
      <TextInput
        value={pasteText}
        onChangeText={setPasteText}
        placeholder="Colle ici le texte de ton guide…"
        placeholderTextColor={C.textMuted}
        multiline
        style={{ ...inputStyle, minHeight: 100, maxHeight: 240, textAlignVertical: 'top' }}
      />
      {chip('Ajouter le guide collé', 'playlist-add', () => {
        if (!pasteText.trim()) return;
        add(pasteName.trim() || 'Guide', pasteText);
        setPasteName('');
        setPasteText('');
      }, full || !pasteText.trim())}
    </View>
  );
}
