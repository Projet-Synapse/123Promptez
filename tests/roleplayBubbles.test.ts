import { describe, it, expect } from 'vitest';
import { layoutRoleplayBubbles, detectUnknownSpeakers, readSpeakerLabel, tidyAsterisks } from '@/services/roleplayBubbles';
import { parseSimulationRoleplayContent } from '@/services/simulationRoleplayFormat';

const ctx = { npcNames: ['Homelander'], personaNames: ['Lamina'], presentNpcNames: ['Homelander'] };
const chars = (s: ReturnType<typeof layoutRoleplayBubbles>) => s.filter((x) => x.kind === 'char');

describe('lignes de la capture de Marianne', () => {
  it('locuteur inconnu « Nom: “…” »', () => {
    const s = layoutRoleplayBubbles('Assaillant principal: “This thing will fucking explode if I pull the trigger. So, get - the fuck back !”', ctx);
    expect(s).toEqual([{ kind: 'char', name: 'Assaillant principal', content: '“This thing will fucking explode if I pull the trigger. So, get - the fuck back !”' }]);
  });
  it('citation tronquée / non fermée', () => {
    const s = layoutRoleplayBubbles('Assaillant principal: “No, you idiot, it will expl-… !”', ctx);
    expect(chars(s)[0]).toMatchObject({ name: 'Assaillant principal' });
    expect(chars(s)[0].content).toContain('expl-…');
  });
  it('didascalie entre parenthèses, locuteur connu', () => {
    const s = layoutRoleplayBubbles("Homelander (sous le choc, regardant ce qu'il a fait): “…You weren't… You weren't supposed to do that…”", ctx);
    expect(s[0]).toMatchObject({ kind: 'char', name: 'Homelander', stage: "sous le choc, regardant ce qu'il a fait" });
  });
  it('didascalie, locuteur inconnu', () => {
    const s = layoutRoleplayBubbles("Seconde assaillante (tenant le bras de l'assaillant principal): “That was you ! What the FUCK do you think happens when you heat a fucking gun ? You stupid”", ctx);
    expect(s[0]).toMatchObject({ kind: 'char', name: 'Seconde assaillante', stage: "tenant le bras de l'assaillant principal" });
  });
  it('les quatre lignes dans un même message (intro, IA)', () => {
    const t = [
      'La scène se fige.',
      'Assaillant principal: “This thing will fucking explode if I pull the trigger. So, get - the fuck back !”',
      'Assaillant principal: “No, you idiot, it will expl-… !”',
      "Homelander (sous le choc, regardant ce qu'il a fait): “…You weren't… You weren't supposed to do that…”",
      "Seconde assaillante (tenant le bras de l'assaillant principal): “That was you !”",
    ].join('\n');
    const s = layoutRoleplayBubbles(t, ctx);
    // Adapté : les deux répliques de suite de l'Assaillant principal sont désormais regroupées dans une seule bulle.
    expect(chars(s).map((c) => c.name)).toEqual(['Assaillant principal', 'Homelander', 'Seconde assaillante']);
    expect(chars(s)[0].content).toBe('“This thing will fucking explode if I pull the trigger. So, get - the fuck back !”\n\n“No, you idiot, it will expl-… !”');
    expect(s[0]).toEqual({ kind: 'narr', content: 'La scène se fige.' });
  });
  it('mêmes lignes dans un message de la joueuse', () => {
    const s = layoutRoleplayBubbles('Assaillant principal: "Recule !"', { ...ctx, player: true });
    expect(s[0]).toMatchObject({ kind: 'char', name: 'Assaillant principal' });
  });
});

describe('garde-fous des étiquettes', () => {
  it.each([
    'Note: "ceci n\'est pas une réplique"',
    'Lieu: « la tour Vought »',
    'Il lit la pancarte : « Sortie »',
    'Il pense : « pourquoi ? »',
  ])('%s reste de la narration', (line) => {
    const s = layoutRoleplayBubbles(line, ctx);
    expect(s.every((x) => x.kind === 'narr')).toBe(true);
  });
  it('une phrase longue avant « : » n’est pas une étiquette', () => {
    expect(readSpeakerLabel('Il avance lentement vers la porte et dit calmement ceci : « Bonjour »')).toBeNull();
  });
  it('guillemets français « Nom : « … » »', () => {
    expect(layoutRoleplayBubbles('Garde : « Halte ! »', ctx)[0]).toMatchObject({ kind: 'char', name: 'Garde' });
  });
});

describe('citations en ligne', () => {
  it('locuteur nommé à proximité', () => {
    const s = layoutRoleplayBubbles('Homelander s\'approche de vous. "Tu crois pouvoir me fuir ?"', ctx);
    expect(s.map((x) => x.kind)).toEqual(['narr', 'char']);
    expect(s[1].name).toBe('Homelander');
  });
  it('sans locuteur, un seul PNJ présent : ce PNJ', () => {
    const s = layoutRoleplayBubbles('Un silence. « Pourquoi ? »', ctx);
    expect(chars(s)[0].name).toBe('Homelander');
  });
  it('sans locuteur, plusieurs PNJ présents : bulle sans nom', () => {
    const s = layoutRoleplayBubbles('Un silence. « Pourquoi ? »', { ...ctx, npcNames: ['Homelander', 'Stillwell'], presentNpcNames: ['Homelander', 'Stillwell'] });
    expect(chars(s)).toHaveLength(1);
    expect(chars(s)[0].name).toBeUndefined();
  });
  it('parole du persona jamais attribuée à un PNJ', () => {
    const s = layoutRoleplayBubbles('Tu réponds « Non. »', ctx);
    expect(s.some((x) => x.kind === 'persona')).toBe(true);
    expect(chars(s)).toHaveLength(0);
  });
  it('mot court cité reste narration', () => {
    expect(layoutRoleplayBubbles('Le mot « liberté » revient.', ctx)).toEqual([{ kind: 'narr', content: 'Le mot « liberté » revient.' }]);
  });
  it('message de la joueuse : citation sans locuteur = persona', () => {
    const s = layoutRoleplayBubbles('*Je recule.* « Laisse-moi ! »', { ...ctx, player: true });
    expect(s.map((x) => x.kind)).toEqual(['narr', 'persona']);
  });
});

describe('réponses déjà bien formatées', () => {
  it('bloc <<<char>>> conservé tel quel, narration après <<<narr>>>', () => {
    const t = '<<<char:Homelander>>>\n*Il sourit.* Bonjour.\n<<<narr>>>\nLa nuit tombe.';
    expect(layoutRoleplayBubbles(t, ctx)).toEqual(parseSimulationRoleplayContent(t, ctx.npcNames));
  });
  it('ligne « **Nom** : … » d’un personnage connu sans guillemets', () => {
    expect(layoutRoleplayBubbles('**Homelander** : Tu es en retard.', ctx)).toEqual([{ kind: 'char', name: 'Homelander', content: 'Tu es en retard.' }]);
  });
  it('marqueur <<<char:Nom>>> prioritaire sur le contexte', () => {
    const s = layoutRoleplayBubbles('<<<char:Stillwell>>>\n« Bonjour. »', { ...ctx, npcNames: ['Homelander', 'Stillwell'] });
    expect(s).toEqual([{ kind: 'char', name: 'Stillwell', content: '« Bonjour. »' }]);
  });
});

describe('astérisque isolé', () => {
  it('retiré en fin de paragraphe', () => {
    expect(tidyAsterisks('Tu ranges l\'objet dans votre sac.*')).toBe("Tu ranges l'objet dans votre sac.");
    expect(layoutRoleplayBubbles('Tu ranges l\'objet dans votre sac.*', ctx)[0].content).toBe("Tu ranges l'objet dans votre sac.");
  });
  it('italique fermé et gras intacts', () => {
    expect(tidyAsterisks('*Il sourit.* **Non.**')).toBe('*Il sourit.* **Non.**');
  });
});

describe('locuteurs inconnus (candidats mémoire)', () => {
  it('détecte les locuteurs sans fiche, sans le persona ni les fiches connues', () => {
    const t = 'Assaillant principal: “A ?”\nSeconde assaillante (tenant le bras): “B”\nHomelander: “C”\nLamina: “D”\nNote: “E”';
    expect(detectUnknownSpeakers([t], ctx).map((d) => d.name)).toEqual(['Assaillant principal', 'Seconde assaillante']);
  });
  it('pas de doublon entre messages', () => {
    expect(detectUnknownSpeakers(['Garde: « A »', 'garde : « B »'], ctx)).toHaveLength(1);
  });
});
