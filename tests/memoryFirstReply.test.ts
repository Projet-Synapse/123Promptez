import { describe, expect, it } from 'vitest';
import { decideAutoMemoryPass, isFirstAiReply } from '@/types/simulationMemory';

const empty = { memory: { initialized: false }, messageCount: 1, features: {}, random: () => 1 };
const ready = { memory: { initialized: true, messageCountAtLastUpdate: 2 }, messageCount: 3, features: {}, random: () => 1 };

describe('mémoire auto à la première réponse de l’IA', () => {
  it('RP neuf : aucun message assistant avant → première réponse', () => {
    expect(isFirstAiReply([])).toBe(true);
    expect(isFirstAiReply([{ role: 'user', content: 'salut' }])).toBe(true);
  });
  it('le message d’intro (welcomeMessage) ne compte pas comme réponse IA', () => {
    const intro = [{ role: 'assistant', content: ' Intro du RP ' }, { role: 'user', content: 'je me cache' }];
    expect(isFirstAiReply(intro, 'Intro du RP')).toBe(true);
    expect(isFirstAiReply(intro, 'Autre intro')).toBe(false);
    expect(isFirstAiReply(intro)).toBe(false);
  });
  it('tours suivants : pas une première réponse', () => {
    const h = [{ role: 'assistant', content: 'Intro' }, { role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }];
    expect(isFirstAiReply(h, 'Intro')).toBe(false);
  });
  it('mémoire vide + première réponse → passe initiale', () => {
    const d = decideAutoMemoryPass({ ...empty, freshStory: 1, firstAiReply: true });
    expect(d).toEqual({ run: true, reason: 'première réponse de l’IA', mode: 'initial' });
  });
  it('mémoire vide hors première réponse → rien (comportement inchangé)', () => {
    expect(decideAutoMemoryPass({ ...empty, freshStory: 50, sceneEvent: 'death' }).run).toBe(false);
    expect(decideAutoMemoryPass({ ...empty, freshStory: 50, firstAiReply: false }).run).toBe(false);
  });
  it('mémoire déjà initialisée : jamais de passe initiale, règles habituelles', () => {
    const d = decideAutoMemoryPass({ ...ready, freshStory: 1, firstAiReply: true });
    expect(d.run).toBe(false);
    expect(d.mode).toBeUndefined();
    const r = decideAutoMemoryPass({ ...ready, freshStory: 12, firstAiReply: true });
    expect(r.run).toBe(true);
    expect(r.mode).toBeUndefined();
  });
});
