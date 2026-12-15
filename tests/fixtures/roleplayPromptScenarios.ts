// Scénarios figés du prompt de roleplay. Le fichier roleplayPrompt.snapshot.json
// a été généré avec CES scénarios sur le code d'AVANT les règles modifiables
// (main ffdcb20) : sans surcharge, le prompt assemblé doit rester identique
// à l'octet près (tests/roleplayRules.test.ts). Régénéré volontairement par la PR
// « priorité des champs + langue + audit » (défauts modifiés, diff dans la PR).
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { buildSimulationPromptInjection, normalizeSimulationData, emptySimulationData } from '@/types/simulation';
import { buildAvoidInstruction } from '@/services/roleplayRepetition';
import { NO_MARKER_RULE, RETRY_AFTER_MARKER_NOTE } from '@/services/historyMarker';
import { makeWritingGuide } from '@/services/writingGuides';

const INTRO = 'Un héros fraîchement sorti du laboratoire vient de perdre le contrôle dans le hall. Le silence retombe. Tu es plaquée contre le mur, derrière un bureau renversé. Il ne sait pas que tu es là.';

function baseSim(): any {
  return normalizeSimulationData({
    world: {
      title: 'Monde de test',
      introduction: INTRO,
      backgroundContext: 'Contexte d’arrière-plan de test.',
      rules: 'Règle A de la joueuse.\nRègle B.',
      objectives: 'Sortir du bâtiment sans être repérée\nDéfaite : être découverte',
      welcomeMessage: 'Bienvenue dans le test.',
      // Horloge fixe : sans elle, la date du jour entrerait dans le prompt.
      clock: '2026-03-14 21:30',
    },
    personas: [{ name: 'Kyani', identity: 'Employée, 24 ans', personality: 'Prudente' }],
    memory: {
      initialized: true, persona: [], links: [], places: [], factions: [], entries: [],
      characters: [
        { id: 'c1', name: 'Homelander', age: '18', personality: 'Naïf, impulsif, avide d’être aimé.', notThis: 'Pas la version adulte de la série', sampleLines: 'I… I didn’t know.\nThey love me.', coreTraits: 'Naïf, en état de choc', characterCategory: 'principal' },
        { id: 'c2', name: 'Stan Edgar', personality: 'Calme, calculateur.' },
      ],
    },
    characters: [{ name: 'Garde', description: 'Un vigile', traits: ['nerveux'] }],
    notes: 'Note de test.',
  });
}

export function roleplayPromptScenarios(): Record<string, string> {
  const out: Record<string, string> = {};
  const guide = makeWritingGuide('Guide test', '# Guide\n## Rythme\nAlterne phrases courtes et longues.\n## Silence\nUn silence dit beaucoup.');

  const a = buildRoleplayTurn(baseSim(), {
    maxBotChars: 2000, narrationLanguage: 'fr', turnInjections: ['[MODE: COURT]'],
    recentTexts: [INTRO, 'Je retiens mon souffle.'], writingGuides: [guide],
  });
  out['debut.stable'] = a.stable;
  out['debut.volatile'] = a.volatile;

  const s2 = baseSim();
  s2.world.currentScene = 'Homelander tremble, se répète qu’il est le héros. Il ignore que Kyani est là.';
  s2.dilemmaChoices = [
    { question: 'Que faire ?', choice: 'Je reste immobile', turn: 3 },
    { question: '', choice: 'Je rampe vers la porte', turn: 7 },
  ];
  const b = buildRoleplayTurn(s2, {
    maxBotChars: 1200, narrationLanguage: 'en',
    recentTexts: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'Homelander crie, je me cache, danger.', 'Je retiens mon souffle, peur.'],
    currentChoice: { question: 'Il se retourne, que fais-tu ?', choice: 'Je me montre' },
  });
  out['avance.stable'] = b.stable;
  out['avance.volatile'] = b.volatile;

  const c = buildRoleplayTurn(baseSim(), { recentTexts: ['Stan Edgar entre.'], currentChoice: { choice: 'Je fuis' } });
  out['choixSansQuestion.stable'] = c.stable;
  out['choixSansQuestion.volatile'] = c.volatile;

  const empty = emptySimulationData();
  empty.world.clock = '2026-03-14 21:30';
  const d = buildRoleplayTurn(empty, {});
  out['vide.stable'] = d.stable;
  out['vide.volatile'] = d.volatile;

  out['nonDecoupe'] = buildSimulationPromptInjection(baseSim(), { maxBotChars: 1500 });

  out['reecriture.repeat'] = buildAvoidInstruction({ issues: [{ kind: 'repeat', text: 'x' }], score: 1 });
  out['reecriture.banned'] = buildAvoidInstruction({ issues: [{ kind: 'banned', text: 'x' }], score: 1 });
  out['reecriture.both'] = buildAvoidInstruction({ issues: [{ kind: 'repeat', text: 'x' }, { kind: 'banned', text: 'y' }], score: 2 });
  out['noMarker'] = NO_MARKER_RULE;
  out['retryMarker'] = RETRY_AFTER_MARKER_NOTE;
  return out;
}
