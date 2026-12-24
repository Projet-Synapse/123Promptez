import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { ChatAttachmentRef } from '@/contexts/BotContext';
import { getCachedChatAttachment, loadChatAttachment } from '@/services/attachmentStorage';
import type { LegacyImageBadge } from '@/services/attachmentExtract';
import { useThemeColors } from '@/contexts/ThemeContext';
import { FontSize, Radius, Spacing } from '@/constants/theme';

function formatSize(bytes: number): string {
  if (!bytes || bytes < 1024) return bytes ? bytes + ' o' : '';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' Ko';
  return (bytes / (1024 * 1024)).toFixed(1) + ' Mo';
}

function ImageThumb({
  item,
  compact,
  onRemove,
  onPreview,
}: {
  item: ChatAttachmentRef;
  compact: boolean;
  onRemove?: (id: string) => void;
  onPreview: (dataUrl: string, name: string) => void;
}) {
  const C = useThemeColors();
  const cachedUrl = getCachedChatAttachment(item.id)?.dataUrl ?? null;
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null);
  const dataUrl = cachedUrl ?? (loaded?.id === item.id ? loaded.url : null);
  const missing = !cachedUrl && loaded?.id === item.id && loaded.url === null;

  useEffect(() => {
    if (cachedUrl) return;
    let alive = true;
    void loadChatAttachment(item.id).then((stored) => {
      if (!alive) return;
      setLoaded({ id: item.id, url: stored?.dataUrl ?? null });
    });
    return () => { alive = false; };
  }, [item.id, cachedUrl]);

  const size = compact ? 54 : 124;

  return (
    <View style={[styles.thumbWrap, { borderColor: C.border, backgroundColor: C.bgCard }]}>
      {dataUrl ? (
        <Pressable onPress={() => onPreview(dataUrl, item.name)} accessibilityRole="button" accessibilityLabel={'Voir ' + item.name}>
          <Image source={{ uri: dataUrl }} style={{ width: size, height: size, borderRadius: Radius.sm }} resizeMode="cover" />
        </Pressable>
      ) : (
        <View style={[styles.thumbFallback, { width: size, height: size }]}>
          <MaterialIcons name="image" size={compact ? 18 : 24} color={C.textMuted} />
          <Text style={{ fontSize: 10, color: C.textMuted, textAlign: 'center' }} numberOfLines={2}>
            {missing ? 'Autre appareil' : item.name}
          </Text>
        </View>
      )}
      {onRemove ? (
        <Pressable
          onPress={() => onRemove(item.id)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={'Retirer ' + item.name}
          style={[styles.thumbRemove, { backgroundColor: C.bgCard, borderColor: C.border }]}
        >
          <MaterialIcons name="close" size={12} color={C.textPrimary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function AttachmentChips({
  items,
  onRemove,
  variant = 'bubble',
}: {
  items: readonly ChatAttachmentRef[];
  onRemove?: (id: string) => void;
  variant?: 'composer' | 'bubble';
}) {
  const C = useThemeColors();
  const [preview, setPreview] = useState<{ dataUrl: string; name: string } | null>(null);
  if (items.length === 0) return null;
  const compact = variant === 'composer' || Boolean(onRemove);

  return (
    <>
      <View style={[styles.row, variant === 'composer' ? styles.composerRow : styles.bubbleRow]}>
        {items.map((item) => {
          if (item.kind === 'image') {
            return (
              <ImageThumb
                key={item.id}
                item={item}
                compact={compact}
                onRemove={onRemove}
                onPreview={(dataUrl, name) => setPreview({ dataUrl, name })}
              />
            );
          }
          const sizeTxt = item.size > 0 ? ' (' + formatSize(item.size) + ')' : '';
          return (
            <View
              key={item.id}
              style={[
                styles.fileChip,
                variant === 'bubble'
                  ? { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.28)' }
                  : { backgroundColor: C.primary + '18', borderColor: C.primary + '44' },
              ]}
            >
              <MaterialIcons name="description" size={14} color={variant === 'bubble' ? '#FFFFFF' : C.primary} />
              <Text
                style={{
                  fontSize: FontSize.xs,
                  color: variant === 'bubble' ? '#FFFFFF' : C.primary,
                  fontWeight: '600',
                  maxWidth: 180,
                }}
                numberOfLines={1}
              >
                {item.name}{sizeTxt}
              </Text>
              {onRemove ? (
                <Pressable onPress={() => onRemove(item.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={'Retirer ' + item.name}>
                  <MaterialIcons name="close" size={14} color={C.primary} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>

      {preview ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setPreview(null)}>
          <Pressable style={styles.modalBackdrop} onPress={() => setPreview(null)}>
            <View style={[styles.modalCard, { backgroundColor: C.bgCard, borderColor: C.border }]}>
              <Image source={{ uri: preview.dataUrl }} style={styles.modalImg} resizeMode="contain" />
              <Text style={{ color: C.textPrimary, fontSize: FontSize.xs, marginTop: Spacing.sm }} numberOfLines={1}>
                {preview.name}
              </Text>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

export function LegacyImageBadges({ items }: { items: readonly LegacyImageBadge[] }) {
  if (items.length === 0) return null;
  return (
    <View style={[styles.row, styles.bubbleRow]}>
      {items.map((img, i) => {
        const showInline = img.uri && /^data:image\//i.test(img.uri);
        return showInline ? (
          <Image key={i} source={{ uri: img.uri }} style={{ width: 120, height: 120, borderRadius: Radius.sm }} resizeMode="cover" />
        ) : (
          <View
            key={i}
            style={[
              styles.fileChip,
              { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.28)' },
            ]}
          >
            <MaterialIcons name="image" size={14} color="#FFFFFF" />
            <Text style={{ fontSize: FontSize.xs, color: '#FFFFFF', fontWeight: '600', maxWidth: 200 }} numberOfLines={1}>
              {img.name}{img.dimensions ? ' (' + img.dimensions + ')' : ''}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    alignItems: 'center',
  },
  composerRow: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  bubbleRow: {
    marginBottom: Spacing.xs,
  },
  thumbWrap: {
    position: 'relative',
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 2,
  },
  thumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    gap: 2,
  },
  thumbRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    maxWidth: '92%',
    maxHeight: '88%',
    alignItems: 'center',
  },
  modalImg: {
    width: 480,
    height: 480,
    maxWidth: '100%',
    maxHeight: '75%',
  },
});
