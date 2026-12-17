import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useBot } from '@/hooks/useBot';
import { useAppData } from '@/contexts/AppDataContext';
import { secretStorageKind } from '@/services/secretStore';
import { missingKeyKind } from '@/services/missingKey';

/**
 * Au démarrage, si la clé nécessaire à l'IA choisie est absente du coffre local
 * (Android / desktop), invite à la saisir dans Paramètres ▸ Config IA, au lieu
 * de laisser apparaître une erreur brute au premier envoi.
 * Pas sur le web navigateur : la clé y est volontairement gardée pour la session seulement.
 */
export function MissingKeyBanner() {
  const { bot, secretsLoaded } = useBot();
  const { isDataLoaded } = useAppData();
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);
  const [ready, setReady] = useState(false);

  // Laisse le profil cloud s'appliquer après son chargement.
  useEffect(() => {
    if (!secretsLoaded || !isDataLoaded) return;
    const t = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(t);
  }, [secretsLoaded, isDataLoaded]);

  if (!ready || dismissed) return null;
  if (Platform.OS === 'web' && secretStorageKind() === 'session') return null;
  const kind = missingKeyKind(bot as any);
  if (!kind) return null;

  const text = kind === 'local'
    ? 'Aucune clé n’est enregistrée pour ton IA locale sur cet appareil.'
    : 'Ta clé API est absente sur cet appareil.';
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#1E3A8A', paddingVertical: 8, paddingHorizontal: 12, zIndex: 600, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ color: '#fff', fontSize: 12, flex: 1 }}>{text} Tu peux la saisir dans Paramètres ▸ Config IA.</Text>
      <Pressable onPress={() => router.push('/settings?section=aiConfig' as any)} accessibilityRole="button" accessibilityLabel="Ouvrir Config IA" style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#fff' }}>
        <Text style={{ color: '#1E3A8A', fontSize: 12, fontWeight: '700' }}>Config IA</Text>
      </Pressable>
      <Pressable onPress={() => setDismissed(true)} accessibilityRole="button" accessibilityLabel="Fermer le message" style={{ paddingHorizontal: 6 }}>
        <Text style={{ color: '#fff', fontSize: 16 }}>×</Text>
      </Pressable>
    </View>
  );
}
