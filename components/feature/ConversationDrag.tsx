// ConversationDrag — glisser-déposer des conversations de l'historique.
//
// PC (web / Electron) : la poignée ⋮⋮ (ou la ligne) est « draggable » HTML5 ;
// la ligne survolée montre un trait d'insertion au-dessus ou au-dessous.
// Android / tactile : PanResponder sur la poignée ⋮⋮ seulement, donc le
// défilement normal de la liste n'est jamais bloqué ; le défilement n'est
// suspendu que pendant un glisser actif.
//
// Aucune dépendance nouvelle : PanResponder (React Native) et drag & drop HTML5.
import React, { useMemo, useRef } from 'react';
import { PanResponder, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

export interface DragItem {
  wsId: string;
  convId: string;
  pinned: boolean;
  index: number;
}

export interface RowLayout { y: number; height: number }

const IS_WEB = Platform.OS === 'web';

/** Poignée de déplacement ⋮⋮. */
export function DragHandle({
  item, color, active, onTouchStart, onTouchMove, onTouchEnd, onWebDragStart, onWebDragEnd,
}: {
  item: DragItem;
  color: string;
  active: boolean;
  onTouchStart: (item: DragItem, pageY: number) => void;
  onTouchMove: (pageY: number) => void;
  onTouchEnd: (commit: boolean) => void;
  onWebDragStart: (item: DragItem) => void;
  onWebDragEnd: () => void;
}) {
  const itemRef = useRef(item);
  itemRef.current = item;
  const cb = useRef({ onTouchStart, onTouchMove, onTouchEnd });
  cb.current = { onTouchStart, onTouchMove, onTouchEnd };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !IS_WEB,
    onMoveShouldSetPanResponder: () => !IS_WEB,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => cb.current.onTouchStart(itemRef.current, e.nativeEvent.pageY),
    onPanResponderMove: (_e, g) => cb.current.onTouchMove(g.moveY),
    onPanResponderRelease: () => cb.current.onTouchEnd(true),
    onPanResponderTerminate: () => cb.current.onTouchEnd(false),
  }), []);

  const webProps: any = IS_WEB ? {
    draggable: true,
    onDragStart: (e: any) => {
      e?.stopPropagation?.();
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.convId);
      } catch { /* ignore */ }
      onWebDragStart(item);
    },
    onDragEnd: () => onWebDragEnd(),
  } : {};

  return (
    <View
      {...(IS_WEB ? {} : pan.panHandlers)}
      {...webProps}
      accessibilityLabel="Déplacer la conversation"
      // @ts-ignore style web
      style={{ paddingVertical: 6, paddingHorizontal: 2, justifyContent: 'center', opacity: active ? 1 : 0.55, ...(IS_WEB ? { cursor: active ? 'grabbing' : 'grab' } : {}) } as StyleProp<ViewStyle>}
    >
      <MaterialIcons name="drag-indicator" size={18} color={color} />
    </View>
  );
}

/**
 * Dépôt web : react-native-web ne transmet pas onDragOver / onDrop, on pose donc
 * les écouteurs DOM directement sur l'élément de la ligne (via sa ref).
 */
export function useWebDropTarget(
  ref: React.RefObject<any>,
  enabled: boolean,
  onOver: (after: boolean) => void,
  onDrop: () => void,
) {
  const cb = useRef({ onOver, onDrop });
  cb.current = { onOver, onDrop };
  React.useEffect(() => {
    if (!IS_WEB || !enabled) return;
    const node: any = ref.current;
    const el: HTMLElement | null = node && typeof node.addEventListener === 'function' ? node : node?.getScrollableNode?.() ?? null;
    if (!el) return;
    const over = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const rect = el.getBoundingClientRect();
      cb.current.onOver(e.clientY > rect.top + rect.height / 2);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      cb.current.onDrop();
    };
    el.addEventListener('dragover', over);
    el.addEventListener('drop', drop);
    return () => {
      el.removeEventListener('dragover', over);
      el.removeEventListener('drop', drop);
    };
  }, [ref, enabled]);
}

export const conversationDragIsWeb = IS_WEB;

/** Conteneur d'une ligne : zone de dépôt web (sans effet sur tactile). */
export function DropTarget({ enabled, onOver, onDrop, onLayout, children }: {
  enabled: boolean;
  onOver: (after: boolean) => void;
  onDrop: () => void;
  onLayout?: (e: any) => void;
  children: React.ReactNode;
}) {
  const ref = useRef<any>(null);
  useWebDropTarget(ref, enabled, onOver, onDrop);
  return <View ref={ref} onLayout={onLayout}>{children}</View>;
}
