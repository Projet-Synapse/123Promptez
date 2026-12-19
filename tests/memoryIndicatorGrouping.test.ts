import { describe, it, expect } from 'vitest';
import {
  makeSystemIndicator, readSystemIndicator, appendSystemIndicator, compactIndicatorLines,
  mergedIndicatorContentAt, summarizeIndicatorLines, manualEditIndicator, lineWithChangeRef,
  withoutSystemIndicators, parseManualEditLine,
} from '@/services/systemIndicators';

const typing = ['', 'U', 'Us', 'Usi', 'Usin', 'Usine'].map((n) => manualEditIndicator('places', n));

describe('regroupement des indicateurs de mémoire', () => {
  it('ne garde que la version finale des frappes intermédiaires', () => {
    expect(compactIndicatorLines(typing)).toEqual(['Mémoire mise à jour (par toi) : lieu Usine']);
  });
  it('gère aussi l’effacement (Sand Shores → Sand)', () => {
    const l = [manualEditIndicator('places', 'Sand Shores'), manualEditIndicator('places', 'Sand')];
    expect(compactIndicatorLines(l)).toEqual([manualEditIndicator('places', 'Sand')]);
  });
  it('conserve ajouts, suppressions, autres sections et lignes Annuler', () => {
    const l = [
      manualEditIndicator('places', 'Sand Shores', 'add'),
      manualEditIndicator('places', 'Sand Shores'),
      manualEditIndicator('characters', 'Homelander'),
      lineWithChangeRef('Seconde assaillante : mort', 'c1'),
      manualEditIndicator('places', 'Sand Shores', 'remove'),
    ];
    expect(compactIndicatorLines(l)).toEqual(l);
    expect(parseManualEditLine(l[0])).toBeNull();
  });
  it('appendSystemIndicator dédoublonne les frappes à l’émission', () => {
    let c = makeSystemIndicator([manualEditIndicator('characters', 'Homelander')]);
    for (const t of typing) c = appendSystemIndicator(c, [t]);
    expect(readSystemIndicator(c)).toEqual([manualEditIndicator('characters', 'Homelander'), manualEditIndicator('places', 'Usine')]);
  });
  it('fusionne les indicateurs consécutifs déjà enregistrés en un seul bloc', () => {
    const msgs = [
      { content: 'Réponse' },
      { content: makeSystemIndicator([typing[0], typing[1]]) },
      { content: makeSystemIndicator(typing.slice(2)) },
      { content: makeSystemIndicator([manualEditIndicator('characters', 'Homelander')]) },
      { content: 'Suite' },
    ];
    expect(mergedIndicatorContentAt(msgs, 0)).toBe('Réponse');
    expect(readSystemIndicator(mergedIndicatorContentAt(msgs, 1)!)).toEqual([manualEditIndicator('places', 'Usine'), manualEditIndicator('characters', 'Homelander')]);
    expect(mergedIndicatorContentAt(msgs, 2)).toBeNull();
    expect(mergedIndicatorContentAt(msgs, 3)).toBeNull();
    expect(withoutSystemIndicators(msgs).map((m) => m.content)).toEqual(['Réponse', 'Suite']);
  });
  it('affichage condensé au-delà de 2 lignes, détaillé sinon', () => {
    expect(summarizeIndicatorLines(['Mémoire mise à jour', 'Nouveau personnage : X']).collapsible).toBe(false);
    const s = summarizeIndicatorLines(['Mémoire mise à jour', 'Nouveau personnage : X', manualEditIndicator('places', 'Usine')]);
    expect(s).toEqual({ collapsible: true, summary: 'Mémoire mise à jour (3 modifications)' });
    expect(summarizeIndicatorLines(['a', 'b', 'c']).summary).toBe('3 notifications');
  });
});
