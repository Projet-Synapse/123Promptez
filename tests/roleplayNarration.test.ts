import { describe, expect, it } from 'vitest';
import {
  GUARD_LIMITS,
  NARRATION_REMINDER,
  NARRATION_RULES,
  buildLanguageLine,
  buildCharacterGuardBlock,
  clip,
  condensedTraits,
  isTenseScene,
  parseSampleLines,
  selectPresentCharacters,
} from '@/services/roleplayNarration';
import { emptyMemoryItem } from '@/types/simulationMemory';

const homelander = emptyMemoryItem({
  name: 'Homelander',
  age: '18',
  personality: 'Jeune héros naïf et impulsif, en quête d’un lien. Il se croit du côté du bien. Manipulable par Vought. Très insécure.',
  sampleLines: ['« Je ne voulais pas que ça arrive… »', '- Il y a quelqu’un ? Dites quelque chose, s’il vous plaît.', 'Troisième ligne ignorée'],
  characterCategory: 'principal',
});
const stillwell = emptyMemoryItem({ name: 'Madelyn Stillwell', personality: 'Figure maternelle de substitution, manipulatrice.' });
const kyani = emptyMemoryItem({ name: 'Kyani Larsson', isPlayerPersona: true, personality: 'La protagoniste.' });

describe('règles de narration', () => {
  it('sont vides par défaut (page blanche : aucune consigne ajoutée par l’application)', () => {
    expect(NARRATION_RULES).toBe('');
    expect(NARRATION_REMINDER).toBe('');
  });
});

describe('ligne de langue', () => {
  it('est vide par défaut (page blanche)', () => {
    expect(buildLanguageLine('fr')).toBe('');
    expect(buildLanguageLine('en')).toBe('');
    expect(buildLanguageLine(undefined)).toBe('');
  });
});

describe('fiche condensée', () => {
  it('clip coupe en fin de phrase quand c’est possible', () => {
    expect(clip('Une phrase courte. Une autre phrase qui dépasse largement la limite.', 30)).toBe('Une phrase courte.');
    expect(clip('court', 30)).toBe('court');
  });

  it('clip coupe sur un mot avec une ellipse sinon', () => {
    const out = clip('un deux trois quatre cinq six sept huit neuf dix', 20);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(21);
  });

  it('utilise la personnalité, avec l’âge', () => {
    const c = emptyMemoryItem({ name: 'X', age: '18', personality: 'naïf, impulsif, cherche un lien' });
    expect(condensedTraits(c)).toBe('18 ans. naïf, impulsif, cherche un lien');
  });

  it('retombe sur un extrait de la personnalité, borné', () => {
    const c = emptyMemoryItem({ name: 'X', personality: 'a '.repeat(500) });
    expect(condensedTraits(c).length).toBeLessThanOrEqual(GUARD_LIMITS.personality + 1);
  });

  it('n’ajoute pas l’âge s’il est déjà dans le texte', () => {
    const c = emptyMemoryItem({ name: 'X', age: '18', personality: '18 ans, naïf' });
    expect(condensedTraits(c)).toBe('18 ans, naïf');
  });

  it('retient 2 répliques modèles, sans guillemets ni puces', () => {
    expect(parseSampleLines(homelander.sampleLines)).toEqual([
      'Je ne voulais pas que ça arrive…',
      'Il y a quelqu’un ? Dites quelque chose, s’il vous plaît.',
    ]);
    expect(parseSampleLines(undefined)).toEqual([]);
    expect(parseSampleLines('a\nb\nc')).toEqual(['a', 'b']);
  });
});

describe('PNJ présents', () => {
  it('trouve un PNJ cité par son nom, sans tenir compte des accents ni de la casse', () => {
    const out = selectPresentCharacters([homelander, stillwell], ['La porte claque. HOMELANDER entre.']);
    expect(out.map((c) => c.name)).toEqual(['Homelander']);
  });

  it('trouve un PNJ par un mot de son nom (4 lettres ou plus)', () => {
    const out = selectPresentCharacters([homelander, stillwell], ['Stillwell sourit.']);
    expect(out.map((c) => c.name)).toEqual(['Madelyn Stillwell']);
  });

  it('exclut toujours le persona joueur', () => {
    const out = selectPresentCharacters([kyani, homelander], ['Kyani se cache. Homelander cherche.']);
    expect(out.map((c) => c.name)).toEqual(['Homelander']);
  });

  it('ne confond pas un mot contenu dans un autre', () => {
    const deep = emptyMemoryItem({ name: 'Deep' });
    expect(selectPresentCharacters([deep], ['Un silence profond, un deepfake.'])).toEqual([]);
  });

  it('classe le plus récemment cité d’abord et plafonne', () => {
    const many = ['Alice', 'Bruno', 'Chloe', 'Denis', 'Elodie'].map((n) => emptyMemoryItem({ name: n, personality: 'x' }));
    const out = selectPresentCharacters(many, ['Alice', 'Bruno', 'Chloe', 'Denis', 'Elodie']);
    expect(out.map((c) => c.name)).toEqual(['Elodie', 'Denis', 'Chloe']);
  });

  it('début de partie : retombe sur les PNJ qui ont un garde-fou saisi', () => {
    const out = selectPresentCharacters([stillwell, homelander], ['Je me faufile dans le couloir.']);
    expect(out.map((c) => c.name)).toEqual(['Homelander']);
  });
});

describe('bloc de garde-fou injecté à chaque tour', () => {
  const activeGuard = (id: any, vars: any = {}) =>
    id === 'guardIntro' ? 'Personnages présents :'
    : id === 'guardSamples' ? `Répliques : ${vars.repliques}`
    : id === 'narrationReminder' ? 'Rappel.'
    : '';

  it('vide par défaut ; contient l’âge, la personnalité et les répliques modèles si activé par surcharge', () => {
    expect(buildCharacterGuardBlock([homelander, stillwell], ['Homelander cherche dans la pièce.'])).toBe('');
    const block = buildCharacterGuardBlock([homelander, stillwell], ['Homelander cherche dans la pièce.'], activeGuard);
    expect(block).toContain('Homelander — 18 ans.');
    expect(block).toContain('« Je ne voulais pas que ça arrive… »');
    expect(block).not.toContain('n’est PAS');
    expect(block).not.toContain('Stillwell');
  });

  it('sans aucune fiche : vide par défaut', () => {
    expect(buildCharacterGuardBlock([], ['bonjour'])).toBe('');
  });

  it('reste court quand activé : 3 PNJ au maximum, fiche bornée', () => {
    const big = (n: string) => emptyMemoryItem({ name: n, personality: 'mot '.repeat(400), sampleLines: ['ligne '.repeat(200), 'autre '.repeat(200)] });
    const chars = ['Alice', 'Bruno', 'Chloe', 'Denis'].map(big);
    const block = buildCharacterGuardBlock(chars, ['Alice Bruno Chloe Denis'], activeGuard);
    expect(block.length).toBeLessThan(3600);
    expect(block.match(/^- /gm)?.length).toBe(3);
  });
});

describe('scène tendue', () => {
  it('détecte la scène d’horreur de la partie observée (cachée, cœur qui bat, danger)', () => {
    expect(isTenseScene([
      'Je me glisse derrière un meuble et je retiens mon souffle.',
      'Homelander cherche le moindre mouvement. Ton cœur bat à tout rompre, le danger est là.',
    ])).toBe(true);
  });

  it('ne se déclenche pas sur une scène calme', () => {
    expect(isTenseScene(['Nous prenons le thé sur la terrasse.', 'Il me parle de sa journée et sourit.'])).toBe(false);
  });

  it('un seul indice isolé ne suffit pas', () => {
    expect(isTenseScene(['Il y a du sang d’encre sur la nappe, quelle idée de peindre ici.'])).toBe(false);
  });

  it('seuls les 3 derniers messages comptent', () => {
    expect(isTenseScene([
      'Je me cache et j’ai peur.', 'On fuit.', 'Calme.', 'Il fait beau.', 'Nous mangeons.',
    ])).toBe(false);
  });
});
