import { describe, expect, it } from 'vitest';
import { isLanguageDirective, stripLanguageDirectives } from '@/services/languagePrompt';
import { getRuleDef } from '@/services/roleplayRules';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData } from '@/types/simulation';

describe('neutralisation élargie', () => {
  it('formulations manquantes', () => {
    for (const s of ['La langue de réponse est le français.', 'Utilise le français.', 'Langue : français.', 'Default language: English.']) {
      expect(isLanguageDirective(s), s).toBe(true);
    }
  });
  it('toutes les langues', () => {
    for (const s of ['Réponds en russe.', 'Réponds en VF.', 'Reply in Klingon.', 'Réponds en néerlandais.', 'Réponds en coréen.']) {
      expect(isLanguageDirective(s), s).toBe(true);
    }
  });
  it('ne retire pas une consigne qui ne parle pas de langue', () => {
    for (const s of ['Réponds en détail.', 'Écris en italique.', 'Réponds en quelques phrases.', 'Réponds en une phrase.', 'Écris en markdown.', 'Parle en général de la scène.', 'Réponds en deux temps.', 'Tu es un assistant utile et précis.', 'Réponds à la question.']) {
      expect(isLanguageDirective(s), s).toBe(false);
    }
  });
  it('le reste du prompt est conservé', () => {
    expect(stripLanguageDirectives('Tu es utile. La langue de réponse est le français. Sois clair.')).toBe('Tu es utile. Sois clair.');
  });
});
