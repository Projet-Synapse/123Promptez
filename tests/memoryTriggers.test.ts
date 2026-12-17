import { describe, expect, it } from 'vitest';
import { decideAutoMemoryPass } from '@/types/simulationMemory';
import { countStoryMessages, SYSTEM_INDICATOR_PREFIX } from '@/services/systemIndicators';
import { TIME_MARKER_PREFIX } from '@/types/simulationClock';

const base = { memory: { initialized: true, messageCountAtLastUpdate: 10 }, messageCount: 10, features: {}, random: () => 1 };

describe('déclencheurs de la mémoire', () => {
  it('compte seulement les messages du récit', () => {
    const msgs = [{ content: 'a' }, { content: SYSTEM_INDICATOR_PREFIX + 'x' }, { content: TIME_MARKER_PREFIX + 'j' }, { content: 'b' }, { content: 'c' }];
    expect(countStoryMessages(msgs)).toBe(3);
    expect(countStoryMessages(msgs, 2)).toBe(2);
  });
  it('passe régulière après 12 messages du récit (et pas avant)', () => {
    expect(decideAutoMemoryPass({ ...base, freshStory: 11 }).run).toBe(false);
    expect(decideAutoMemoryPass({ ...base, freshStory: 12 }).reason).toBe('mise à jour régulière');
  });
  it('les indicateurs ne déclenchent plus de passe', () => {
    // 20 messages au compteur brut, dont 15 indicateurs : 5 du récit seulement
    expect(decideAutoMemoryPass({ ...base, messageCount: 30, freshStory: 5 }).run).toBe(false);
  });
  it('mort ou nouveau locuteur : passe dès le tour', () => {
    expect(decideAutoMemoryPass({ ...base, freshStory: 1, sceneEvent: 'death' }).run).toBe(true);
    expect(decideAutoMemoryPass({ ...base, freshStory: 1, sceneEvent: 'newSpeaker' }).reason).toBe('nouveau personnage');
  });
  it('commande : dès 2 messages du récit', () => {
    expect(decideAutoMemoryPass({ ...base, freshStory: 1, sceneEvent: 'command' }).run).toBe(false);
    expect(decideAutoMemoryPass({ ...base, freshStory: 2, sceneEvent: 'command' }).run).toBe(true);
  });
  it('mémoire non initialisée : jamais', () => {
    expect(decideAutoMemoryPass({ ...base, memory: { initialized: false }, freshStory: 50, sceneEvent: 'death' }).run).toBe(false);
  });
  it('sans freshStory : ancien calcul conservé', () => {
    expect(decideAutoMemoryPass({ ...base, messageCount: 22 }).run).toBe(true);
    expect(decideAutoMemoryPass({ ...base, messageCount: 21 }).run).toBe(false);
  });
});
