import { describe, expect, it } from 'vitest';
import { executeSceneCommand, parseSceneCommandLine, splitCommandMessage, normalizeLiveScene, SCENE_COMMANDS } from '@/services/sceneCommands';
import { recordChange, undoChange } from '@/services/sceneChanges';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { normalizeSimulationData } from '@/types/simulation';

const ALL = { inventory: true, messages: true, skills: true, needs: true };
const base = (extra: any = {}) => ({
  world: { clock: '2026-03-14 21:30', objectives: 'Sortir\nDéfaite : être vue' },
  memory: { characters: [{ id: 'm', name: 'Murphy', key: 'murphy' }, { id: 'h', name: 'Homelander', key: 'homelander', userEdited: true }] },
  featureContent: { inventory: [], skills: [], lifeStages: [], messages: [], contacts: [{ id: 'c1', key: 'ashley', name: 'Ashley' }], knownNumbers: [], pendingNumberGivenTo: [], needs: { hunger: 50, energy: 50, hygiene: 50, social: 50, fun: 50, mood: 50 } },
  ...extra,
});
const run = (sim: any, line: string, source: any = 'command', features: any = ALL) => {
  const cmd = parseSceneCommandLine(line);
  if (!cmd) throw new Error('non reconnue : ' + line);
  return executeSceneCommand(sim, cmd, { source, features });
};
const ok = (r: any) => { if (!r.ok) throw new Error(r.error); return r; };

describe('analyse', () => {
  it('commandes connues, accents tolérés ; le reste est ignoré', () => {
    expect(parseSceneCommandLine('/étape Diplôme')?.name).toBe('etape');
    expect(parseSceneCommandLine('/Lieu  Le hall')?.args).toBe('Le hall');
    expect(parseSceneCommandLine('/court bonjour')).toBeNull();
    expect(parseSceneCommandLine('bonjour')).toBeNull();
  });
  it('commandes en tête, puis le message', () => {
    const r = splitCommandMessage('/lieu Hall\n/entre Murphy\nJe le regarde.');
    expect(r.commands.map((c) => c.name)).toEqual(['lieu', 'entre']);
    expect(r.rest).toBe('Je le regarde.');
    expect(splitCommandMessage('Bonjour /lieu x').commands).toEqual([]);
  });
  it('chaque commande a un usage et une description', () => {
    for (const c of SCENE_COMMANDS) { expect(c.usage).toMatch(/^\//); expect(c.description.length).toBeGreaterThan(5); }
  });
});

describe('exécution', () => {
  it('/lieu, /entre, /sort : scène suivie', () => {
    let s: any = base();
    s = recordChange(s, ok(run(s, '/lieu Le hall')).change);
    s = recordChange(s, ok(run(s, '/entre Murphy, Ashley')).change);
    s = recordChange(s, ok(run(s, '/sort ashley')).change);
    expect(s.liveScene).toEqual({ place: 'Le hall', present: ['Murphy'], left: ['ashley'] });
  });
  it('/temps : horloge, besoins, changement de jour signalé', () => {
    const r = ok(run(base(), '/temps +12h'));
    const s: any = recordChange(base() as any, r.change);
    expect(s.world.clock).toBe('2026-03-15 09:30');
    expect(r.dayChanged).toBeTruthy();
    expect(s.featureContent.needs.hunger).toBeLessThan(50);
    expect(run(base(), '/temps demain').ok).toBe(false);
  });
  it('/mort et /vivant (drapeau résurrection obligatoire)', () => {
    let s: any = base();
    s = recordChange(s, ok(run(s, '/mort Murphy')).change);
    expect(s.memory.characters[0].status).toBe('mort');
    expect(run(s, '/vivant Murphy').ok).toBe(false);
    const r = ok(run(s, '/vivant Murphy résurrection'));
    s = recordChange(s, r.change);
    expect(s.memory.characters[0].status).toBe('vivant');
    expect(run(base(), '/mort Inconnu').ok).toBe(false);
  });
  it('fiche modifiée à la main : la joueuse peut la changer, l’IA seulement proposer', () => {
    expect(ok(run(base(), '/mort Homelander', 'command')).change.state).toBe('applied');
    const tag = ok(run(base(), '/mort Homelander', 'tag')).change;
    expect(tag.state).toBe('suggested');
    expect((recordChange(base() as any, tag) as any).memory.characters[1].status).toBeUndefined();
  });
  it('/objet + et -, annulable', () => {
    let s: any = base();
    const add = ok(run(s, '/objet +Clé rouillée x2')).change;
    s = recordChange(s, add);
    expect(s.featureContent.inventory[0]).toMatchObject({ name: 'Clé rouillée', quantity: 2 });
    s = recordChange(s, ok(run(s, '/objet -clé rouillée')).change);
    expect(s.featureContent.inventory).toEqual([]);
    expect(run(s, '/objet -Clé rouillée').ok).toBe(false);
    s = undoChange(s, add.id);
    expect(s.featureContent.inventory).toEqual([]);
  });
  it('téléphone : contact, numéro, message', () => {
    let s: any = base();
    s = recordChange(s, ok(run(s, '/contact Murphy 555-123')).change);
    expect(s.featureContent.contacts.map((c: any) => c.name)).toContain('Murphy');
    expect(s.featureContent.knownNumbers[0].number).toBe('555-123');
    s = recordChange(s, ok(run(s, '/message Murphy : Tu es où ?')).change);
    expect(s.featureContent.messages[0]).toMatchObject({ from: 'Murphy', content: 'Tu es où ?', read: false });
    expect(run(s, '/message Personne : salut').ok).toBe(false);
    s = recordChange(s, ok(run(s, '/numero Homelander')).change);
    expect(s.featureContent.pendingNumberGivenTo).toEqual(['Homelander']);
  });
  it('compétences, niveaux, étapes de vie, besoins, objectif', () => {
    let s: any = base();
    s = recordChange(s, ok(run(s, '/competence Crochetage +30')).change);
    expect(s.featureContent.skills[0]).toMatchObject({ name: 'Crochetage', xp: 30 });
    s = recordChange(s, ok(run(s, '/niveau crochetage 4')).change);
    expect(s.featureContent.skills[0].level).toBe(4);
    expect(run(s, '/niveau crochetage 12').ok).toBe(false);
    s = recordChange(s, ok(run(s, '/etape Premier vol : la nuit du hall')).change);
    expect(s.featureContent.lifeStages[0].title).toBe('Premier vol');
    s = recordChange(s, ok(run(s, '/besoin énergie -20')).change);
    expect(s.featureContent.needs.energy).toBe(30);
    s = recordChange(s, ok(run(s, '/besoin faim =90')).change);
    expect(s.featureContent.needs.hunger).toBe(90);
    s = recordChange(s, ok(run(s, '/objectif Trouver Murphy')).change);
    expect(s.world.objectives.split('\n')[0]).toBe('Trouver Murphy');
  });
  it('module désactivé : refus propre', () => {
    const r = run(base(), '/objet +Clé', 'command', { inventory: false });
    expect(r.ok).toBe(false);
    expect((r as any).error).toContain('Inventaire');
    expect(run(base(), '/besoin faim +5', 'command', {}).ok).toBe(false);
  });
});

describe('scène dans le prompt', () => {
  it('lieu et présents dans l’état du monde (blocs modifiables)', () => {
    const sim = normalizeSimulationData({ world: { title: 'T', clock: '2026-03-14 21:30' }, liveScene: { place: 'Le hall', present: ['Murphy'] } });
    const v = buildRoleplayTurn(sim, {}).volatile;
    expect(v).toContain('Lieu actuel de la scène : Le hall.');
    expect(v).toContain('Personnages présents dans la scène : Murphy.');
    const perso = buildRoleplayTurn(sim, { ruleOverrides: { scenePlaceLine: 'Où : {lieu}' } }).volatile;
    expect(perso).toContain('Où : Le hall');
  });
  it('sans scène suivie : rien d’ajouté', () => {
    expect(normalizeLiveScene({ present: [] })).toBeUndefined();
    const sim = normalizeSimulationData({ world: { title: 'T', clock: '2026-03-14 21:30' } });
    expect(buildRoleplayTurn(sim, {}).volatile).not.toContain('Lieu actuel');
  });
});
