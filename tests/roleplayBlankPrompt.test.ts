import { describe, expect, it, vi } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { buildSystemPrompt } from '@/services/chatService';
import { ROLEPLAY_RULES, defaultRules } from '@/services/roleplayRules';
import { emptySimulationData, emptyPersona } from '@/types/simulation';
import { emptyMemoryItem, emptySimulationMemory } from '@/types/simulationMemory';
import { makeWritingGuide } from '@/services/writingGuides';

vi.mock('@/services/agentCapabilities', () => ({ buildCapabilitiesPrompt: () => '', buildWorkspaceContextPrompt: () => '' }));
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

describe('Page blanche totale — prompt de réponse RP', () => {
  it('simulation vide : zéro consigne par défaut dans stable et volatile', () => {
    const sim = emptySimulationData();
    // Aucune horloge renseignée, aucun persona nommé, aucune règle
    sim.world.clock = '';
    sim.personas = [];
    sim.activePersonaId = '';
    const { stable, volatile } = buildRoleplayTurn(sim, {
      maxBotChars: 2000,
      narrationLanguage: 'fr',
      recentTexts: ['Je me cache, j’ai peur, le danger approche, mon cœur bat.'],
    });
    // Seules les balises techniques lues par l’interface restent (aucune consigne d’écriture)
    const TECH = /^### (Format lu par l’interface|Dilemme lu par l’interface|Marqueur de temps lu par l’interface|Commandes de scène lues par l’interface)\n/;
    for (const chunk of (stable + '\n\n' + volatile).split(/\n{2,}/).filter((c) => c.trim())) {
      expect(chunk, chunk).toMatch(TECH);
    }
  });

  it('simulation remplie : contient uniquement les données et prompts de la joueuse', () => {
    const sim = emptySimulationData();
    sim.world.title = 'The Boys';
    sim.world.introduction = 'La pièce est silencieuse.';
    sim.world.backgroundContext = 'Contexte personnel.';
    sim.world.currentScene = 'Kyani est cachée derrière le pilier.';
    sim.world.rules = 'Ma règle RP personnelle.';
    sim.world.objectives = 'Quitter la pièce vivante.';
    sim.world.clock = '2026-12-19 22:00';
    sim.narrationStyleId = 'intrigue';
    sim.personas = [emptyPersona({ id: 'p1', name: 'Kyani', identity: 'Infiltrée', spokenLanguage: 'français' })];
    sim.activePersonaId = 'p1';
    sim.characters = [{ id: 'c1', name: 'Homelander', description: 'Héros instable', traits: ['impulsif'] }];
    sim.memory = emptySimulationMemory({
      initialized: true,
      characters: [emptyMemoryItem({ name: 'Homelander', personality: 'Impulsif', spokenLanguage: 'anglais', sampleLines: ['Stay right there.'] })],
    });

    const guide = makeWritingGuide('Mon guide', '# Rythme\nPhrases courtes en tension.');
    const turn = buildRoleplayTurn(sim, {
      maxBotChars: 2000,
      narrationLanguage: 'fr',
      writingGuides: [guide],
      knowledgeFolders: [{ id: 'f1', name: 'Lore', files: [{ name: 'vought.md', content: 'Vought dirige les Supes.' }] }],
      recentTexts: ['Homelander entre.'],
    });
    sim.world.knowledgeFolderIds = ['f1'];
    const withKb = buildRoleplayTurn(sim, {
      maxBotChars: 2000,
      narrationLanguage: 'fr',
      writingGuides: [guide],
      knowledgeFolders: [{ id: 'f1', name: 'Lore', files: [{ name: 'vought.md', content: 'Vought dirige les Supes.' }] }],
      recentTexts: ['Homelander entre.'],
    });

    const full = withKb.stable + '\n' + withKb.volatile;

    // Données et prompts de la joueuse présents
    expect(full).toContain('Ma règle RP personnelle.');
    expect(full).toContain('The Boys');
    expect(full).toContain('La pièce est silencieuse.');
    expect(full).toContain('Contexte personnel.');
    expect(full).toContain('Kyani est cachée derrière le pilier.');
    expect(full).toContain('Quitter la pièce vivante.');
    expect(full).toContain('Kyani');
    expect(full).toContain('Homelander');
    expect(full).toContain('langue parlée: anglais');
    expect(full).toContain('Stay right there.');
    expect(full).toContain('Mon guide');
    expect(full).toContain('Vought dirige les Supes.');
    expect(turn.volatile).toContain('Date et heure actuelles dans l’histoire');

    // Zéro consigne par défaut de l'appli
    for (const forbidden of [
      'MODE SIMULATION',
      'FORMAT DE SORTIE',
      'RÈGLES DE NARRATION',
      'TECHNIQUES D’ÉCRITURE',
      'STYLE DE NARRATION',
      'LIMITE DE LONGUEUR',
      'TEMPS IN-GAME',
      'TEMPS CONTINU',
      'DILEMMES DÉCISIFS',
      'COMMANDES DE SCÈNE',
      'RAPPEL DE SCÈNE',
      'RAPPEL DE NARRATION',
      'FORMAT (rappel)',
      'À RESPECTER',
      'NON NÉGOCIABLES',
      'Ne montre JAMAIS',
      'thinking',
      'PRIORITÉ DES CHAMPS',
      'MESSAGES DE LA JOUEUSE',
    ]) {
      expect(full, `ne doit pas contenir "${forbidden}"`).not.toContain(forbidden);
    }
  });

  it('buildSystemPrompt en RP conserve le prompt système de la joueuse intact', () => {
    const bot: any = { kbSources: [], faqItems: [], llmConfig: { systemPrompt: 'Mon prompt perso. Réponds en français.' } };
    const ws: any = { systemPrompt: '', modes: [] };
    const sys = buildSystemPrompt(bot, ws, null, [], '### Monde — Test', { roleplay: true });
    expect(sys).toContain('Mon prompt perso. Réponds en français.');
    expect(sys).toContain('### Monde — Test');
  });

  it('les prompts internes (mémoire auto, résumé de fin, chat normal) restent intacts', () => {
    for (const id of ['memoryExtractIntro', 'memoryExtractRules', 'summarySystem', 'chatCapabilitiesHeader', 'chatLangFr'] as const) {
      expect(defaultRules(id).length, id).toBeGreaterThan(20);
    }
    const rpRules = ROLEPLAY_RULES.filter((r) => r.group !== 'memoire' && r.group !== 'chat');
    for (const r of rpRules) {
      expect(r.defaultText, r.id).not.toMatch(/À RESPECTER|NON NÉGOCIABLES|Ne montre JAMAIS|thinking/i);
    }
  });
});
