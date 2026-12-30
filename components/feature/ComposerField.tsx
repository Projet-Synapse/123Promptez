// Champ de saisie isolé : son texte vit dans composerStore, donc taper ne
// re-rend que ce composant (et le compteur / bouton Envoyer abonnés), pas la
// liste des messages de l'écran de conversation.
import React, { forwardRef, useCallback, useSyncExternalStore } from 'react';
import { Platform, Text, TextInput, type StyleProp, type TextStyle } from 'react-native';
import { composerStore } from '@/services/composerStore';

export function useComposerText(): string {
  return useSyncExternalStore(composerStore.subscribe, composerStore.get, composerStore.get);
}

/** Vrai seulement quand le champ est vide / non vide change (pas à chaque frappe). */
export function useComposerHasText(): boolean {
  const get = useCallback(() => composerStore.get().trim().length > 0, []);
  return useSyncExternalStore(composerStore.subscribe, get, get);
}

interface ComposerTextInputProps {
  onTextChange: (next: string) => void;
  /** Transforme la valeur avant enregistrement (ex. limite de caractères RP). */
  transform?: (v: string) => string;
  onSubmit?: () => void;
  placeholder?: string;
  placeholderTextColor?: string;
  maxLength?: number;
  style?: StyleProp<TextStyle>;
  editable?: boolean;
}

export const ComposerTextInput = forwardRef<TextInput, ComposerTextInputProps>(function ComposerTextInput(
  { onTextChange, transform, onSubmit, placeholder, placeholderTextColor, maxLength, style, editable },
  ref,
) {
  const value = useComposerText();
  return (
    <TextInput
      ref={ref}
      style={style}
      value={value}
      editable={editable}
      onChangeText={(v) => {
        const next = transform ? transform(v) : v;
        composerStore.set(next);
        onTextChange(next);
      }}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      multiline
      maxLength={maxLength}
      onKeyPress={Platform.OS === 'web' ? (e: any) => {
        // Entrée envoie le message, Maj+Entrée insère un saut de ligne (évite un clic à chaque message)
        const composing = e?.nativeEvent?.isComposing ?? e?.isComposing;
        if (e?.key === 'Enter' && !e?.shiftKey && !composing) {
          e.preventDefault?.();
          onSubmit?.();
        }
      } : undefined}
    />
  );
});

export function ComposerCounter({ max, style, limitColor, normalColor }: {
  max: number;
  style?: StyleProp<TextStyle>;
  limitColor: string;
  normalColor: string;
}) {
  const length = useSyncExternalStore(
    composerStore.subscribe,
    () => composerStore.get().length,
    () => composerStore.get().length,
  );
  return (
    <Text style={[style, { color: length >= max ? limitColor : normalColor }]}>
      {length}/{max}
    </Text>
  );
}

