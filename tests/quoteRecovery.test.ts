import { describe, expect, it } from 'vitest';
import { parseSimulationRoleplayContent } from '@/services/simulationRoleplayFormat';
import { recoverInlineQuotes } from '@/services/roleplayQuoteRecovery';

const NPCS = ['Homelander', 'Madelyn Stillwell'];
const run = (text: string, opts: { single?: boolean; npcs?: string[]; persona?: string[]; present?: string[] } = {}) =>
  recoverInlineQuotes(parseSimulationRoleplayContent(text, opts.npcs ?? NPCS), {
    npcNames: opts.npcs ?? NPCS,
    personaNames: opts.persona ?? ['Kyani'],
    singlePresentNpc: opts.single,
    presentNpcNames: opts.present,
  });
const chars = (segs: { kind: string; name?: string; content: string }[]) => segs.filter((s) => s.kind === 'char');

describe('réponses déjà bien formatées : inchangées', () => {
  it('avec marqueurs <<<char>>>', () => {
    const t = '<<<narr>>>\nIl entre.\n<<<char:Homelander>>>\n« Bonjour. »\n<<<narr>>>\nHomelander dit : « Encore. »';
    const base = parseSimulationRoleplayContent(t, NPCS);
    expect(recoverInlineQuotes(base, { npcNames: NPCS, personaNames: ['Kyani'], singlePresentNpc: true })).toBe(base);
  });
  it('repli « Nom : réplique »', () => {
    const base = parseSimulationRoleplayContent('Il tremble.\nHomelander : « T\'as des yeux… »', NPCS);
    expect(base.some((s) => s.kind === 'char')).toBe(true);
    expect(recoverInlineQuotes(base, { npcNames: NPCS, personaNames: [], singlePresentNpc: true })).toBe(base);
  });
  it('narration sans citation', () => {
    const base = parseSimulationRoleplayContent('Il entre et regarde autour de lui.', NPCS);
    expect(recoverInlineQuotes(base, { npcNames: NPCS, personaNames: [] })).toBe(base);
  });
});

describe('attribution par locuteur nommé (par défaut)', () => {
  it('« X dit : » avant la citation', () => {
    const s = run('La porte claque. Homelander dit : « T\'as des yeux… » Il recule.');
    expect(chars(s)).toEqual([{ kind: 'char', name: 'Homelander', content: '« T\'as des yeux… »' }]);
    expect(s[0]).toEqual({ kind: 'narr', content: 'La porte claque. Homelander dit :' });
    expect(s[2]).toEqual({ kind: 'narr', content: 'Il recule.' });
  });
  it('« dit X » après la citation, et prénom seul', () => {
    const s = run('« Qui est là ? », demande Madelyn. Le silence répond.');
    expect(chars(s)[0].name).toBe('Madelyn Stillwell');
  });
  it('« X : » en tête de phrase', () => {
    expect(chars(run('Homelander : « Non. »'))[0].name).toBe('Homelander');
  });
  it('sans locuteur nommé : rien ne change par défaut', () => {
    const t = 'Il tremble.\n\n« T\'as des yeux… » Un battement de cils. « Des yeux comme des— » Il s\'interrompt.';
    expect(run(t)).toEqual(parseSimulationRoleplayContent(t, NPCS));
    expect(chars(run(t))).toHaveLength(0);
  });
  it('deux PNJ nommés comme locuteurs autour de la même citation : ambigu, laissé en narration', () => {
    expect(chars(run('Homelander dit : « Non. » répond Stillwell'))).toHaveLength(0);
  });
});

describe('cas ambigus : jamais de bulle à tort', () => {
  it('pensée : « Homelander pense : … »', () => {
    expect(chars(run('Homelander pense : « Ils me détestent. »'))).toHaveLength(0);
    expect(chars(run('Homelander pense : « Ils me détestent. »', { single: true, npcs: ['Homelander'] }))).toHaveLength(0);
  });
  it('texte lu : pancarte, lettre, écran', () => {
    expect(chars(run('Homelander lit la pancarte : « Sortie. »'))).toHaveLength(0);
    expect(chars(run('Sur l\'écran, le message dit : « Bonjour ».', { single: true, npcs: ['Homelander'] }))).toHaveLength(0);
  });
  it('persona nommé comme locuteur : jamais attribué à un PNJ', () => {
    expect(chars(run('Kyani dit : « Laisse-moi. »'))).toHaveLength(0);
    expect(chars(run('Kyani dit : « Laisse-moi. »', { single: true, npcs: ['Homelander'] }))).toHaveLength(0);
  });
  it('persona qui parle à la deuxième personne', () => {
    expect(chars(run('Tu réponds : « Non. »', { single: true, npcs: ['Homelander'] }))).toHaveLength(0);
  });
  it('persona mentionné dans le paragraphe (option un seul PNJ)', () => {
    expect(chars(run('Kyani reste immobile. « Qui es-tu ? »', { single: true, npcs: ['Homelander'] }))).toHaveLength(0);
  });
  it('le persona présent dans la liste des PNJ est exclu', () => {
    expect(chars(run('Kyani dit : « Non. »', { npcs: ['Kyani', 'Homelander'], persona: ['Kyani'] }))).toHaveLength(0);
  });
});

describe('option « un seul PNJ présent » (désactivée par défaut)', () => {
  const t = 'Ses yeux vous trouvent.\n\n« T\'as des yeux… » Un battement de cils. « Des yeux comme des— » Il s\'interrompt.\n\n« Dis-moi que c\'est pas moi. »';
  it('désactivée : la réponse reste un bloc de narration', () => {
    expect(chars(run(t, { npcs: ['Homelander'] }))).toHaveLength(0);
  });
  it('activée, un seul PNJ connu : les citations deviennent ses bulles, le reste narration', () => {
    const s = run(t, { npcs: ['Homelander'], single: true });
    expect(chars(s).map((c) => c.name)).toEqual(['Homelander', 'Homelander', 'Homelander']);
    expect(s.filter((x) => x.kind === 'narr').map((x) => x.content)).toEqual(['Ses yeux vous trouvent.', 'Un battement de cils.', 'Il s\'interrompt.']);
  });
  it('activée mais plusieurs PNJ connus : rien', () => {
    expect(chars(run(t, { single: true }))).toHaveLength(0);
  });
  it('activée, mélange il/elle hors citation : ambigu', () => {
    expect(chars(run('Il la regarde. Elle soupire. « Pourquoi ? »', { npcs: ['Homelander'], single: true }))).toHaveLength(0);
  });
  it('le texte d’origine est reconstituable (rien n’est perdu)', () => {
    const s = run(t, { npcs: ['Homelander'], single: true });
    const joined = s.map((x) => x.content).join(' ').replace(/\s+/g, ' ');
    expect(joined).toBe(t.replace(/\n+/g, ' ').replace(/\s+/g, ' '));
  });
  it('plusieurs PNJ connus mais un seul présent : attribué à celui qui est présent', () => {
    const s = run(t, { single: true, present: ['Homelander'] });
    expect(chars(s).map((c) => c.name)).toEqual(['Homelander', 'Homelander', 'Homelander']);
  });
  it('plusieurs PNJ présents : rien', () => {
    expect(chars(run(t, { single: true, present: ['Homelander', 'Madelyn Stillwell'] }))).toHaveLength(0);
  });
  it('un autre PNJ nommé dans le paragraphe : ambigu', () => {
    expect(chars(run('Stillwell observe la scène. « Pourquoi ? »', { single: true, present: ['Homelander'] }))).toHaveLength(0);
  });
  it('le persona donné comme présent est ignoré', () => {
    expect(chars(run(t, { single: true, present: ['Kyani'], persona: ['Kyani'] }))).toHaveLength(0);
  });
});
