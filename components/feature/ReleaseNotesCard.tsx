// ReleaseNotesCard — « Nouveautés » affiché sous le détecteur de mise à jour
// (Paramètres ▸ À propos), à la façon d'un journal : charge les notes de toutes
// les versions comprises entre la version installée et la dernière (CHANGELOG.md
// puis release GitHub en secours) et les liste par sections.
import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, Pressable, Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useThemeColors } from '@/hooks/useThemeColors';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import { fetchReleaseNotes, type ReleaseNotesResult } from '@/services/releaseNotes';

type Props = {
  currentVersion: string;
  latestVersion: string;
};

const FALLBACK_RELEASES_URL = 'https://github.com/Projet-Synapse/123Promptez/releases';

export function ReleaseNotesCard({ currentVersion, latestVersion }: Props) {
  const C = useThemeColors();
  const [result, setResult] = useState<ReleaseNotesResult | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setResult(null);
    setFailed(false);
    fetchReleaseNotes(currentVersion, latestVersion)
      .then(r => { if (alive) setResult(r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [currentVersion, latestVersion]);

  const entries = result?.entries ?? [];
  const releasesUrl = result?.url ?? FALLBACK_RELEASES_URL;

  return (
    <View
      style={{
        backgroundColor: C.bgCardAlt, borderRadius: Radius.md, borderWidth: 1,
        borderColor: C.accent + '33', padding: Spacing.md, gap: Spacing.sm,
      }}
      accessibilityLabel="Nouveautés de la mise à jour"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <MaterialIcons name="auto-awesome" size={18} color={C.accent} />
        <Text style={{ flex: 1, fontSize: FontSize.body, color: C.textPrimary, fontWeight: '700' }}>
          Nouveautés{entries.length === 1 ? ` · v${entries[0].version}` : ''}
        </Text>
        {result && entries.length === 0 ? (
          <Pressable
            onPress={() => void Linking.openURL(releasesUrl)}
            style={({ pressed }) => [{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg }, pressed && { opacity: 0.75 }]}
            accessibilityRole="link"
          >
            <Text style={{ fontSize: FontSize.xs, color: C.primary, fontWeight: '600' }}>Voir sur GitHub</Text>
          </Pressable>
        ) : null}
      </View>

      {!result ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <ActivityIndicator size="small" color={C.accent} />
          <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>
            {failed ? 'Impossible de charger les nouveautés (hors ligne ?)' : 'Chargement des nouveautés…'}
          </Text>
        </View>
      ) : entries.length === 0 ? (
        <Text style={{ fontSize: FontSize.xs, color: C.textMuted, lineHeight: 17 }}>
          Notes indisponibles pour cette version — consultez les releases sur GitHub.
        </Text>
      ) : (
        entries.map(entry => (
          <View key={entry.version} style={{ gap: Spacing.sm }}>
            {entries.length > 1 ? (
              <Text style={{ fontSize: FontSize.sm, color: C.accent, fontWeight: '700' }}>
                Version {entry.version}{entry.date ? ` · ${entry.date}` : ''}
              </Text>
            ) : entry.date ? (
              <Text style={{ fontSize: FontSize.xs, color: C.textMuted }}>{entry.date}</Text>
            ) : null}
            {entry.sections.map((section, i) => (
              <View key={i} style={{ gap: 4 }}>
                {section.heading ? (
                  <Text style={{ fontSize: FontSize.xs, color: C.textSecondary, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                    {section.heading}
                  </Text>
                ) : null}
                {section.items.map((item, j) => (
                  <View key={j} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                    <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: C.accent, marginTop: 7 }} />
                    <Text style={{ flex: 1, fontSize: FontSize.sm, color: C.textPrimary, lineHeight: 19 }}>
                      {item}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))
      )}
    </View>
  );
}
