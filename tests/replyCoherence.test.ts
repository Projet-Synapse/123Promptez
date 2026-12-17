import { describe, expect, it } from 'vitest';
import { checkReplyCoherence, coherenceLine } from '@/services/replyCoherence';
import { executeSceneCommand, parseSceneCommandLine } from '@/services/sceneCommands';
import { recordChange } from '@/services/sceneChanges';
import { extractCommandTags } from '@/services/sceneCommandTags';
import { lineWithChangeRef, lineWithRegenRef, parseIndicatorLine } from '@/services/systemIndicators';

const sim = (extra: any = {}) => ({
  memory: { characters: [{ id: 'm', key: 'murphy', name: 'Murphy', status: 'mort' }, { id: 'a', key: 'ashley', name: 'Ashley' }, { id: 'h', key: 'homelander', name: 'Homelander', aliases: 'John' }] },
  ...extra,
});
const reply = (who: string) => '<<<narr>>>\nLe silence.\n<<<char:' + who + '>>>\n« Assez. »';

describe('cohérence après la réponse', () => {
  it('un mort qui parle est signalé', () => {
    expect(checkReplyCoherence(sim(), reply('Murphy'))).toEqual([{ name: 'Murphy', kind: 'mort' }]);
    expect(coherenceLine({ name: 'Murphy', kind: 'mort' })).toContain('Murphy parle');
  });
  it('un mort seulement cité dans la narration : rien', () => {
    expect(checkReplyCoherence(sim(), '<<<narr>>>\nLe corps de Murphy gît là.')).toEqual([]);
  });
  it('un vivant présent : rien', () => {
    expect(checkReplyCoherence(sim(), reply('Ashley'))).toEqual([]);
  });
  it('sorti de la scène (/sort), puis revenu (/entre)', () => {
    let s: any = sim();
    const run = (l: string) => { s = recordChange(s, (executeSceneCommand(s, parseSceneCommandLine(l)!, { source: 'command', features: {} }) as any).change); };
    run('/entre Ashley, John');
    run('/sort Homelander');
    expect(s.liveScene.left).toEqual(['Homelander']);
    expect(checkReplyCoherence(s, reply('Homelander'))).toEqual([{ name: 'Homelander', kind: 'sorti' }]);
    expect(checkReplyCoherence(s, reply('Homelander'), extractCommandTags('[/entre Homelander]').commands)).toEqual([]);
    run('/entre Homelander');
    expect(s.liveScene.left).toBeUndefined();
    expect(checkReplyCoherence(s, reply('Homelander'))).toEqual([]);
  });
  it('résurrection balisée dans la même réponse : pas d’alerte', () => {
    expect(checkReplyCoherence(sim(), reply('Murphy'), extractCommandTags('[/vivant Murphy résurrection]').commands)).toEqual([]);
  });
  it('indicateur : bouton Régénérer lié à la réponse, compatible avec les références de changement', () => {
    expect(parseIndicatorLine(lineWithRegenRef('Incohérence', 'msg-1.2'))).toEqual({ text: 'Incohérence', regenFor: 'msg-1.2' });
    expect(parseIndicatorLine(lineWithChangeRef('Mort : X', 'c1'))).toEqual({ text: 'Mort : X', changeId: 'c1' });
  });
});
