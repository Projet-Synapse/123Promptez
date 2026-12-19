import { describe, expect, it } from 'vitest';
import { isStoryEmpty, syncWelcomeMessage, type WelcomeMsgLike } from '../services/simulationWelcome';
import { makeSystemIndicator } from '../services/systemIndicators';

let n = 0;
const id = () => `new-${++n}`;
const msg = (role: 'user' | 'assistant', content: string, mid = `m-${++n}`): WelcomeMsgLike => ({ id: mid, role, content });

describe('syncWelcomeMessage — intro après réinitialisation du RP', () => {
  it('insère le DERNIER bienvenue sauvegardé après un reset (conversation vidée)', () => {
    const out = syncWelcomeMessage([] as WelcomeMsgLike[], 'Ancienne intro', 'Nouvelle intro', id);
    expect(out).toHaveLength(1);
    expect(out![0]).toMatchObject({ role: 'assistant', content: 'Nouvelle intro' });
  });

  it('scénario complet : intro modifiée en cours de partie, puis reset → la nouvelle intro s’affiche', () => {
    const playing = [msg('assistant', 'Intro v1', 'w1'), msg('user', 'Je me cache.'), msg('assistant', 'Il avance.')];
    // Modification pendant la partie : la conversation n'est pas réécrite
    expect(syncWelcomeMessage(playing, 'Intro v1', 'Intro v2', id)).toBeNull();
    // Réinitialisation : messages vidés, puis page de création validée
    const after = syncWelcomeMessage([] as WelcomeMsgLike[], 'Intro v2', 'Intro v2', id);
    expect(after!.map((m) => m.content)).toEqual(['Intro v2']);
  });

  it('ignore les indicateurs ⟦SYSTÈME⟧ arrivés pendant la page de création', () => {
    const ind = msg('assistant', makeSystemIndicator(['Mémoire mise à jour']), 'ind');
    expect(isStoryEmpty([ind])).toBe(true);
    const out = syncWelcomeMessage([ind], undefined, 'Intro v2', id);
    expect(out!.map((m) => m.id)).toEqual([expect.stringMatching(/^new-/), 'ind']);
    expect(out![0].content).toBe('Intro v2');
  });

  it('remplace l’ancien bienvenue si la partie n’a pas encore commencé', () => {
    const out = syncWelcomeMessage([msg('assistant', '  Intro v1 ', 'w1')], 'Intro v1', 'Intro v2', id);
    expect(out).toEqual([expect.objectContaining({ id: 'w1', content: 'Intro v2' })]);
  });

  it('ne touche pas une réponse de l’IA différente du bienvenue d’origine', () => {
    expect(syncWelcomeMessage([msg('assistant', 'Autre texte')], 'Intro v1', 'Intro v2', id)).toBeNull();
  });

  it('retire l’ancien bienvenue s’il est vidé avant le début de la partie', () => {
    expect(syncWelcomeMessage([msg('assistant', 'Intro v1', 'w1')], 'Intro v1', '', id)).toEqual([]);
  });

  it('rien à faire sans bienvenue ou si le texte est identique', () => {
    expect(syncWelcomeMessage([] as WelcomeMsgLike[], 'x', '   ', id)).toBeNull();
    expect(syncWelcomeMessage([msg('assistant', 'Intro', 'w')], 'Intro', 'Intro', id)).toBeNull();
  });
});
