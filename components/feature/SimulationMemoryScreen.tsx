/**
 * Page Mémoire Simulation — Persona / Personnages / Liens (Objets, Relationnels, Évènements, Accords) / Lieux.
 */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { relatedMemoryItems } from '@/services/memoryRelations';
import { clipAtWord } from '@/services/memoryText';
import { parseAttachmentLevel, attachmentLabel, toggleFactionMember, normalizeMemoryKey, normalizeLifeStatus, MEMORY_TRACKED_FIELDS, MEMORY_FIELD_HELP } from '@/types/simulationMemory';
import {
  View, Text, Pressable, ScrollView, TextInput, ActivityIndicator, Modal, Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { avatarFromPickedAsset, isOversizedAvatar, isPersistentImageUri, shrinkToAvatar } from '@/services/avatarImage';
import { useAlert } from '@/template';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  MEMORY_SECTION_META,
  MEMORY_LINK_SUBSECTIONS,
  MEMORY_LINK_SUBSECTION_META,
  MEMORY_CHARACTER_CATEGORIES,
  MEMORY_PLACE_KINDS,
  MEMORY_FACTION_KINDS,
  MEMORY_FACTION_KIND_LABELS,
  MEMORY_PLACE_KIND_LABELS,
  MEMORY_CHARACTER_CATEGORY_META,
  MEMORY_CHARACTER_FICHE_FIELDS,
  MEMORY_EVENT_FICHE_FIELDS,
  MEMORY_OBJECT_FICHE_FIELDS,
  MEMORY_RELATION_FICHE_FIELDS,
  MEMORY_ACCORD_FICHE_FIELDS,
  MEMORY_PERSONA_FICHE_FIELDS,
  MEMORY_PIN_MAX,
  countPinnedMemory,
  type MemorySectionId,
  type MemoryLinkSubsection,
  type SimulationMemory,
  type SimulationMemoryItem,
} from '@/types/simulationMemory';
import { DraftTextInput } from '@/components/feature/DraftTextInput';

const ACCENT = '#9B59B6';

/** Mémoire complète + ouverture d'une fiche, pour les liens calculés (affichage seulement). */
const RelationsContext = createContext<{ memory: SimulationMemory | null; openItem: (id: string) => void }>({ memory: null, openItem: () => {} });

/** Factions : cocher / décocher des personnages de la mémoire comme membres. */
function FactionMembersPicker({ it, onChange, C }: { it: SimulationMemoryItem; onChange: (members: string[]) => void; C: ReturnType<typeof useThemeColors> }) {
  const { memory } = useContext(RelationsContext);
  const members = useMemo(() => it.members ?? [], [it.members]);
  const memberKeys = new Set(members.map((m) => normalizeMemoryKey(m)));
  const candidates = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of memory?.characters ?? []) {
      const k = normalizeMemoryKey(c.name);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(c.name);
    }
    // Membres déjà listés mais absents de la mémoire (ajout IA, personnage supprimé) : toujours retirables
    for (const m of members) {
      const k = normalizeMemoryKey(m);
      if (k && !seen.has(k)) { seen.add(k); out.push(m); }
    }
    return out;
  }, [memory, members]);
  return (
    <View>
      <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>
        MEMBRES{members.length ? ' · ' + members.length : ''}
      </Text>
      {candidates.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {candidates.map((name) => {
            const on = memberKeys.has(normalizeMemoryKey(name));
            return (
              <Pressable
                key={name}
                onPress={() => onChange(toggleFactionMember(members, name))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 4,
                  paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill,
                  backgroundColor: on ? ACCENT + '28' : C.bgCardAlt,
                  borderWidth: 1, borderColor: on ? ACCENT + '77' : C.border,
                  maxWidth: '100%',
                }}
              >
                <MaterialIcons name={on ? 'check-box' : 'check-box-outline-blank'} size={14} color={on ? ACCENT : C.textMuted} />
                <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 11, fontWeight: '700', color: on ? ACCENT : C.textSecondary }}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text style={{ fontSize: 11, color: C.textMuted }}>Aucun personnage dans la mémoire pour l’instant.</Text>
      )}
      <Text style={{ fontSize: 10, color: C.textMuted, marginTop: 4 }}>
        Coche les personnages de la mémoire qui font partie de ce groupe. L’IA les considère comme membres.
      </Text>
    </View>
  );
}

function RelatedItems({ it, C }: { it: SimulationMemoryItem; C: ReturnType<typeof useThemeColors> }) {
  const { memory, openItem } = useContext(RelationsContext);
  const rel = useMemo(() => relatedMemoryItems(memory, it), [memory, it]);
  if (!rel.length) return null;
  return (
    <View>
      <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>LIÉ À (CALCULÉ)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {rel.map((r) => (
          <Pressable
            key={r.section + r.id}
            onPress={() => openItem(r.id)}
            accessibilityLabel={'Ouvrir ' + r.name}
            style={({ pressed }) => [{
              paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill, borderWidth: 1,
              borderColor: ACCENT + '55', backgroundColor: ACCENT + '14',
            }, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ fontSize: 11, color: C.textPrimary, fontWeight: '600' }}>
              {r.name} <Text style={{ color: C.textMuted, fontWeight: '400' }}>· {r.via}</Text>
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

type EditPatch = {
  name?: string;
  kind?: string;
  members?: string[];
  summary?: string;
  from?: string;
  to?: string;
  linkSubsection?: MemoryLinkSubsection;
  age?: string;
  physique?: string;
  personality?: string;
  extraInfo?: string;
  sampleLines?: string[];
  spokenLanguage?: string;
  nationality?: string;
  status?: 'vivant' | 'mort';
  location?: string;
  participants?: string;
  time?: string;
  owner?: string;
  origin?: string;
  interlocutors?: string;
  dynamics?: string;
  attitude?: string;
  attachmentLevel?: string;
  proposedBy?: string;
  task?: string;
  completed?: boolean;
  pinned?: boolean;
  avatarUri?: string | null;
  avatarColor?: string;
};

type Props = {
  memory: SimulationMemory;
  generating: boolean;
  focusItemId?: string | null;
  /** Infos déjà dans le persona de base (pour le rappel sous l’onglet Persona). */
  personaBaseHint?: string;
  onClose: () => void;
  onRefresh: () => void;
  onAdd: (
    section: MemorySectionId,
    name: string,
    opts?: Partial<SimulationMemoryItem>,
  ) => void;
  onRemove: (section: MemorySectionId, id: string) => void;
  onEditItem: (section: MemorySectionId, id: string, patch: EditPatch, opts?: { silent?: boolean }) => void;
  /** Marque une fiche comme consultée (retire le badge 🔴). */
  onMarkSeen: (section: MemorySectionId, id: string) => void;
  /** Épingle / désépingle (retour false si quota MEMORY_PIN_MAX). */
  onTogglePin: (section: MemorySectionId, id: string) => boolean;
  /** Erreur dernière génération (affichée sous le header) */
  refreshError?: string | null;
};

function Field({
  label,
  value,
  onChange,
  multiline,
  placeholder,
  numeric,
  C,
}: {
  numeric?: boolean;
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  C: ReturnType<typeof useThemeColors>;
}) {
  return (
    <View>
      <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>
        {label.toUpperCase()}
      </Text>
      <DraftTextInput
        value={value}
        onChangeText={numeric ? (v) => onChange(v.replace(/\D+/g, '')) : onChange}
        keyboardType={numeric ? 'number-pad' : undefined}
        multiline={!!multiline}
        blurOnSubmit={multiline ? false : undefined}
        placeholder={placeholder ?? '…'}
        placeholderTextColor={C.textMuted}
        style={{
          borderWidth: 1, borderColor: C.border, borderRadius: Radius.sm,
          paddingHorizontal: Spacing.sm, paddingVertical: 8,
          color: C.textPrimary, backgroundColor: C.bgCardAlt,
          fontSize: multiline ? FontSize.sm : FontSize.body,
          minHeight: multiline ? 64 : undefined,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
    </View>
  );
}

/**
 * Répliques modèles : de petites bulles, une par réplique. « + » ajoute une bulle,
 * chacune se modifie ou se supprime seule. Une bulle vide n'est pas enregistrée.
 */
function SampleLinesEditor({ label, value, onChange, C }: {
  label: string;
  value: string[];
  onChange: (lines: string[]) => void;
  C: ReturnType<typeof useThemeColors>;
}) {
  const [draft, setDraft] = useState<string[]>(value);
  const clean = (l: string[]) => l.map((x) => x.trim()).filter(Boolean);
  useEffect(() => {
    if (JSON.stringify(clean(draft)) !== JSON.stringify(clean(value))) setDraft(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const commit = (next: string[]) => {
    setDraft(next);
    onChange(clean(next));
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, fontSize: 10, color: C.textMuted, fontWeight: '700' }}>{label}</Text>
        <Pressable
          onPress={() => setDraft([...draft, ''])}
          accessibilityLabel="Ajouter une réplique"
          hitSlop={8}
          style={({ pressed }) => [{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: ACCENT + '22', borderWidth: 1, borderColor: ACCENT + '66' }, pressed && { opacity: 0.7 }]}
        >
          <MaterialIcons name="add" size={16} color={ACCENT} />
        </Pressable>
      </View>
      <Text style={{ fontSize: 10, color: C.textMuted }}>{MEMORY_FIELD_HELP.sampleLines}</Text>
      {draft.map((line, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <View style={{ flex: 1, borderRadius: 14, borderTopLeftRadius: 4, backgroundColor: ACCENT + '18', borderWidth: 1, borderColor: ACCENT + '44', paddingHorizontal: 10, paddingVertical: 6 }}>
            <TextInput
              value={line}
              onChangeText={(v) => commit(draft.map((x, j) => (j === i ? v : x)))}
              placeholder={MEMORY_FIELD_HELP.sampleLine}
              placeholderTextColor={C.textMuted}
              multiline
              blurOnSubmit={false}
              style={{ fontSize: FontSize.sm, color: C.textPrimary, padding: 0 }}
            />
          </View>
          <Pressable
            onPress={() => commit(draft.filter((_, j) => j !== i))}
            accessibilityLabel="Supprimer cette réplique"
            hitSlop={8}
            style={{ paddingTop: 6 }}
          >
            <MaterialIcons name="close" size={16} color={C.error} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function attachmentColor(n: number): string {
  if (n < 0) return n <= -6 ? '#C62828' : '#E57373';
  if (n > 0) return n >= 6 ? '#2E7D32' : '#81C784';
  return '#9E9E9E';
}

/** Curseur −10…+10 (rouge / neutre / vert), cases cliquables + boutons −/+. */
function AttachmentSlider({
  label, value, onChange, C,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  C: ReturnType<typeof useThemeColors>;
}) {
  const set = (n: number) => onChange(Math.max(-10, Math.min(10, n)));
  const cells = Array.from({ length: 21 }, (_, i) => i - 10);
  return (
    <View>
      <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>
        {label.toUpperCase()}
      </Text>
      <Text style={{ fontSize: 10, color: C.textMuted, marginBottom: 4 }}>{MEMORY_FIELD_HELP.attachment}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable onPress={() => set(value - 1)} hitSlop={8} accessibilityLabel="Diminuer">
          <MaterialIcons name="remove-circle-outline" size={22} color="#E57373" />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', height: 18, gap: 2 }}>
          {cells.map((n) => {
            const filled = value === 0 ? n === 0 : value > 0 ? n > 0 && n <= value : n < 0 && n >= value;
            return (
              <Pressable
                key={n}
                onPress={() => set(n)}
                style={{
                  flex: 1, borderRadius: 3,
                  backgroundColor: filled ? attachmentColor(n) : C.bgCardAlt,
                  borderWidth: n === 0 ? 1.5 : 0, borderColor: C.border,
                }}
              />
            );
          })}
        </View>
        <Pressable onPress={() => set(value + 1)} hitSlop={8} accessibilityLabel="Augmenter">
          <MaterialIcons name="add-circle-outline" size={22} color="#81C784" />
        </Pressable>
      </View>
      <Text style={{ fontSize: FontSize.sm, color: attachmentColor(value), fontWeight: '700', marginTop: 4, textAlign: 'center' }}>
        {value > 0 ? '+' : ''}{value} · {attachmentLabel(value)}
      </Text>
    </View>
  );
}

function LinkKindChips({
  value,
  onChange,
  C,
}: {
  value: MemoryLinkSubsection;
  onChange: (k: MemoryLinkSubsection) => void;
  C: ReturnType<typeof useThemeColors>;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {MEMORY_LINK_SUBSECTIONS.map((k) => {
        const on = value === k;
        return (
          <Pressable
            key={k}
            onPress={() => onChange(k)}
            style={{
              paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill,
              backgroundColor: on ? ACCENT + '28' : C.bgCardAlt,
              borderWidth: 1, borderColor: on ? ACCENT + '77' : C.border,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: on ? ACCENT : C.textSecondary }}>
              {MEMORY_LINK_SUBSECTION_META[k].label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Types par section (filtres + choix du type dans la fiche). */
type SectionKind = { keys: string[]; label: (k: string) => string; get: (it: SimulationMemoryItem) => string; patch: (k: string) => Partial<SimulationMemoryItem> };
const SECTION_KINDS: Partial<Record<MemorySectionId, SectionKind>> = {
  links: {
    keys: MEMORY_LINK_SUBSECTIONS,
    label: (k) => MEMORY_LINK_SUBSECTION_META[k as MemoryLinkSubsection].label,
    get: (it) => it.linkSubsection ?? 'rapports',
    patch: (k) => ({ linkSubsection: k as MemoryLinkSubsection }),
  },
  characters: {
    keys: MEMORY_CHARACTER_CATEGORIES,
    label: (k) => MEMORY_CHARACTER_CATEGORY_META[k as keyof typeof MEMORY_CHARACTER_CATEGORY_META].label,
    get: (it) => it.characterCategory ?? 'anecdotiques',
    patch: (k) => ({ characterCategory: k as any }),
  },
  places: {
    keys: [...MEMORY_PLACE_KINDS],
    label: (k) => MEMORY_PLACE_KIND_LABELS[k] ?? k,
    get: (it) => it.kind ?? 'lieux',
    patch: (k) => ({ kind: k }),
  },
  factions: {
    keys: [...MEMORY_FACTION_KINDS],
    label: (k) => MEMORY_FACTION_KIND_LABELS[k] ?? k,
    get: (it) => it.kind ?? 'populations',
    patch: (k) => ({ kind: k }),
  },
};

function KindChips({ kind, value, onChange, C }: { kind: SectionKind; value: string; onChange: (k: string) => void; C: ReturnType<typeof useThemeColors> }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {kind.keys.map((k) => {
        const on = value === k;
        return (
          <Pressable key={k} onPress={() => onChange(k)} style={{
            paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill,
            backgroundColor: on ? ACCENT + '28' : C.bgCardAlt,
            borderWidth: 1, borderColor: on ? ACCENT + '77' : C.border,
          }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: on ? ACCENT : C.textSecondary }}>{kind.label(k)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function previewLine(section: MemorySectionId, it: SimulationMemoryItem): string {
  if (section === 'persona') {
    return it.summary || '';
  }
  if (section === 'characters') {
    const bits = [it.age ? `${it.age} ans` : '', it.nationality, it.personality || it.summary]
      .filter(Boolean);
    return bits.join(' · ');
  }
  if (section === 'links') {
    const sub = it.linkSubsection ?? 'rapports';
    if (sub === 'evenements') {
      return [it.time, it.participants, it.summary].filter(Boolean).join(' · ');
    }
    if (sub === 'objets') {
      return [it.owner, it.summary, it.origin].filter(Boolean).join(' · ');
    }
    if (sub === 'rapports') {
      return [it.interlocutors, it.dynamics, it.attitude, it.attachmentLevel].filter(Boolean).join(' · ');
    }
    if (sub === 'accords') {
      const mark = it.completed ? '✓' : '○';
      return [mark, it.proposedBy, it.participants, it.summary].filter(Boolean).join(' · ');
    }
  }
  return it.summary || '';
}

function ItemCard({
  section,
  it,
  open,
  onToggle,
  onEditItem,
  onRemove,
  onTogglePin,
  C,
}: {
  section: MemorySectionId;
  it: SimulationMemoryItem;
  open: boolean;
  onToggle: () => void;
  onEditItem: Props['onEditItem'];
  onRemove: Props['onRemove'];
  onTogglePin: Props['onTogglePin'];
  C: ReturnType<typeof useThemeColors>;
}) {
  const { showAlert } = useAlert();
  const pickAvatar = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        showAlert('Permission requise', "L'accès à la galerie est nécessaire pour choisir une photo.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      // Toujours une data URL légère et persistante (jamais blob:/file:// temporaire).
      const uri = await avatarFromPickedAsset(asset);
      if (!uri) {
        showAlert('Photo non enregistrée', "Cette image n'a pas pu être lue. Essaie une autre image (JPEG ou PNG).");
        return;
      }
      onEditItem(section, it.id, { avatarUri: uri });
    } catch (e: any) {
      showAlert('Erreur', e?.message ?? "Impossible d'importer la photo");
    }
  };
  const sub = it.linkSubsection ?? 'rapports';
  const kindLabel =
    section === 'links'
      ? MEMORY_LINK_SUBSECTION_META[sub].label
      : null;
  const preview = previewLine(section, it);
  const displayName = it.name;
  // Détail du 🔴 : champs changés par l'IA. Le 🔴 s'efface à l'ouverture (comme avant) ;
  // le détail reste visible tant que la fiche est affichée.
  const [aiSeen, setAiSeen] = useState<{ fields: string[]; isNewSheet: boolean } | null>(null);
  useEffect(() => {
    if (it.isNew) setAiSeen({ fields: it.aiChangedFields ?? [], isNewSheet: it.aiNew === true });
  }, [it.isNew, it.aiChangedFields, it.aiNew]);
  const aiInfo = it.isNew ? { fields: it.aiChangedFields ?? [], isNewSheet: it.aiNew === true } : aiSeen;
  const aiFields = aiInfo?.fields ?? [];
  const aiLabel = (key: string, label: string) => (aiFields.includes(key) ? label + ' 🔴' : label);
  const aiType = aiFields.some((k) => k === 'characterCategory' || k === 'kind' || k === 'linkSubsection');
  const aiSummary = aiInfo?.isNewSheet
    ? 'Nouvelle fiche ajoutée par l’IA'
    : aiFields.length
      ? 'Modifié par l’IA : ' + [...new Set(aiFields.map((k) => MEMORY_TRACKED_FIELDS[k] ?? k))].join(', ')
      : '';

  return (
    <View
      style={{
        backgroundColor: C.bgCard,
        borderWidth: 1,
        borderColor: open ? ACCENT + '66' : C.border,
        borderRadius: Radius.md,
        padding: Spacing.sm,
        marginBottom: Spacing.xs,
      }}
    >
      <Pressable onPress={onToggle} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        {section === 'characters' ? (
          <Pressable
            onPress={(e) => { e?.stopPropagation?.(); void pickAvatar(); }}
            hitSlop={6}
            style={{
              width: 36, height: 36, borderRadius: 18, overflow: 'hidden',
              backgroundColor: it.avatarColor || ACCENT + '55',
              alignItems: 'center', justifyContent: 'center',
              borderWidth: 1, borderColor: C.border,
            }}
            accessibilityLabel="Importer une photo de profil"
          >
            {it.avatarUri ? (
              <Image source={{ uri: it.avatarUri }} style={{ width: 36, height: 36 }} />
            ) : (
              <MaterialIcons name="add-a-photo" size={16} color="#fff" />
            )}
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {section === 'links' && sub === 'accords' ? (
              <Text style={{ fontSize: 14 }}>{it.completed ? '☑️' : '⬜'}</Text>
            ) : null}
            <Text style={{ fontSize: FontSize.body, fontWeight: '700', color: C.textPrimary }} numberOfLines={1}>
              {displayName}
            </Text>
            {it.pinned ? (
              <MaterialIcons name="push-pin" size={14} color={ACCENT} />
            ) : null}
            {it.isNew ? (
              <Text style={{ fontSize: 10, lineHeight: 12 }} accessibilityLabel="Nouveauté">🔴</Text>
            ) : null}
            {kindLabel ? (
              <View style={{
                paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.pill,
                backgroundColor: ACCENT + '18', borderWidth: 1, borderColor: ACCENT + '44',
              }}>
                <Text style={{ fontSize: 9, color: ACCENT, fontWeight: '800' }}>{kindLabel}</Text>
              </View>
            ) : null}
            {it.isPlayerPersona ? (
              <View style={{
                paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.pill,
                backgroundColor: C.bgCardAlt, borderWidth: 1, borderColor: C.border,
              }}>
                <Text style={{ fontSize: 9, color: C.textMuted, fontWeight: '800' }}>PERSONA</Text>
              </View>
            ) : null}
            {it.userEdited ? (
              <View style={{
                paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.pill,
                backgroundColor: C.warning + '22', borderWidth: 1, borderColor: C.warning + '55',
              }}>
                <Text style={{ fontSize: 9, color: C.warning, fontWeight: '800' }}>MODIFIÉ</Text>
              </View>
            ) : null}
          </View>
          {aiSummary ? (
            <Text style={{ fontSize: FontSize.xs, color: C.error, fontWeight: '700', marginTop: 2 }} numberOfLines={open ? undefined : 2}>
              {aiSummary}
            </Text>
          ) : null}
          {!open && preview ? (
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginTop: 2 }} numberOfLines={2}>
              {preview}
            </Text>
          ) : null}
          {it.createdAt ? (
            <Text style={{ fontSize: 9, color: C.textMuted, marginTop: 2, opacity: 0.8 }}>
              Ajouté le {new Date(it.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={(e) => {
            e?.stopPropagation?.();
            if (!onTogglePin(section, it.id) && !it.pinned) {
              showAlert('Limite atteinte', `Tu peux épingler au maximum ${MEMORY_PIN_MAX} infos.`);
            }
          }}
          hitSlop={8}
          accessibilityLabel={it.pinned ? 'Désépingler' : 'Épingler'}
          style={{ padding: 4 }}
        >
          <MaterialIcons
            name={it.pinned ? 'push-pin' : 'push-pin'}
            size={18}
            color={it.pinned ? ACCENT : C.textMuted}
            style={{ transform: [{ rotate: it.pinned ? '0deg' : '45deg' }] }}
          />
        </Pressable>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={C.textMuted} />
      </Pressable>

      {open ? (
        <View style={{ marginTop: Spacing.sm, gap: Spacing.sm }}>
          {section === 'links' && sub === 'accords' ? (
            <Pressable
              onPress={() => onEditItem(section, it.id, { completed: !it.completed })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
            >
              <MaterialIcons
                name={it.completed ? 'check-box' : 'check-box-outline-blank'}
                size={22}
                color={it.completed ? ACCENT : C.textMuted}
              />
              <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: C.textPrimary }}>
                {it.completed ? 'Fait / tenu' : 'À faire'}
              </Text>
            </Pressable>
          ) : null}

          {section === 'persona' ? (
            MEMORY_PERSONA_FICHE_FIELDS.map((f) => (
              <Field
                key={f.key}
                label={aiLabel(f.key, f.label)}
                value={String(it[f.key] ?? '')}
                multiline={f.multiline}
                placeholder={f.placeholder}
                onChange={(v) => onEditItem(section, it.id, { [f.key]: v })}
                C={C}
              />
            ))
          ) : null}

          {section === 'characters' ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <Pressable onPress={() => void pickAvatar()} style={{
                  width: 56, height: 56, borderRadius: 28, overflow: 'hidden',
                  backgroundColor: it.avatarColor || ACCENT + '55',
                  alignItems: 'center', justifyContent: 'center',
                  borderWidth: 1, borderColor: C.border,
                }}>
                  {it.avatarUri ? (
                    <Image source={{ uri: it.avatarUri }} style={{ width: 56, height: 56 }} />
                  ) : (
                    <MaterialIcons name="add-a-photo" size={22} color="#fff" />
                  )}
                </Pressable>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700' }}>PHOTO DE PROFIL</Text>
                  <Pressable onPress={() => void pickAvatar()}>
                    <Text style={{ fontSize: FontSize.sm, color: ACCENT, fontWeight: '700' }}>Importer…</Text>
                  </Pressable>
                  {it.avatarUri ? (
                    <Pressable onPress={() => onEditItem(section, it.id, { avatarUri: null })}>
                      <Text style={{ fontSize: FontSize.xs, color: C.error, fontWeight: '600' }}>Retirer</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
              <Field
                label={aiLabel('name', 'Nom')}
                value={it.name}
                placeholder={MEMORY_FIELD_HELP.name}
                onChange={(v) => onEditItem(section, it.id, { name: v })}
                C={C}
              />
              <View>
                <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>{aiType ? 'TYPE 🔴' : 'TYPE'}</Text>
                <KindChips kind={SECTION_KINDS.characters!} value={SECTION_KINDS.characters!.get(it)} onChange={(k) => onEditItem(section, it.id, SECTION_KINDS.characters!.patch(k))} C={C} />
              </View>
              <View>
                <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>{aiLabel('status', 'STATUT')}</Text>
                <Text style={{ fontSize: 10, color: C.textMuted, marginBottom: 4 }}>{MEMORY_FIELD_HELP.status}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(['vivant', 'mort'] as const).map((st) => {
                    const on = normalizeLifeStatus(it.status) === st;
                    return (
                      <Pressable
                        key={st}
                        onPress={() => onEditItem(section, it.id, { status: st })}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        style={{
                          paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.pill, borderWidth: 1,
                          backgroundColor: on ? ACCENT + '28' : C.bgCardAlt,
                          borderColor: on ? ACCENT + '77' : C.border,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: on ? ACCENT : C.textSecondary }}>{st === 'mort' ? 'Mort' : 'Vivant'}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {MEMORY_CHARACTER_FICHE_FIELDS.map((f) => (
                <Field
                  key={f.key}
                  label={aiLabel(f.key, f.label)}
                  value={String(it[f.key] ?? '')}
                  multiline={f.multiline}
                  numeric={f.key === 'age'}
                  placeholder={f.placeholder}
                  onChange={(v) => onEditItem(section, it.id, { [f.key]: v })}
                  C={C}
                />
              ))}
              <Field
                label={aiLabel('summary', 'Notes')}
                value={it.summary}
                multiline
                onChange={(v) => onEditItem(section, it.id, { summary: v })}
                placeholder={MEMORY_FIELD_HELP.characterNotes}
                C={C}
              />
              <SampleLinesEditor
                label={aiLabel('sampleLines', 'RÉPLIQUES MODÈLES')}
                value={it.sampleLines ?? []}
                onChange={(lines) => onEditItem(section, it.id, { sampleLines: lines })}
                C={C}
              />
            </>
          ) : null}

          {section === 'links' ? (
            <>
              <View>
                <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>{aiType ? 'TYPE 🔴' : 'TYPE'}</Text>
                <LinkKindChips
                  value={sub}
                  onChange={(k) => onEditItem(section, it.id, { linkSubsection: k })}
                  C={C}
                />
              </View>
              {sub === 'evenements' ? (
                MEMORY_EVENT_FICHE_FIELDS.map((f) => (
                  <Field
                    key={f.key}
                    label={aiLabel(f.key, f.label)}
                    value={String(it[f.key] ?? '')}
                    multiline={f.multiline}
                    placeholder={f.placeholder}
                    onChange={(v) => onEditItem(section, it.id, { [f.key]: v })}
                    C={C}
                  />
                ))
              ) : null}
              {sub === 'objets' ? (
                MEMORY_OBJECT_FICHE_FIELDS.map((f) => (
                  <Field
                    key={f.key}
                    label={aiLabel(f.key, f.label)}
                    value={String(it[f.key] ?? '')}
                    multiline={f.multiline}
                    placeholder={f.placeholder}
                    onChange={(v) => onEditItem(section, it.id, { [f.key]: v })}
                    C={C}
                  />
                ))
              ) : null}
              {sub === 'rapports' ? (
                MEMORY_RELATION_FICHE_FIELDS.map((f) => f.key === 'attachmentLevel' ? (
                  <AttachmentSlider
                    key={f.key}
                    label={aiLabel(f.key, f.label)}
                    value={parseAttachmentLevel(it.attachmentLevel) ?? 0}
                    onChange={(n) => onEditItem(section, it.id, { attachmentLevel: String(n) })}
                    C={C}
                  />
                ) : (
                  <Field
                    key={f.key}
                    label={aiLabel(f.key, f.label)}
                    value={String(it[f.key] ?? '')}
                    multiline={f.multiline}
                    placeholder={f.placeholder}
                    onChange={(v) => onEditItem(section, it.id, { [f.key]: v })}
                    C={C}
                  />
                ))
              ) : null}
              {sub === 'accords' ? (
                <>
                  <Field
                    label={aiLabel('name', 'Nom')}
                    value={it.name}
                    placeholder={MEMORY_FIELD_HELP.name}
                    onChange={(v) => onEditItem(section, it.id, { name: v })}
                    C={C}
                  />
                  {MEMORY_ACCORD_FICHE_FIELDS.map((f) => (
                    <Field
                      key={f.key}
                      label={aiLabel(f.key, f.label)}
                      value={String(it[f.key] ?? '')}
                      multiline={f.multiline}
                      placeholder={f.placeholder}
                      onChange={(v) => onEditItem(section, it.id, { [f.key]: v })}
                      C={C}
                    />
                  ))}
                </>
              ) : null}
            </>
          ) : null}

          {section === 'places' || section === 'factions' ? (
            <>
              <Field
                label={aiLabel('name', 'Nom')}
                value={it.name}
                placeholder={MEMORY_FIELD_HELP.name}
                onChange={(v) => onEditItem(section, it.id, { name: v })}
                C={C}
              />
              {SECTION_KINDS[section] ? (
                <View>
                  <Text style={{ fontSize: 10, color: C.textMuted, fontWeight: '700', marginBottom: 4 }}>{aiType ? 'TYPE 🔴' : 'TYPE'}</Text>
                  <KindChips kind={SECTION_KINDS[section]!} value={SECTION_KINDS[section]!.get(it)} onChange={(k) => onEditItem(section, it.id, SECTION_KINDS[section]!.patch(k))} C={C} />
                </View>
              ) : null}
              <Field
                label={aiLabel('summary', 'Résumé')}
                value={it.summary}
                multiline
                onChange={(v) => onEditItem(section, it.id, { summary: v })}
                placeholder={section === 'places' ? MEMORY_FIELD_HELP.placeSummary : MEMORY_FIELD_HELP.factionSummary}
                C={C}
              />
              {section === 'factions' ? (
                <FactionMembersPicker it={it} onChange={(members) => onEditItem(section, it.id, { members })} C={C} />
              ) : null}
            </>
          ) : null}

          <RelatedItems it={it} C={C} />

          <Pressable
            onPress={() => onRemove(section, it.id)}
            style={({ pressed }) => [{
              alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4,
              paddingVertical: 6, paddingHorizontal: 8,
            }, pressed && { opacity: 0.7 }]}
          >
            <MaterialIcons name="delete-outline" size={16} color={C.error} />
            <Text style={{ fontSize: FontSize.xs, color: C.error, fontWeight: '700' }}>Supprimer</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function SectionBlock({
  section,
  items,
  C,
  expandedId,
  setExpandedId,
  onEditItem,
  onRemove,
  onAdd,
  onMarkSeen,
  onTogglePin,
  linkFilter,
  setLinkFilter,
}: {
  section: MemorySectionId;
  items: SimulationMemoryItem[];
  C: ReturnType<typeof useThemeColors>;
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
  onEditItem: Props['onEditItem'];
  onRemove: Props['onRemove'];
  onAdd: Props['onAdd'];
  onMarkSeen: Props['onMarkSeen'];
  onTogglePin: Props['onTogglePin'];
  linkFilter: MemoryLinkSubsection | 'all';
  setLinkFilter: (v: MemoryLinkSubsection | 'all') => void;
}) {
  const meta = MEMORY_SECTION_META[section];
  const kind = SECTION_KINDS[section];
  const [localFilter, setLocalFilter] = useState<string>('all');
  const kindFilter: string = section === 'links' ? linkFilter : localFilter;
  const setKindFilter = (v: string) => (section === 'links' ? setLinkFilter(v as any) : setLocalFilter(v));
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');

  const filtered = useMemo(() => {
    if (kind && kindFilter !== 'all') {
      return items.filter((it) => kind.get(it) === kindFilter);
    }
    return items;
  }, [items, kind, kindFilter]);

  const groups: { key: string; label: string; list: SimulationMemoryItem[] }[] = useMemo(() => {
    if (kind && kindFilter === 'all') {
      return kind.keys.map((k) => ({
        key: k,
        label: kind.label(k),
        list: items.filter((it) => kind.get(it) === k),
      })).filter((g) => g.list.length > 0);
    }
    return [{ key: 'flat', label: '', list: filtered }];
  }, [kind, kindFilter, items, filtered]);

  const commitAdd = () => {
    if (draftName.trim()) {
      onAdd(
        section,
        draftName.trim(),
        kind && kindFilter !== 'all' ? kind.patch(kindFilter) : (section === 'links' ? { linkSubsection: 'rapports' } : undefined),
      );
    }
    setDraftName('');
    setAdding(false);
  };

  return (
    <View style={{ marginBottom: Spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm }}>
        <View style={{
          width: 32, height: 32, borderRadius: Radius.sm,
          backgroundColor: ACCENT + '22', alignItems: 'center', justifyContent: 'center',
        }}>
          <MaterialIcons name={meta.icon as any} size={18} color={ACCENT} />
        </View>
        <Text style={{ flex: 1, fontSize: FontSize.md, fontWeight: '800', color: C.textPrimary }}>
          {meta.label}
          {items.some((it) => it.isNew) ? ' 🔴' : ''}
        </Text>
        <Text style={{ fontSize: FontSize.xs, color: C.textMuted, fontWeight: '700' }}>{items.length}</Text>
      </View>

      {kind ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginBottom: Spacing.sm, flexGrow: 0 }}
          contentContainerStyle={{ alignItems: 'center', gap: 6, paddingVertical: 4, minHeight: 40 }}
        >
            <Pressable
              onPress={() => setKindFilter('all')}
              style={{
                paddingHorizontal: 12, paddingVertical: 8, minHeight: 32, borderRadius: Radius.pill,
                backgroundColor: kindFilter === 'all' ? ACCENT + '28' : C.bgCardAlt,
                borderWidth: 1, borderColor: kindFilter === 'all' ? ACCENT + '77' : C.border,
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: '700', color: kindFilter === 'all' ? ACCENT : C.textSecondary, includeFontPadding: false }}>Tout</Text>
            </Pressable>
            {kind.keys.map((k) => {
              const on = kindFilter === k;
              const n = items.filter((it) => kind.get(it) === k).length;
              return (
                <Pressable
                  key={k}
                  onPress={() => setKindFilter(k)}
                  style={{
                    paddingHorizontal: 12, paddingVertical: 8, minHeight: 32, borderRadius: Radius.pill,
                    backgroundColor: on ? ACCENT + '28' : C.bgCardAlt,
                    borderWidth: 1, borderColor: on ? ACCENT + '77' : C.border,
                    alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: '700', color: on ? ACCENT : C.textSecondary, includeFontPadding: false }}>
                    {kind.label(k)}{n ? ` · ${n}` : ''}
                  </Text>
                </Pressable>
              );
            })}
        </ScrollView>
      ) : null}

      {items.length === 0 ? (
        <Text style={{ fontSize: FontSize.sm, color: C.textMuted, marginBottom: Spacing.sm, lineHeight: 18 }}>
          {meta.empty}
        </Text>
      ) : null}

      {groups.map((g) => (
        <View key={g.key} style={{ marginBottom: g.label ? Spacing.sm : 0 }}>
          {g.label ? (
            <Text style={{
              fontSize: FontSize.xs, fontWeight: '800', color: ACCENT,
              letterSpacing: 0.5, marginBottom: 6, marginTop: 4,
            }}>
              {g.label.toUpperCase()}
            </Text>
          ) : null}
          {g.list.length === 0 ? (
            <Text style={{ fontSize: FontSize.xs, color: C.textMuted, marginBottom: 6 }}>Aucune entrée</Text>
          ) : null}
          {g.list.map((it) => (
            <ItemCard
              key={it.id}
              section={section}
              it={it}
              open={expandedId === it.id}
              onToggle={() => {
                if (expandedId === it.id) {
                  setExpandedId(null);
                } else {
                  setExpandedId(it.id);
                  if (it.isNew) onMarkSeen(section, it.id);
                }
              }}
              onEditItem={onEditItem}
              onRemove={onRemove}
              onTogglePin={onTogglePin}
              C={C}
            />
          ))}
        </View>
      ))}

      {adding ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.xs }}>
          <TextInput
            value={draftName}
            onChangeText={setDraftName}
            placeholder={MEMORY_FIELD_HELP.newItemName}
            placeholderTextColor={C.textMuted}
            autoFocus
            onSubmitEditing={commitAdd}
            style={{
              flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: Radius.sm,
              paddingHorizontal: Spacing.sm, paddingVertical: 8,
              color: C.textPrimary, backgroundColor: C.bgCardAlt, fontSize: FontSize.body,
            }}
          />
          <Pressable onPress={commitAdd} style={{ padding: 8 }}>
            <MaterialIcons name="check" size={22} color={ACCENT} />
          </Pressable>
          <Pressable onPress={() => { setAdding(false); setDraftName(''); }} style={{ padding: 8 }}>
            <MaterialIcons name="close" size={22} color={C.textMuted} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={() => setAdding(true)}
          style={({ pressed }) => [{
            flexDirection: 'row', alignItems: 'center', gap: 6,
            paddingVertical: 10, paddingHorizontal: Spacing.sm, marginTop: 4,
          }, pressed && { opacity: 0.7 }]}
        >
          <MaterialIcons name="add-circle-outline" size={18} color={ACCENT} />
          <Text style={{ fontSize: FontSize.sm, color: ACCENT, fontWeight: '700' }}>{meta.addLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function SimulationMemoryScreen({
  memory, generating, focusItemId, personaBaseHint, onClose, onRefresh, onEditItem, onAdd, onRemove, onMarkSeen, onTogglePin, refreshError,
}: Props) {
  const C = useThemeColors();
  const [expandedId, setExpandedId] = useState<string | null>(focusItemId ?? null);
  const [tab, setTab] = useState<MemorySectionId | 'all'>('all');
  const [linkFilter, setLinkFilter] = useState<MemoryLinkSubsection | 'all'>('all');
  const [personaHintOpen, setPersonaHintOpen] = useState(false);
  const personaHintPreview = useMemo(() => clipAtWord(personaBaseHint ?? '', 360), [personaBaseHint]);

  // Anciennes photos enregistrées en pleine taille (plusieurs Mo) : réduites une
  // fois à l'ouverture, pour alléger la sauvegarde et la synchronisation.
  const shrunkRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const section of ['persona', 'characters'] as MemorySectionId[]) {
        for (const it of memory[section] ?? []) {
          const uri = it.avatarUri;
          if (!uri || shrunkRef.current.has(it.id)) continue;
          if (!isOversizedAvatar(uri) && isPersistentImageUri(uri)) continue;
          shrunkRef.current.add(it.id);
          const small = await shrinkToAvatar(uri);
          if (cancelled) return;
          if (small && small.length < uri.length) onEditItem(section, it.id, { avatarUri: small }, { silent: true });
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory]);

  useEffect(() => {
    if (!focusItemId) return;
    setExpandedId(focusItemId);
    for (const s of ['persona', 'characters', 'links', 'places', 'factions'] as MemorySectionId[]) {
      const hit = memory[s].find((it) => it.id === focusItemId);
      if (hit?.isNew) {
        onMarkSeen(s, focusItemId);
        break;
      }
    }
  }, [focusItemId]);

  const sections = useMemo(() => {
    const all: MemorySectionId[] = ['persona', 'characters', 'links', 'places', 'factions'];
    return tab === 'all' ? all : [tab];
  }, [tab]);

  const relationsValue = useMemo(() => ({
    memory,
    openItem: (id: string) => { setTab('all'); setExpandedId(id); },
  }), [memory]);

  return (
    <RelationsContext.Provider value={relationsValue}>
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
        paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
        borderBottomWidth: 1, borderBottomColor: C.border,
      }}>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => [{
            width: 38, height: 38, borderRadius: 19,
            alignItems: 'center', justifyContent: 'center', backgroundColor: C.bgCardAlt,
          }, pressed && { opacity: 0.7 }]}
          accessibilityLabel="Fermer la mémoire"
        >
          <MaterialIcons name="arrow-back" size={22} color={C.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: FontSize.md, fontWeight: '800', color: C.textPrimary }}>Mémoire</Text>
          <Text style={{ fontSize: FontSize.xs, color: ACCENT, fontWeight: '700', letterSpacing: 0.4 }}>
            ROLEPLAY · MAJ sur [[wikilinks]]
            {' · '}📌 {countPinnedMemory(memory)}/{MEMORY_PIN_MAX}
          </Text>
        </View>
        <Pressable
          onPress={onRefresh}
          disabled={generating}
          style={({ pressed }) => [{
            flexDirection: 'row', alignItems: 'center', gap: 4,
            paddingHorizontal: 10, paddingVertical: 8, borderRadius: Radius.pill,
            backgroundColor: ACCENT + '22', borderWidth: 1, borderColor: ACCENT + '55',
            opacity: generating ? 0.6 : 1,
          }, pressed && { opacity: 0.75 }]}
          accessibilityLabel="Rafraîchir la mémoire"
        >
          {generating ? (
            <ActivityIndicator size="small" color={ACCENT} />
          ) : (
            <MaterialIcons name="auto-awesome" size={16} color={ACCENT} />
          )}
          <Text style={{ fontSize: FontSize.xs, color: ACCENT, fontWeight: '800' }}>
            {generating ? 'Génération…' : 'Rafraîchir'}
          </Text>
        </Pressable>
      </View>

      {refreshError ? (
        <View style={{
          marginHorizontal: Spacing.md, marginBottom: Spacing.xs,
          paddingHorizontal: Spacing.sm, paddingVertical: 8,
          borderRadius: Radius.sm, backgroundColor: C.error + '18', borderWidth: 1, borderColor: C.error + '55',
        }}>
          <Text style={{ fontSize: FontSize.xs, color: C.error, fontWeight: '600', lineHeight: 16 }}>
            {refreshError}
          </Text>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // flexShrink 0 + hauteur mini : sans ça, sur web/Android la liste verticale
        // en dessous écrasait la barre d'onglets (pills rognées par le haut).
        style={{ flexGrow: 0, flexShrink: 0, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.border }}
        contentContainerStyle={{
          flexGrow: 0,
          alignItems: 'center',
          paddingHorizontal: Spacing.md,
          paddingVertical: 10,
          gap: Spacing.xs,
          minHeight: 48,
        }}
      >
          {([
            { id: 'all' as const, label: 'Tout' },
            { id: 'persona' as const, label: 'Persona' },
            { id: 'characters' as const, label: 'Personnages' },
            { id: 'links' as const, label: 'Liens' },
            { id: 'places' as const, label: 'Map' },
            { id: 'factions' as const, label: 'Factions' },
          ]).map((t) => {
            const on = tab === t.id;
            const hasNew = t.id === 'all'
              ? (memory.persona.some((it) => it.isNew)
                || memory.characters.some((it) => it.isNew)
                || memory.links.some((it) => it.isNew)
                || memory.places.some((it) => it.isNew)
                || memory.factions.some((it) => it.isNew))
              : memory[t.id].some((it) => it.isNew);
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  minHeight: 34,
                  borderRadius: Radius.pill,
                  backgroundColor: on ? ACCENT + '22' : C.bgCardAlt,
                  borderWidth: 1, borderColor: on ? ACCENT + '66' : C.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: FontSize.xs,
                    lineHeight: 18,
                    fontWeight: '700',
                    color: on ? ACCENT : C.textSecondary,
                    includeFontPadding: false,
                  }}
                >
                  {t.label}{hasNew ? ' 🔴' : ''}
                </Text>
              </Pressable>
            );
          })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xl * 2 }}
        keyboardShouldPersistTaps="handled"
      >
        {generating && !memory.initialized ? (
          <View style={{ alignItems: 'center', paddingVertical: Spacing.xl, gap: Spacing.sm }}>
            <ActivityIndicator size="large" color={ACCENT} />
            <Text style={{ color: C.textSecondary, textAlign: 'center' }}>
              Génération initiale de la mémoire…
            </Text>
          </View>
        ) : null}

        {(tab === 'all' || tab === 'persona') && personaBaseHint ? (
          <View style={{
            marginBottom: Spacing.md, padding: Spacing.sm, borderRadius: Radius.md,
            backgroundColor: ACCENT + '14', borderWidth: 1, borderColor: ACCENT + '44',
          }}>
            <Text style={{ fontSize: FontSize.xs, fontWeight: '800', color: ACCENT, marginBottom: 4 }}>
              PERSONA DE BASE (référence — ne pas dupliquer)
            </Text>
            <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, lineHeight: 16 }}>
              {personaHintOpen ? personaBaseHint.trim() : personaHintPreview.text}
            </Text>
            {personaHintPreview.clipped ? (
              <Pressable onPress={() => setPersonaHintOpen((v) => !v)} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                <Text style={{ fontSize: FontSize.xs, color: ACCENT, fontWeight: '700' }}>
                  {personaHintOpen ? 'Réduire' : 'Voir tout'}
                </Text>
              </Pressable>
            ) : null}
            <Text style={{ fontSize: 10, color: C.textMuted, marginTop: 6 }}>
              Ci-dessous : uniquement les faits appris en RP, différents de ces infos.
            </Text>
          </View>
        ) : null}

        {sections.map((section) => (
          <SectionBlock
            key={section}
            section={section}
            items={(section === 'characters'
              ? memory.characters.filter((c) => !c.isPlayerPersona)
              : memory[section]
            ).slice().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))}
            C={C}
            expandedId={expandedId}
            setExpandedId={setExpandedId}
            onEditItem={onEditItem}
            onRemove={onRemove}
            onAdd={onAdd}
            onMarkSeen={onMarkSeen}
            onTogglePin={onTogglePin}
            linkFilter={linkFilter}
            setLinkFilter={setLinkFilter}
          />
        ))}

        {memory.lastUpdatedAt ? (
          <Text style={{ fontSize: 10, color: C.textMuted, textAlign: 'center', marginTop: Spacing.md }}>
            Dernière MAJ : {new Date(memory.lastUpdatedAt).toLocaleString('fr-FR')}
            {' · '}
            {memory.messageCountAtLastUpdate} message(s) pris en compte
          </Text>
        ) : null}
      </ScrollView>

      <Modal visible={generating && memory.initialized} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: '#0006', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{
            backgroundColor: C.bgCard, padding: Spacing.lg, borderRadius: Radius.lg,
            alignItems: 'center', gap: Spacing.sm, minWidth: 200,
          }}>
            <ActivityIndicator color={ACCENT} />
            <Text style={{ color: C.textPrimary, fontWeight: '700' }}>Mise à jour…</Text>
            <Text style={{ color: C.textMuted, fontSize: FontSize.xs, textAlign: 'center' }}>
              Les entrées modifiées à la main sont préservées
            </Text>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
    </RelationsContext.Provider>
  );
}
