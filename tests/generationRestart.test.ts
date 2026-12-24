import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Garde-fous sur l'écran de chat (composant React Native non monté par vitest) :
// aucune relance automatique ne doit effacer le texte déjà affiché, et un second
// déclenchement d'envoi ne doit pas relancer une génération en cours.
const src = readFileSync(path.resolve(__dirname, '../app/(tabs)/chat.tsx'), 'utf8');

describe('génération qui redémarre toute seule',
  () => {
    it('relance « marqueur » : la 1re réponse reste affichée pendant le 2e appel (anti-répétition désactivée)', () => {
      const calls = src.match(/\(token\) => \{\s*full = token;([^\n]*)/);
      expect(calls?.[1]).toContain('if (showStream) setStreamingText');
      expect(src.match(/showStream = false;/g)?.length).toBe(1);
    });
    it('anti-double-envoi synchrone (envoi, Régénérer, Continuer)', () => {
      expect(src).toContain('if (isLoading || generationBusyRef.current || reportBusyRef.current) {');
      expect(src).toContain('if (isLoading || generationBusyRef.current) {\n      showToast(\'Génération en cours — attends la fin pour régénérer\'');
      expect(src).toContain('if (!activeConversation || isLoading || generationBusyRef.current || reportBusyRef.current) return;');
      expect(src).toContain('generationBusyRef.current = true;');
    });
  });
