import { describe, expect, it } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { KNOWLEDGE_RULE, NARRATION_REMINDER, TENSE_SCENE_RULE, buildSceneRecallBlock, textTail } from '@/services/roleplayNarration';
import { CLOCK_MARKER_RULE, parseTimeMarker } from '@/types/simulationClock';
import { emptySimulationData, normalizeSimulationData } from '@/types/simulation';
import { emptyMemoryItem, emptySimulationMemory, mergeMemoryItems, normalizeSimulationMemory } from '@/types/simulationMemory';

function sim() {
  const s = emptySimulationData();
  s.memory = emptySimulationMemory({
    initialized: true,
    characters: [
      emptyMemoryItem({
        name: 'Homelander',
        age: '18',
        personality: 'Naïf, impulsif, se croit le héros.',
        userEdited: true,
      }),
    ],
  });
  return s;
}

describe('buildRoleplayTurn — lot 1', () => {
  it('bloc stable : règles de narration sans exemple, et la règle de temps interdit les sauts en scène tendue', () => {
    const { stable } = buildRoleplayTurn(sim(), {});
    expect(stable).toContain('RÈGLES DE NARRATION');
    expect(stable).toContain('TECHNIQUES D’ÉCRITURE');
    expect(stable).toContain('JAMAIS pendant une scène tendue');
    expect(CLOCK_MARKER_RULE).toContain('JAMAIS pendant une scène tendue');
  });

  it('le bloc stable ne dépend pas des messages récents (cache du moteur préservé)', () => {
    const a = buildRoleplayTurn(sim(), { recentTexts: ['Homelander entre.'] }).stable;
    const b = buildRoleplayTurn(sim(), { recentTexts: ['Il fait beau.'] }).stable;
    expect(a).toBe(b);
  });

  it('bloc volatile : le garde-fou vient EN DERNIER, après les injections du tour', () => {
    const { volatile } = buildRoleplayTurn(sim(), { turnInjections: ['[MODE: COURT]'], recentTexts: ['Homelander entre.'] });
    const iMode = volatile.indexOf('[MODE: COURT]');
    const iGuard = volatile.indexOf('RAPPEL DE NARRATION');
    expect(iMode).toBeGreaterThan(-1);
    expect(iGuard).toBeGreaterThan(iMode);
    expect(volatile).toContain(NARRATION_REMINDER);
    expect(volatile).toContain('Homelander — 18 ans. Naïf, impulsif, se croit le héros.');
  });

  it('scène tendue : le volatile interdit [TEMPS], placé tout à la fin', () => {
    const { volatile } = buildRoleplayTurn(sim(), {
      recentTexts: ['Je me cache derrière le meuble, j’ai peur.', 'Homelander cherche. Danger.'],
    });
    expect(volatile.trimEnd().endsWith(TENSE_SCENE_RULE)).toBe(true);
  });

  it('scène calme : pas de règle de temps continu', () => {
    const { volatile } = buildRoleplayTurn(sim(), { recentTexts: ['Nous prenons le thé.'] });
    expect(volatile).not.toContain('TEMPS CONTINU');
  });

  it('sans mémoire ni messages : fonctionne et rappelle quand même la narration', () => {
    const { volatile } = buildRoleplayTurn(emptySimulationData(), {});
    expect(volatile).toContain(NARRATION_REMINDER);
  });
});

describe('fiche personnage : anciens champs et répliques modèles', () => {
  it('« Traits clés » et « N’est pas » migrent à la fin des informations complémentaires, sans perte ni doublon', () => {
    const legacy = { name: 'X', extraInfo: 'Déjà là.', coreTraits: 'naïf', notThis: 'pas cruel', userEdited: true } as any;
    const once = normalizeSimulationMemory({ initialized: true, characters: [legacy] }).characters[0];
    expect(once.extraInfo).toBe('Déjà là.\nTraits clés (ancien champ) : naïf\nCe que ce personnage n’est pas (ancien champ) : pas cruel');
    expect((once as any).coreTraits).toBeUndefined();
    expect((once as any).notThis).toBeUndefined();
    const twice = normalizeSimulationMemory({ initialized: true, characters: [{ ...once, coreTraits: 'naïf', notThis: 'pas cruel' }] }).characters[0];
    expect(twice.extraInfo).toBe(once.extraInfo);
    expect(normalizeSimulationMemory({ initialized: true, characters: [{ name: 'Y', coreTraits: 'seul' }] }).characters[0].extraInfo).toBe('Traits clés (ancien champ) : seul');
  });

  it('répliques modèles : ancien texte → une bulle par ligne ; survivent à la sauvegarde', () => {
    const mem = normalizeSimulationMemory({ initialized: true, characters: [{ name: 'X', sampleLines: 'Un\n\n Deux ' }] });
    expect(mem.characters[0].sampleLines).toEqual(['Un', 'Deux']);
    const back = normalizeSimulationMemory(JSON.parse(JSON.stringify(mem)));
    expect(back.characters[0].sampleLines).toEqual(['Un', 'Deux']);
  });

  it('ne sont pas écrasées par une mise à jour automatique de la mémoire', () => {
    const prev = [emptyMemoryItem({ name: 'Homelander', sampleLines: ['Salut'], userEdited: true })];
    const auto = [emptyMemoryItem({ name: 'Homelander', personality: 'nouveau trait détecté par l’IA' })];
    expect(mergeMemoryItems(prev, auto)[0].sampleLines).toEqual(['Salut']);
    const prevAuto = [emptyMemoryItem({ name: 'Homelander', sampleLines: ['Salut'] })];
    expect(mergeMemoryItems(prevAuto, auto)[0].sampleLines).toEqual(['Salut']);
  });
});

describe('marqueur de temps', () => {
  it('le marqueur [TEMPS:+5min] est toujours reconnu (l’appli l’ignore en scène tendue, voir chat.tsx)', () => {
    expect(parseTimeMarker('[TEMPS:+5min]\nSuite')?.minutes).toBe(5);
  });
});

describe('prompt stable sans exemple à recopier', () => {
  it('aucune réplique d’exemple : pas de phrase complète entre guillemets, pas de bloc de personnage rempli', () => {
    const s = sim();
    s.world.introduction = '';
    const { stable } = buildRoleplayTurn(s, { narrationLanguage: 'fr' });
    // Toute citation « … » du prompt stable est un nom de section ou de symbole, jamais une phrase de 4 mots ou plus.
    const quoted = [...stable.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]);
    const sentences = quoted.filter((q) => q.split(/\s+/).length >= 4 && /[.!?…]$/.test(q));
    expect(sentences).toEqual([]);
    expect(stable).not.toMatch(/exemple de (bonne )?réponse/i);
    // Les seuls blocs <<<char:…>>> sont les gabarits du format, sans contenu inventé.
    const chars = [...stable.matchAll(/<<<char:([^>]*)>>>/g)].map((m) => m[1]);
    expect(chars.every((c) => c === 'Nom' || c === 'NomExactDuPersonnage' || c === '…')).toBe(true);
  });

  it('langue : la narration suit l’appli, les personnages leur langue d’origine (stable et rappel en fin)', () => {
    const { stable, volatile } = buildRoleplayTurn(sim(), { narrationLanguage: 'fr' });
    expect(stable.startsWith('### LANGUE')).toBe(true);
    expect(volatile).toContain('chaque personnage parle la langue de sa fiche');
  });

  it('les styles de narration ne valent pas contre la fiche', () => {
    const s = sim();
    s.narrationStyleId = 'intrigue';
    const { stable } = buildRoleplayTurn(s, {});
    expect(stable).toContain('la fiche de chaque personnage et l’état établi de la scène restent prioritaires sur ce style');
  });
});

describe('rappel de scène', () => {
  it('reprend la scène saisie par la joueuse, avec le principe de cohérence, juste avant la fiche condensée', () => {
    const s = sim();
    s.world.currentScene = 'Il vient de perdre le contrôle et ne sait pas que quelqu’un a survécu.';
    const { volatile } = buildRoleplayTurn(s, { recentTexts: ['Homelander est là.'] });
    const iScene = volatile.indexOf('RAPPEL DE SCÈNE');
    const iGuard = volatile.indexOf('RAPPEL DE NARRATION');
    expect(iScene).toBeGreaterThan(-1);
    expect(iGuard).toBeGreaterThan(iScene);
    expect(volatile).toContain('ne sait pas que quelqu’un a survécu');
    expect(volatile).toContain(KNOWLEDGE_RULE);
    // Seuls le rappel de narration / la fiche (et éventuellement le temps continu) suivent.
    expect(volatile.indexOf('Rappel de longueur')).toBeLessThan(iScene);
  });

  it('sans scène saisie, en début de partie : reprend la fin de l’introduction', () => {
    const s = sim();
    s.world.introduction = 'Première phrase du décor. ' + 'Phrase de remplissage. '.repeat(60) + 'Dernière phrase de la situation.';
    const { volatile } = buildRoleplayTurn(s, { recentTexts: ['bonjour'] });
    expect(volatile).toContain('Situation de départ (fin de l’introduction)');
    expect(volatile).toContain('Dernière phrase de la situation.');
    expect(volatile).not.toContain('Première phrase du décor.');
  });

  it('sans scène saisie, partie avancée : pas de rappel périmé', () => {
    const s = sim();
    s.world.introduction = 'Le décor de départ.';
    const { volatile } = buildRoleplayTurn(s, { recentTexts: Array.from({ length: 12 }, () => 'tour') });
    expect(volatile).not.toContain('RAPPEL DE SCÈNE');
  });

  it('la scène saisie est bornée et survit à la relecture des données', () => {
    const s = normalizeSimulationData({ world: { currentScene: '  x '.repeat(1000) } });
    expect(s.world.currentScene?.startsWith('x')).toBe(true);
    expect(buildSceneRecallBlock({ currentScene: s.world.currentScene, messageCount: 1 }).length).toBeLessThan(1400);
    expect(normalizeSimulationData({ world: {} }).world.currentScene).toBeUndefined();
  });

  it('textTail garde des phrases entières', () => {
    expect(textTail('Un. Deux deux. Trois trois trois.', 20)).toBe('Deux deux. Trois trois trois.'.length <= 20 ? 'Deux deux. Trois trois trois.' : 'Trois trois trois.');
  });
});
