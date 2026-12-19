import { describe, expect, it } from 'vitest';
import {
  buildLengthReminder, buildLengthRule, endsMidSentence, enforceReplyLimit, roleplayMaxTokens,
} from '@/services/roleplayLength';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData } from '@/types/simulation';

const para = 'Il avance dans le couloir. La lumière tremble sur les murs. Personne ne répond.';

describe('consigne de longueur', () => {
  it('est vide par défaut (page blanche) et personnalisable via surcharges', () => {
    expect(buildLengthRule(2000)).toBe('');
    expect(buildLengthReminder(2000)).toBe('');
    const turn = buildRoleplayTurn(emptySimulationData(), {
      maxBotChars: 2000,
      ruleOverrides: {
        lengthRule: 'Max {limite} car. ({min}–{max}).',
        lengthReminder: 'Rappel {limite} car.',
      },
    });
    expect(turn.stable).toContain('Max 2000 car. (1200–1800).');
    expect(turn.volatile).toContain('Rappel 2000 car.');
  });
  it('sans limite : pas de consigne', () => {
    const turn = buildRoleplayTurn(emptySimulationData(), {});
    expect(turn.stable).not.toContain('LIMITE DE LONGUEUR');
    expect(turn.volatile).not.toContain('Rappel de longueur');
  });
});

describe('roleplayMaxTokens', () => {
  it('garde une marge au-dessus de la limite en caractères', () => {
    const t = roleplayMaxTokens(2000);
    expect(t).toBe(1600);
    expect(t * 2.5).toBeGreaterThan(2000 * 1.5);
  });
  it('est borné', () => {
    expect(roleplayMaxTokens(50)).toBe(512);
    expect(roleplayMaxTokens(1_000_000)).toBe(8192);
    expect(roleplayMaxTokens(NaN)).toBe(8192);
  });
});

describe('enforceReplyLimit', () => {
  it('réponse complète sous la limite : inchangée', () => {
    expect(enforceReplyLimit(para, 2000)).toEqual({ text: para, trimmed: false });
  });
  it('petit dépassement mais phrase finie : conservée', () => {
    const r = enforceReplyLimit(para, 70);
    expect(r).toEqual({ text: para, trimmed: false });
  });
  it('gros dépassement : coupée en fin de phrase, sous la limite, un seul « … »', () => {
    const long = Array.from({ length: 40 }, (_, i) => `Phrase numéro ${i} bien complète.`).join(' ');
    const r = enforceReplyLimit(long, 200);
    expect(r.trimmed).toBe(true);
    expect(r.text.length).toBeLessThanOrEqual(201);
    expect(r.text.endsWith('complète.…')).toBe(true);
    expect(r.text.match(/…/g)).toHaveLength(1);
    expect(r.text).not.toMatch(/tronqu/);
  });
  it('réponse arrêtée en plein mot : retour à la dernière phrase', () => {
    expect(endsMidSentence('Il dit que c’est énorm')).toBe(true);
    expect(endsMidSentence('Il dit oui.')).toBe(false);
    expect(endsMidSentence('« Viens. »')).toBe(false);
    const r = enforceReplyLimit('Il se lève. Il marche vers elle, puis il s’arrê', 2000);
    expect(r).toEqual({ text: 'Il se lève.', trimmed: true });
  });
  it('ne coupe pas une réponse qui finit par un lien ou un crochet', () => {
    const t = 'Elle repense à [[Homelander]]';
    expect(enforceReplyLimit(t, 2000)).toEqual({ text: t, trimmed: false });
  });
  it('referme les blocs de personnage coupés', () => {
    const t = '<<<narr>>>\nLa porte claque.\n<<<char:Homelander>>>\nSa voix est douce. Trop douce. *Douce comme du mi';
    const r = enforceReplyLimit(t, 2000);
    expect(r.text.endsWith('Trop douce.')).toBe(true);
  });
});
