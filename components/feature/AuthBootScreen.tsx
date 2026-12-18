import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useThemeColors } from '@/hooks/useThemeColors';

/** Écran d'attente sobre pendant la restauration de la session (jamais le formulaire de connexion). */
export function AuthBootScreen() {
  const C = useThemeColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }} accessibilityLabel="Chargement de la session">
      <ActivityIndicator size="large" color={C.accent} />
    </View>
  );
}
