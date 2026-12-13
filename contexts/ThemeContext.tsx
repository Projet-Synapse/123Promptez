import React, { createContext, useState, useContext, useEffect, useMemo, useCallback, ReactNode } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Colors,
  DarkColors,
  LightColors,
  buildThemeColors,
  normalizePerThemePalettes,
  type PerThemePalettes,
  type ThemeColorMap,
} from '@/constants/theme';

/**
 * Préférence de thème : 'dark' / 'light' / 'system'.
 * 'system' suit le réglage clair/sombre de l'appareil (résolu en direct).
 */
export type ThemeMode = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

const STORAGE_KEY = '@123promptez/theme_prefs_v2';
const LEGACY_STORAGE_KEY = '@123promptez/theme_prefs_v1';

interface ThemePrefs {
  mode: ThemeMode;
  custom: PerThemePalettes;
}

interface ThemeContextType {
  /** Préférence choisie : 'dark' | 'light' | 'system'. */
  mode: ThemeMode;
  /** Thème effectivement appliqué (mode système résolu selon l'appareil). */
  resolvedMode: ResolvedTheme;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  colors: ThemeColorMap;
  isDark: boolean;
  customPalette: PerThemePalettes;
  /** Change une couleur pour un thème précis (défaut : le thème appliqué). */
  setCustomColor: (key: keyof PerThemePalettes['dark'], value: string | undefined, target?: ResolvedTheme) => void;
  setCustomPalette: (palette: PerThemePalettes) => void;
  /** Réinitialise les couleurs d'un thème ('dark' / 'light') ou des deux. */
  resetCustomPalette: (target?: ResolvedTheme | 'both') => void;
}

export { DarkColors, LightColors };

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applySharedColors(palette: ThemeColorMap) {
  (Object.keys(palette) as (keyof ThemeColorMap)[]).forEach(key => {
    (Colors as any)[key] = palette[key];
  });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('dark');
  const [custom, setCustom] = useState<PerThemePalettes>({ dark: {}, light: {} });
  const [hydrated, setHydrated] = useState(false);
  const systemScheme = useColorScheme();
  const [systemDark, setSystemDark] = useState(systemScheme !== 'light');

  // Suivi du réglage système : matchMedia sur le web (événement en direct),
  // Appearance sur natif ; useColorScheme fournit la valeur initiale.
  useEffect(() => {
    setSystemDark(systemScheme !== 'light');
  }, [systemScheme]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
      setSystemDark(mq.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }
    if (Appearance.addChangeListener) {
      const sub = Appearance.addChangeListener(({ colorScheme }) => setSystemDark(colorScheme !== 'light'));
      return () => sub.remove();
    }
  }, []);

  // Hydratation : préférences v2, sinon migration de la v1 (mode simple +
  // palette unique appliquée aux deux thèmes pour ne rien perdre).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rawV2 = await AsyncStorage.getItem(STORAGE_KEY);
        if (rawV2 && !cancelled) {
          const parsed = JSON.parse(rawV2) as ThemePrefs;
          if (parsed.mode === 'dark' || parsed.mode === 'light' || parsed.mode === 'system') setMode(parsed.mode);
          if (parsed.custom && typeof parsed.custom === 'object') setCustom(normalizePerThemePalettes(parsed.custom));
          return;
        }
        const rawV1 = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
        if (rawV1 && !cancelled) {
          const parsed = JSON.parse(rawV1) as { mode?: ThemeMode; custom?: unknown };
          if (parsed.mode === 'dark' || parsed.mode === 'light') setMode(parsed.mode);
          setCustom(normalizePerThemePalettes(parsed.custom));
        }
      } catch {
        // ignore corrupt prefs
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, custom } satisfies ThemePrefs)).catch(() => {});
  }, [mode, custom, hydrated]);

  const resolvedMode: ResolvedTheme = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
  const colors = useMemo(
    () => buildThemeColors(resolvedMode, custom[resolvedMode]),
    [resolvedMode, custom],
  );

  useEffect(() => {
    applySharedColors(colors);
  }, [colors]);

  const toggleTheme = useCallback(() => {
    setMode(prev => {
      const current = prev === 'system' ? (systemDark ? 'dark' : 'light') : prev;
      return current === 'dark' ? 'light' : 'dark';
    });
  }, [systemDark]);

  const setTheme = useCallback((m: ThemeMode) => {
    setMode(m);
  }, []);

  const setCustomColor = useCallback((key: keyof PerThemePalettes['dark'], value: string | undefined, target?: ResolvedTheme) => {
    setCustom(prev => {
      const t = target ?? resolvedMode;
      const next: PerThemePalettes['dark'] = { ...prev[t] };
      if (!value || !value.trim()) delete next[key];
      else next[key] = value.trim();
      return { ...prev, [t]: next };
    });
  }, [resolvedMode]);

  const setCustomPalette = useCallback((palette: PerThemePalettes) => {
    setCustom(palette);
  }, []);

  const resetCustomPalette = useCallback((target?: ResolvedTheme | 'both') => {
    setCustom(prev => {
      if (target === 'dark') return { ...prev, dark: {} };
      if (target === 'light') return { ...prev, light: {} };
      return { dark: {}, light: {} };
    });
  }, []);

  const value = useMemo<ThemeContextType>(() => ({
    mode,
    resolvedMode,
    toggleTheme,
    setTheme,
    colors,
    isDark: resolvedMode === 'dark',
    customPalette: custom,
    setCustomColor,
    setCustomPalette,
    resetCustomPalette,
  }), [mode, resolvedMode, toggleTheme, setTheme, colors, custom, setCustomColor, setCustomPalette, resetCustomPalette]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
