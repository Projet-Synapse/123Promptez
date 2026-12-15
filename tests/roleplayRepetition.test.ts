import { describe, expect, it } from 'vitest';
import {
  BANNED_DEFAULTS_VERSION,
  DEFAULT_BANNED_PHRASES,
  analyzeRepetition,
  buildAvoidInstruction,
  findBannedPhrases,
  normalizeBannedPhrases,
  pickBetter,
  sentences,
  words,
} from '@/services/roleplayRepetition';
import { DEFAULT_ROLEPLAY_SETTINGS, normalizeRoleplaySettings } from '@/contexts/ProfileContext';

const PREV_1 = '*Homelander avance lentement dans le couloir.* Votre cœur bat à tout rompre, amplifié par l’horreur qui s’est abattue sur vous.';
const PREV_2 = '<<<char:Homelander>>>\n*Il tourne la tête.* « Tu ne peux pas me fuir pour toujours. »';
const PREV_3 = 'Le silence retombe sur la pièce. Une lampe grésille au plafond.';

describe('détection de répétition', () => {
  it('repère une phrase reprise mot pour mot d’une réponse précédente', () => {
    const r = analyzeRepetition(
      '*Il observe.* Votre cœur bat à tout rompre, amplifié par l’horreur qui s’est abattue sur vous. Un verre se brise.',
      [PREV_1, PREV_3],
    );
    expect(r.issues.filter((i) => i.kind === 'repeat')).toHaveLength(1);
    expect(r.issues[0].text).toContain('Votre cœur bat');
  });

  it('repère une phrase « presque » identique (un mot changé)', () => {
    const r = analyzeRepetition('Votre cœur bat à tout rompre, amplifié par la terreur qui s’est abattue sur vous.', [PREV_1]);
    expect(r.score).toBe(1);
  });

  it('ne signale pas deux textes différents', () => {
    const r = analyzeRepetition('Une porte claque au fond du couloir. Quelqu’un descend l’escalier en courant.', [PREV_1, PREV_2, PREV_3]);
    expect(r.score).toBe(0);
  });

  it('ignore les expressions banales faites de mots-outils', () => {
    const r = analyzeRepetition('Je ne sais pas ce que tu as dit hier.', ['Je ne sais pas ce que tu veux dire.']);
    expect(r.score).toBe(0);
  });

  it('ne compare qu’aux 3 dernières réponses', () => {
    const old = 'Une odeur métallique envahit lentement la pièce sombre.';
    const r = analyzeRepetition(old, [old, PREV_1, PREV_2, PREV_3]);
    expect(r.score).toBe(0);
  });

  it('ignore les marqueurs de format, de temps et de fin', () => {
    const r = analyzeRepetition('[TEMPS:+5min]\n<<<narr>>>\n*Une lampe grésille au plafond.*', ['<<<narr>>>\n*Le silence retombe. Une lampe grésille au plafond.*']);
    expect(r.issues.filter((i) => i.kind === 'repeat').length).toBeLessThanOrEqual(1);
    expect(sentences('[TEMPS:+5min]\n<<<narr>>>\n*Bonjour toi.*').join(' ')).not.toMatch(/TEMPS|<<</);
  });

  it('une réponse vide ou sans historique ne plante pas', () => {
    expect(analyzeRepetition('', []).score).toBe(0);
    expect(analyzeRepetition('Bonjour à tous les amis.', []).score).toBe(0);
  });
});

describe('liste noire de clichés', () => {
  it('trouve « comme un prédateur » sans tenir compte de la casse, des accents ni de la ponctuation', () => {
    expect(findBannedPhrases('Il avance, COMME UN PREDATEUR…', ['comme un prédateur'])).toEqual(['comme un prédateur']);
  });

  it('trouve « tu ne peux pas me fuir pour toujours » dans une réplique', () => {
    const r = analyzeRepetition('Homelander: « Tu ne peux pas me fuir, pour toujours. »', [], DEFAULT_BANNED_PHRASES);
    expect(r.issues.map((i) => i.kind)).toEqual(['banned']);
  });

  it('gère le joker * (0 à 3 mots)', () => {
    const b = ['un frisson * l’échine'];
    expect(findBannedPhrases('Un frisson lui parcourt l’échine.', b)).toHaveLength(1);
    expect(findBannedPhrases('Un frisson l’échine', b)).toHaveLength(1);
    expect(findBannedPhrases('Un frisson très très très très long l’échine', b)).toHaveLength(0);
  });

  it('ne se déclenche pas sur un mot contenu dans un autre', () => {
    expect(findBannedPhrases('Les prédateurs rôdent.', ['prédateur'])).toEqual([]);
  });

  it('la liste par défaut contient les deux exemples de Marianne et des clichés courants', () => {
    expect(DEFAULT_BANNED_PHRASES).toContain('comme un prédateur');
    expect(DEFAULT_BANNED_PHRASES).toContain('tu ne peux pas me fuir pour toujours');
    expect(DEFAULT_BANNED_PHRASES.length).toBeGreaterThanOrEqual(10);
  });

  it('la liste par défaut ne signale pas un texte neutre', () => {
    expect(findBannedPhrases('Mira pose la lanterne et descend l’escalier en silence.', DEFAULT_BANNED_PHRASES)).toEqual([]);
  });

  it('normalise la saisie : lignes vides, doublons, espaces', () => {
    expect(normalizeBannedPhrases('  Comme un prédateur \n\n comme un predateur\nfrisson *\n')).toEqual(['Comme un prédateur', 'frisson *']);
    expect(normalizeBannedPhrases(undefined)).toEqual([]);
  });
});

describe('réécriture', () => {
  const report = analyzeRepetition('Il avance comme un prédateur. Votre cœur bat à tout rompre, amplifié par l’horreur qui s’est abattue sur vous.', [PREV_1], DEFAULT_BANNED_PHRASES);

  it('la consigne ne cite jamais les tournures repérées (pas d’éléphant rose)', () => {
    const txt = buildAvoidInstruction(report);
    expect(txt).toContain('RÉÉCRITURE DEMANDÉE');
    expect(txt).not.toContain('comme un prédateur');
    expect(txt).not.toMatch(/ÉVITE|«/);
    const many = { issues: Array.from({ length: 12 }, (_, i) => ({ kind: 'banned' as const, text: `cliché ${i}` })), score: 12 };
    expect(buildAvoidInstruction(many)).not.toContain('cliché');
  });

  it('garde la réécriture seulement si elle est meilleure', () => {
    const bad = { issues: [], score: 2 };
    const good = { issues: [], score: 0 };
    expect(pickBetter('A', 'B', bad, good)).toBe('B');
    expect(pickBetter('A', 'B', good, bad)).toBe('A');
    expect(pickBetter('A', 'B', bad, bad)).toBe('A');
    expect(pickBetter('A', '  ', bad, good)).toBe('A');
  });
});

describe('réglages de roleplay', () => {
  it('par défaut : anti-répétition activée et liste noire préremplie', () => {
    const s = normalizeRoleplaySettings(undefined);
    expect(s.antiRepeat).toBe(true);
    expect(s.bannedPhrases).toEqual(DEFAULT_BANNED_PHRASES);
  });

  it('un ancien profil (sans ces champs) reçoit les défauts', () => {
    const s = normalizeRoleplaySettings({ maxUserChars: 500, maxBotChars: 1500 });
    expect(s.maxUserChars).toBe(500);
    expect(s.bannedPhrases.length).toBeGreaterThan(5);
  });

  it('une liste vidée volontairement reste vide, une liste personnalisée est conservée', () => {
    expect(normalizeRoleplaySettings({ bannedPhrases: [] }).bannedPhrases).toEqual([]);
    expect(normalizeRoleplaySettings({ bannedPhrases: ['mon cliché', ' mon cliché '], bannedDefaultsVersion: BANNED_DEFAULTS_VERSION }).bannedPhrases).toEqual(['mon cliché']);
    expect(normalizeRoleplaySettings({ antiRepeat: false }).antiRepeat).toBe(false);
  });

  it('les défauts ne partagent pas leur tableau avec le réglage modifiable', () => {
    const s = normalizeRoleplaySettings(undefined);
    s.bannedPhrases.push('x');
    expect(DEFAULT_ROLEPLAY_SETTINGS.bannedPhrases).not.toContain('x');
  });
});

describe('words', () => {
  it('normalise accents, apostrophes et ponctuation', () => {
    expect(words('L’échine… Écoute-moi !')).toEqual(['l', 'echine', 'ecoute', 'moi']);
  });
});

describe('liste noire : clichés anglais et mise à niveau des profils', () => {
  it('reconnaît les clichés anglais', () => {
    expect(findBannedPhrases('You’re not hiding well, little mouse.', DEFAULT_BANNED_PHRASES)).toContain('little mouse');
    expect(findBannedPhrases('"You can’t hide from me," he said.', DEFAULT_BANNED_PHRASES)).toContain('you can’t hide from me');
  });

  it('un profil enregistré avec l’ancienne liste reçoit une fois les nouvelles entrées, sans perdre les siennes', () => {
    const s = normalizeRoleplaySettings({ bannedPhrases: ['ma tournure perso'] });
    expect(s.bannedPhrases).toContain('ma tournure perso');
    expect(s.bannedPhrases).toContain('little mouse');
    expect(s.bannedDefaultsVersion).toBe(BANNED_DEFAULTS_VERSION);
  });

  it('une fois à jour, une entrée retirée par la joueuse ne revient pas', () => {
    const s = normalizeRoleplaySettings({ bannedPhrases: ['ma tournure perso'], bannedDefaultsVersion: BANNED_DEFAULTS_VERSION });
    expect(s.bannedPhrases).toEqual(['ma tournure perso']);
  });
});

describe('liste noire : équivalents français (version 3)', () => {
  it('reconnaît les clichés français, ligatures comprises', () => {
    expect(findBannedPhrases('Je peux entendre ton cœur battre, petite souris…', DEFAULT_BANNED_PHRASES)).toEqual(expect.arrayContaining(['petite souris', 'entendre ton cœur battre']));
    expect(findBannedPhrases('« Tu ne peux pas te cacher. »', DEFAULT_BANNED_PHRASES)).toContain('tu ne peux pas te cacher');
  });

  it('profil en version 2 personnalisé : reçoit les entrées françaises, garde ses retraits et ajouts', () => {
    const s = normalizeRoleplaySettings({ bannedPhrases: ['ma tournure perso', 'little mouse'], bannedDefaultsVersion: 2 });
    expect(s.bannedPhrases).toContain('ma tournure perso');
    expect(s.bannedPhrases).toContain('petite souris');
    expect(s.bannedPhrases).not.toContain('like a predator');
    expect(s.bannedPhrases.slice(0, 2)).toEqual(['ma tournure perso', 'little mouse']);
  });

  it('liste vidée volontairement : reste vide', () => {
    expect(normalizeRoleplaySettings({ bannedPhrases: [], bannedDefaultsVersion: 2 }).bannedPhrases).toEqual([]);
  });

  it('version 1 → reçoit les entrées anglaises puis françaises', () => {
    const s = normalizeRoleplaySettings({ bannedPhrases: ['x'] });
    expect(s.bannedPhrases).toEqual(expect.arrayContaining(['little mouse', 'petite souris']));
  });
});
