import { describe, it, expect } from 'vitest';
import {
  SYSTEM_INDICATOR_PREFIX, isSystemIndicator, makeSystemIndicator, readSystemIndicator,
  appendSystemIndicator, withoutSystemIndicators, memoryPassIndicatorLines, manualEditIndicator,
} from '@/services/systemIndicators';

describe('indicateurs système', () => {
  it('préfixe distinct, lecture des lignes', () => {
    const c = makeSystemIndicator(['Mémoire mise à jour', 'Nouveau personnage : Assaillant principal']);
    expect(c.startsWith(SYSTEM_INDICATOR_PREFIX)).toBe(true);
    expect(isSystemIndicator(c)).toBe(true);
    expect(isSystemIndicator('Bonjour')).toBe(false);
    expect(readSystemIndicator(c)).toEqual(['Mémoire mise à jour', 'Nouveau personnage : Assaillant principal']);
  });
  it('regroupement sans doublon', () => {
    const c = appendSystemIndicator(makeSystemIndicator(['Mémoire mise à jour']), ['Mémoire mise à jour', 'Nouveau message reçu']);
    expect(readSystemIndicator(c)).toEqual(['Mémoire mise à jour', 'Nouveau message reçu']);
  });
  it('exclus de l’historique envoyé à l’IA', () => {
    const h = [{ role: 'user', content: 'Salut' }, { role: 'assistant', content: makeSystemIndicator(['Mémoire mise à jour']) }, { role: 'assistant', content: 'Réponse' }];
    expect(withoutSystemIndicators(h).map((m) => m.content)).toEqual(['Salut', 'Réponse']);
  });
  it('« Nouveau personnage : … » pour chaque locuteur ajouté', () => {
    const lines = memoryPassIndicatorLines({ mode: 'refresh', newSpeakerCharacters: ['Assaillant principal', 'Seconde assaillante'], inventoryAdded: [{ name: 'Clé' }] });
    expect(lines).toEqual(['Mémoire mise à jour', 'Nouveau personnage : Assaillant principal', 'Nouveau personnage : Seconde assaillante', 'Nouvel objet dans l’inventaire : Clé']);
  });
  it('modification manuelle', () => {
    expect(manualEditIndicator('characters', 'Homelander')).toBe('Mémoire mise à jour (par toi) : fiche Homelander');
    expect(manualEditIndicator('places', 'Tour', 'add')).toContain('(ajoutée)');
  });
});
