import { describe, it, expect, vi } from 'vitest';
import { layoutRoleplayBubbles, detectUnknownSpeakers } from '@/services/roleplayBubbles';
import { parseSimulationRoleplayContent } from '@/services/simulationRoleplayFormat';
import { extractCommandTags, stripCommandTagsForDisplay } from '@/services/sceneCommandTags';
import { normalizeSwitches } from '@/services/roleplaySwitches';
import { checkNarrationLanguage } from '@/services/narrationLanguageCheck';
import { getRuleDef, validateRuleOverride } from '@/services/roleplayRules';
import { checkReplyCoherence } from '@/services/replyCoherence';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const ctx = { npcNames: ['Homelander', 'Butcher'], personaNames: ['Lamina'], presentNpcNames: ['Homelander', 'Butcher'] };
const kinds = (s: ReturnType<typeof layoutRoleplayBubbles>) => s.map((x) => (x.kind === 'char' ? `char:${x.name ?? '?'}` : x.kind));

describe('interrupteurs [/narration] et [/personnage Nom]', () => {
  it('normalisation : casse, espaces, deux-points optionnel, en ligne', () => {
    expect(normalizeSwitches('[/narration]')).toBe('<<<narr>>>');
    expect(normalizeSwitches('[ / NARRATION ]')).toBe('<<<narr>>>');
    expect(normalizeSwitches('[/personnage Homelander]')).toBe('<<<char:Homelander>>>');
    expect(normalizeSwitches('[/Personnage : Homelander]')).toBe('<<<char:Homelander>>>');
    expect(normalizeSwitches('[/lieu Cuisine]')).toBe('[/lieu Cuisine]');
  });

  it('personnage → narration', () => {
    const s = layoutRoleplayBubbles('[/personnage Homelander]\n*Il sourit.*\n[/narration]\nLe vent souffle.', ctx);
    expect(kinds(s)).toEqual(['char:Homelander', 'narr']);
  });

  it('narration → personnage → narration', () => {
    const s = layoutRoleplayBubbles('[/narration]\nLa porte grince.\n[/personnage Butcher]\n"Oi."\n[/narration]\nLe silence revient.', ctx);
    expect(kinds(s)).toEqual(['narr', 'char:Butcher', 'narr']);
  });

  it('plusieurs personnages', () => {
    const s = layoutRoleplayBubbles('[/personnage Homelander]\n"Hi."\n[/personnage Butcher]\n"No."\n[/personnage: Homelander] "Again."', ctx);
    expect(kinds(s)).toEqual(['char:Homelander', 'char:Butcher', 'char:Homelander']);
  });

  it('[/personnage X] → [/narration] → [/personnage X] : bulle X, narration, bulle X', () => {
    const s = layoutRoleplayBubbles('[/personnage Homelander]\n"A."\n[/narration]\nPause.\n[/personnage Homelander]\n"B."', ctx);
    expect(kinds(s)).toEqual(['char:Homelander', 'narr', 'char:Homelander']);
  });

  it('plusieurs paragraphes sous un même [/personnage X] : une seule bulle (#233)', () => {
    const s = layoutRoleplayBubbles('[/personnage Homelander]\n*Il sourit.*\n\n"Hey."\n\n*Il soupire.*\n\n"Okay?"', ctx);
    expect(s).toHaveLength(1);
    expect(s[0].content.split('\n\n')).toHaveLength(4);
  });

  it('aucun interrupteur visible dans les bulles', () => {
    const s = layoutRoleplayBubbles('[/narration]\nTexte.\n[/personnage Homelander]\n"Hi."', ctx);
    expect(JSON.stringify(s)).not.toContain('[/');
  });

  it('parseur simulationRoleplayFormat comprend les interrupteurs', () => {
    const s = parseSimulationRoleplayContent('[/personnage Homelander]\n"Hi."\n[/narration]\nFin.', ['Homelander']);
    expect(s.map((x) => x.kind)).toEqual(['char', 'narr']);
    expect(s[0].name).toBe('Homelander');
  });

  it('rétrocompatibilité <<<narr>>> / <<<char:Nom>>> et mélange des deux syntaxes', () => {
    const a = layoutRoleplayBubbles('<<<char:Homelander>>>\n"Hi."\n<<<narr>>>\nFin.', ctx);
    expect(kinds(a)).toEqual(['char:Homelander', 'narr']);
    const b = layoutRoleplayBubbles('<<<char:Homelander>>>\n"Hi."\n[/narration]\nFin.\n<<<char:Butcher>>>\n"Yo."', ctx);
    expect(kinds(b)).toEqual(['char:Homelander', 'narr', 'char:Butcher']);
  });
});

describe('cohabitation avec les commandes de scène', () => {
  const msg = '[/lieu Cuisine]\n[/narration]\nLa lumière grésille.\n[/personnage Homelander]\n*Il entre.*\n\n"Hello."\n[/entre Butcher]';
  it('à l’enregistrement : commandes extraites et retirées, interrupteurs conservés', () => {
    const r = extractCommandTags(msg);
    expect(r.commands.map((c) => c.name)).toEqual(['lieu', 'entre']);
    expect(r.ignored).toBe(0);
    expect(r.text).toContain('[/narration]');
    expect(r.text).toContain('[/personnage Homelander]');
    expect(r.text).not.toContain('[/lieu');
    expect(r.text).not.toContain('[/entre');
    expect(kinds(layoutRoleplayBubbles(r.text, ctx))).toEqual(['narr', 'char:Homelander']);
  });
  it('pendant le flux : rien en brut, balise partielle masquée', () => {
    const d = stripCommandTagsForDisplay(msg);
    expect(d).not.toContain('[/');
    expect(stripCommandTagsForDisplay('Texte.\n[/personn')).toBe('Texte.');
    expect(stripCommandTagsForDisplay('Texte.\n[/narration')).toBe('Texte.');
  });
});

describe('autres lecteurs', () => {
  it('locuteur inconnu étiqueté après un interrupteur', () => {
    const d = detectUnknownSpeakers(['[/narration]\nLa porte.\n[/personnage Gardien]\nGardien: "Halte !"'], { npcNames: ['Homelander'], personaNames: ['Lamina'] });
    expect(d.map((x) => x.name)).toContain('Gardien');
  });
  it('langue de narration : la narration sous [/narration] est analysée, pas la réplique', () => {
    const reply = '[/narration]\nThe wind blows through the empty street and the lights flicker as the night grows colder and darker around them.\n[/personnage Homelander]\n"Je ne fais rien."';
    const r: any = checkNarrationLanguage({}, reply, 'fr');
    expect(r == null ? null : (r.detected ?? r.language ?? r)).toBeTruthy();
  });
});

describe('cohérence', () => {
  it('un mort qui parle sous [/personnage …] est signalé', () => {
    const sim = { memory: { characters: [{ id: 'm', key: 'murphy', name: 'Murphy', status: 'mort' }] } };
    expect(checkReplyCoherence(sim, '[/narration]\nLe silence.\n[/personnage Murphy]\n"Salut."')).toEqual([{ name: 'Murphy', kind: 'mort' }]);
    expect(checkReplyCoherence(sim, '[/narration]\nLe corps de Murphy gît là.')).toEqual([]);
  });
});

describe('règles de l’IA', () => {
  it('les textes par défaut enseignent les interrupteurs, sans ordre imposé', () => {
    expect(getRuleDef('outputFormat').defaultText).toContain('[/narration]');
    expect(getRuleDef('outputFormat').defaultText).toContain('indépendants');
    expect(getRuleDef('formatReminder').defaultText).not.toContain('puis');
    expect(getRuleDef('formatReminder').defaultText).toContain('[/personnage NomExactDuPersonnage]');
  });
  it('une surcharge avec l’ancienne syntaxe ne déclenche pas d’avertissement', () => {
    expect(validateRuleOverride('outputFormat', '<<<narr>>> narration\n<<<char:Nom>>> perso').warnings).toHaveLength(0);
    expect(validateRuleOverride('outputFormat', '[/narration] narration\n[/personnage Nom] perso').warnings).toHaveLength(0);
    expect(validateRuleOverride('formatReminder', '<<<char:Nom>>>').warnings).toHaveLength(0);
  });
});
