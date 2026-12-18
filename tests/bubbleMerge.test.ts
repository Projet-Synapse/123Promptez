import { describe, it, expect, vi } from 'vitest';
import { layoutRoleplayBubbles } from '@/services/roleplayBubbles';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const ctx = { npcNames: ['Homelander', 'Butcher'], personaNames: ['Lamina'], presentNpcNames: ['Homelander', 'Butcher'] };

const capture = `<<<char:Homelander>>>
*Sa voix est basse, enrouée, presque douce d'une manière qui détonne avec ce qu'elle laisse derrière elle.*

*"Hey... I —"*

*Il avale sa phrase. Ses doigts tremblent contre sa paume.*

*"I'm not gonna... I'm not doing anything right now. Okay?"*

*Il s'assied lourdement par terre, dos contre le mur opposé — assez loin pour que ce soit visible qu'il ne fond pas vers elle. Ses genoux...*`;

describe('fusion des bulles consécutives d’un même personnage', () => {
  it('capture de Marianne : les 5 paragraphes d’Homelander donnent UNE bulle', () => {
    const s = layoutRoleplayBubbles(capture, ctx);
    expect(s).toHaveLength(1);
    expect(s[0].kind).toBe('char');
    expect(s[0].name).toBe('Homelander');
    const paras = s[0].content.split('\n\n');
    expect(paras).toHaveLength(5);
    expect(paras[0]).toContain('Sa voix est basse');
    expect(paras[1]).toBe('"Hey... I —"');
    expect(paras[4]).toContain("Il s'assied lourdement");
  });

  it('un autre personnage entre les deux empêche la fusion', () => {
    const s = layoutRoleplayBubbles('<<<char:Homelander>>>\n*Il sourit.*\n<<<char:Butcher>>>\n"Oi."\n<<<char:Homelander>>>\n"What?"', ctx);
    expect(s.map((x) => x.name)).toEqual(['Homelander', 'Butcher', 'Homelander']);
  });

  it('une narration entre les deux empêche la fusion', () => {
    const s = layoutRoleplayBubbles('<<<char:Homelander>>>\n*Il sourit.*\n<<<narr>>>\nLa porte claque.\n<<<char:Homelander>>>\n"What?"', ctx);
    expect(s.map((x) => x.kind)).toEqual(['char', 'narr', 'char']);
  });

  it('didascalies différentes : la seconde reste en italique dans son paragraphe', () => {
    const s = layoutRoleplayBubbles('Homelander (souriant) : "Hi."\nHomelander (froidement) : "Leave."', ctx);
    expect(s).toHaveLength(1);
    expect(s[0].stage).toBe('souriant');
    expect(s[0].content).toContain('\n\n*(froidement)* "Leave."');
  });

  it('bulles sans nom consécutives : jamais fusionnées', () => {
    const c2 = { npcNames: ['Homelander', 'Butcher'], personaNames: ['Lamina'], presentNpcNames: ['Homelander', 'Butcher'] };
    const s = layoutRoleplayBubbles('<<<narr>>>\n"Qui est là ?"\n"Moi."', c2);
    const unnamed = s.filter((x) => x.kind === 'char' && !x.name);
    expect(unnamed.length).toBe(2);
  });

  it('message de la joueuse : paragraphes consécutifs du persona regroupés', () => {
    const s = layoutRoleplayBubbles('<<<char:Lamina>>>\n*Je recule.*\n\n"Arrête."\n\n*Je tremble.*', { ...ctx, player: true });
    expect(s).toHaveLength(1);
    expect(s[0].kind).toBe('persona');
    expect(s[0].content.split('\n\n')).toHaveLength(3);
  });
});
