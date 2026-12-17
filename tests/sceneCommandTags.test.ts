import { describe, expect, it } from 'vitest';
import { aiCommandList, extractCommandTags, stripCommandTagsForDisplay } from '@/services/sceneCommandTags';
import { executeSceneCommand } from '@/services/sceneCommands';
import { recordChange, undoChangesForMessages } from '@/services/sceneChanges';
import { buildSimulationPromptInjection, normalizeSimulationData } from '@/types/simulation';
import { createRuleRenderer } from '@/services/roleplayRules';

describe('balises de commandes de l’IA', () => {
  it('retire les balises, garde les commandes connues', () => {
    const r = extractCommandTags('La porte claque.\n\n[/sort Murphy]\n[/objet +Clé]');
    expect(r.text).toBe('La porte claque.');
    expect(r.commands.map((c) => c.name)).toEqual(['sort', 'objet']);
  });
  it('inconnues, invalides et /temps : ignorées et retirées sans casser le texte', () => {
    const r = extractCommandTags('Avant [/voler la lune] après.\n[/temps +2h]\n[CHOIX: a | b | c]');
    expect(r.commands).toEqual([]);
    expect(r.ignored).toBe(2);
    expect(r.text).toContain('Avant  après.');
    expect(r.text).toContain('[CHOIX: a | b | c]');
  });
  it('sans balise : texte intact', () => {
    const t = 'Rien  ici.\n\n\nFin';
    expect(extractCommandTags(t).text).toBe(t);
    expect(stripCommandTagsForDisplay(t)).toBe(t);
  });
  it('flux : balise en cours d’écriture masquée', () => {
    expect(stripCommandTagsForDisplay('Il part.\n[/sort Mur')).toBe('Il part.');
    expect(stripCommandTagsForDisplay('Il part.\n[')).toBe('Il part.');
    expect(stripCommandTagsForDisplay('Il part.\n[/sort Murphy]\n')).toBe('Il part.');
  });
  it('liste selon les modules actifs, sans /temps', () => {
    const none = aiCommandList({});
    expect(none).toContain('/lieu');
    expect(none).not.toContain('/objet');
    expect(none).not.toContain('/temps');
    expect(aiCommandList({ inventory: true })).toContain('/objet');
  });
  it('source « tag » : fiche modifiée à la main → proposition ; résurrection seulement avec le mot dédié', () => {
    const sim: any = { memory: { characters: [{ id: 'h', key: 'homelander', name: 'Homelander', userEdited: true }, { id: 'm', key: 'murphy', name: 'Murphy', status: 'mort' }] } };
    const [mort] = extractCommandTags('[/mort Homelander]').commands;
    const r: any = executeSceneCommand(sim, mort, { source: 'tag', features: {} });
    expect(r.change.state).toBe('suggested');
    const [viv] = extractCommandTags('[/vivant Murphy]').commands;
    expect(executeSceneCommand(sim, viv, { source: 'tag', features: {} }).ok).toBe(false);
  });
  it('changements de l’IA annulés quand on régénère sa réponse', () => {
    let sim: any = { memory: { characters: [] } };
    const [lieu] = extractCommandTags('[/lieu Le toit]').commands;
    const r: any = executeSceneCommand(sim, lieu, { source: 'tag', messageId: 'rep1', features: {} });
    sim = recordChange(sim, r.change);
    expect(sim.liveScene.place).toBe('Le toit');
    sim = undoChangesForMessages(sim, ['rep1']);
    expect(sim.liveScene?.place).toBeUndefined();
  });
  it('bloc « Règles de l’IA » dans le prompt, modifiable', () => {
    const sim = normalizeSimulationData({ world: { title: 'T' }, features: { inventory: true } });
    const p = buildSimulationPromptInjection(sim, { split: true }).stable;
    expect(p).toContain('COMMANDES DE SCÈNE');
    expect(p).toContain('/objet');
    const perso = buildSimulationPromptInjection(sim, { split: true, rules: createRuleRenderer({ sceneCommandTags: 'Initiative : {commandes}' }) }).stable;
    expect(perso).toContain('Initiative : - /');
    expect(perso).toContain('FORMAT TECHNIQUE');
  });
});
