import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GENERAL_SETTINGS,
  chatScrollAction,
  isNearBottom,
  normalizeGeneralSettings,
} from '@/services/generalSettings';

describe('normalizeGeneralSettings', () => {
  it('ancien profil sans réglage → défilement automatique activé (comportement historique)', () => {
    expect(normalizeGeneralSettings(undefined)).toEqual(DEFAULT_GENERAL_SETTINGS);
    expect(normalizeGeneralSettings({})).toEqual({ autoScroll: true, scrollOnSend: true });
  });
  it('garde les valeurs enregistrées et ignore les valeurs invalides', () => {
    expect(normalizeGeneralSettings({ autoScroll: false, scrollOnSend: 'non' })).toEqual({ autoScroll: false, scrollOnSend: true });
  });
});

describe('chatScrollAction', () => {
  const on = { autoScroll: true, scrollOnSend: true };
  const off = { autoScroll: false, scrollOnSend: true };
  it('activé : suit le texte seulement si on est en bas (comme avant)', () => {
    expect(chatScrollAction({ switchedConversation: false, userJustSent: false, settings: on })).toBe('follow');
  });
  it('désactivé : ne bouge pas pendant le streaming ni à l’arrivée d’une réponse', () => {
    expect(chatScrollAction({ switchedConversation: false, userJustSent: false, settings: off })).toBe('none');
  });
  it('envoi de son propre message : descend (réglable)', () => {
    expect(chatScrollAction({ switchedConversation: false, userJustSent: true, settings: off })).toBe('force');
    expect(chatScrollAction({ switchedConversation: false, userJustSent: true, settings: { autoScroll: false, scrollOnSend: false } })).toBe('none');
    expect(chatScrollAction({ switchedConversation: false, userJustSent: true, settings: { autoScroll: true, scrollOnSend: false } })).toBe('follow');
  });
  it('changement de conversation : toujours en bas', () => {
    expect(chatScrollAction({ switchedConversation: true, userJustSent: false, settings: off })).toBe('force');
  });
});

describe('isNearBottom', () => {
  it('tolère 140 px', () => {
    expect(isNearBottom(860, 1000, 2000)).toBe(true);
    expect(isNearBottom(500, 1000, 2000)).toBe(false);
  });
});
