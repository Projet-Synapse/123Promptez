import { describe, expect, it } from 'vitest';
import {
  GUARD_LIMITS,
  NARRATION_REMINDER,
  NARRATION_RULES,
  buildLanguageReminder,
  buildLanguageRule,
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
  notThis: 'Pas le Homelander adulte de la série : ni sadique ni calculateur, il se croit le héros.',
  sampleLines: '« Je ne voulais pas que ça arrive… »\n- Il y a quelqu’un ? Dites quelque chose, s’il vous plaît.\nTroisième ligne ignorée',
  characterCategory: 'principal',
});
const stillwell = emptyMemoryItem({ name: 'Madelyn Stillwell', personality: 'Figure maternelle de substitution, manipulatrice.' });
const kyani = emptyMemoryItem({ name: 'Kyani Larsson', isPlayerPersona: true, personality: 'La protagoniste.' });

describe('règles de narration', () => {
  it('contiennent les règles fixes et les techniques d’écriture', () => {
    for (const k of ['Ne reformule', 'pensées, les émotions, les sensations, les gestes, les paroles', 'Fais vivre le monde', 'Ne répète aucune phrase', 'ouverture', 'italique', 'Ton :', 'Continuité', 'TECHNIQUES D’ÉCRITURE', 'Ponctuation expressive', 'Rythme', 'Registre']) {
      expect(NARRATION_RULES).toContain(k);
    }
  });

  it('ne contiennent AUCUN exemple de scène ni de réplique (le modèle les recopiait)', () => {
    expect(NARRATION_RULES).not.toMatch(/exemple de (bonne )?réponse/i);
    expect(NARRATION_RULES).not.toMatch(/<<<narr>>>/);
    expect(NARRATION_RULES).not.toMatch(/<<<char:(?!Nom>>>)/);
    expect(NARRATION_RULES).not.toMatch(/dernière chance|montrez-vous|mira|homelander|prédateur/i);
  });

  it('l’ouverture n’impose plus de menace et la tension n’est pas obligatoire', () => {
    expect(NARRATION_RULES).not.toMatch(/menace qui approche/i);
    expect(NARRATION_RULES).toContain('La tension n’est pas obligatoire');
    expect(NARRATION_REMINDER).not.toMatch(/menace/i);
  });
});

describe('règle de langue', () => {
  it('narration dans la langue de l’appli, personnages dans la langue de leur fiche ou de leur origine', () => {
    const rule = buildLanguageRule('fr');
    expect(rule).toContain('Narration (descriptions, actions, ambiance) : toujours en français');
    expect(rule).toContain('chaque personnage parle dans la langue indiquée sur sa fiche');
    expect(rule).not.toMatch(/répliques? (doivent|toujours) en français/i);
    expect(buildLanguageRule('en')).toContain('toujours en anglais');
    expect(buildLanguageReminder(undefined)).toContain('narration en français');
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

  it('utilise les traits clés saisis, avec l’âge', () => {
    const c = emptyMemoryItem({ name: 'X', age: '18', personality: 'long texte inutile', coreTraits: 'naïf, impulsif, cherche un lien' });
    expect(condensedTraits(c)).toBe('18 ans. naïf, impulsif, cherche un lien');
  });

  it('retombe sur un extrait de la personnalité, borné', () => {
    const c = emptyMemoryItem({ name: 'X', personality: 'a '.repeat(500) });
    expect(condensedTraits(c).length).toBeLessThanOrEqual(GUARD_LIMITS.coreTraits + 1);
  });

  it('n’ajoute pas l’âge s’il est déjà dans le texte', () => {
    const c = emptyMemoryItem({ name: 'X', age: '18', coreTraits: '18 ans, naïf' });
    expect(condensedTraits(c)).toBe('18 ans, naïf');
  });

  it('retient 2 répliques modèles, sans guillemets ni puces', () => {
    expect(parseSampleLines(homelander.sampleLines)).toEqual([
      'Je ne voulais pas que ça arrive…',
      'Il y a quelqu’un ? Dites quelque chose, s’il vous plaît.',
    ]);
    expect(parseSampleLines(undefined)).toEqual([]);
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
  it('contient traits, « n’est PAS » et répliques modèles du PNJ présent', () => {
    const block = buildCharacterGuardBlock([homelander, stillwell], ['Homelander cherche dans la pièce.']);
    expect(block).toContain('Homelander — 18 ans.');
    expect(block).toContain('Ce personnage n’est PAS : Pas le Homelander adulte de la série : ni sadique ni calculateur, il se croit le héros.');
    expect(block).toContain('« Je ne voulais pas que ça arrive… »');
    expect(block).not.toContain('Stillwell');
    expect(block).toContain(NARRATION_REMINDER);
  });

  it('rappelle toujours la narration, même sans aucune fiche', () => {
    const block = buildCharacterGuardBlock([], ['bonjour']);
    expect(block).toContain(NARRATION_REMINDER);
    expect(block).not.toContain('Personnages présents');
  });

  it('reste court : 3 PNJ au maximum, fiche bornée (petit modèle, contexte de 8 192 jetons)', () => {
    const big = (n: string) => emptyMemoryItem({ name: n, personality: 'mot '.repeat(400), notThis: 'non '.repeat(300), sampleLines: 'ligne '.repeat(200) });
    const chars = ['Alice', 'Bruno', 'Chloe', 'Denis'].map(big);
    const block = buildCharacterGuardBlock(chars, ['Alice Bruno Chloe Denis']);
    expect(block.length).toBeLessThan(3600); // ~900 jetons au pire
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
