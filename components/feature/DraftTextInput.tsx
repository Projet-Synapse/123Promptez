import React, { useEffect, useRef, useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

/**
 * Champ texte « brouillon local » pour les données normalisées à chaque
 * enregistrement (mémoire, inventaire, compétences…).
 *
 * Ces normalisations retirent les espaces et sauts de ligne en début / fin
 * (trim) et re-découpent les listes. Si la valeur affichée venait directement
 * du stockage, chaque frappe revenait « nettoyée » : impossible d'ajouter une
 * espace avant le mot suivant, ni de sauter une ligne en fin de texte.
 *
 * Ici, pendant la saisie, le champ affiche ce que l'utilisatrice tape, tel quel.
 * Le stockage reçoit la même valeur brute (il la normalise comme avant).
 * Quand le champ perd le focus, ou quand la valeur stockée change depuis
 * l'extérieur (IA, autre écran), l'affichage revient à la valeur stockée,
 * donc nettoyée.
 */
export function DraftTextInput({
  value,
  onChangeText,
  onBlur,
  onFocus,
  ...rest
}: TextInputProps & { value: string; onChangeText: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    // Pendant la saisie, la valeur stockée est la version normalisée de ce
    // qu'on tape : ne jamais la réinjecter dans le champ.
    if (!focused.current) setDraft(value);
  }, [value]);

  return (
    <TextInput
      {...rest}
      value={draft}
      onFocus={(e) => {
        focused.current = true;
        onFocus?.(e);
      }}
      onChangeText={(v) => {
        setDraft(v);
        onChangeText(v);
      }}
      onBlur={(e) => {
        focused.current = false;
        setDraft(value);
        onBlur?.(e);
      }}
    />
  );
}
