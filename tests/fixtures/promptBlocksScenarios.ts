// Scénarios figés des blocs de prompt rendus modifiables (« tout ce qui est
// envoyé à l'IA »). promptBlocks.snapshot.json a été généré sur le code
// d'AVANT ce changement (main 9b78dec) : sans surcharge, chaque bloc doit
// rester identique à l'octet près (tests/promptBlocks.test.ts). Régénéré
// volontairement par la PR « priorité des champs + langue + audit ».
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { buildSimulationPromptInjection, normalizeSimulationData } from '@/types/simulation';
import { formatNeedsForPrompt } from '@/types/simulationNeeds';
import { NARRATION_STYLES } from '@/types/simulationNarrationStyles';
import { buildCapabilitiesPrompt, buildWorkspaceContextPrompt } from '@/services/agentCapabilities';
import { buildMemoryExtractSystem, buildMemoryRetrySystem } from '@/services/memoryPrompts';
import { buildModeInjection, buildTasksInjection, chatLangRuleId } from '@/services/chatPrompts';
import { defaultRules, type RuleRender } from '@/services/roleplayRules';

const DATE = '2026-03-01T10:00:00.000Z';

export function fullSim(styleId = 'equilibre'): any {
  return normalizeSimulationData({
    narrationStyleId: styleId,
    world: {
      title: 'Monde complet', introduction: 'Introduction de test.', rules: 'Règle de la joueuse.',
      clock: '2026-03-14 21:30', knowledgeFolderIds: ['k1'],
    },
    personas: [{ name: 'Kyani', identity: 'Employée' }],
    features: { inventory: true, album: true, skills: true, messages: true, needs: true },
    featureContent: {
      inventory: [{ id: 'i1', name: 'Objet A', quantity: 2, description: 'desc' }, { id: 'i2', name: 'Objet B', quantity: 1, isNew: true }],
      album: [{ id: 'a1', title: 'Photo', description: 'desc' }],
      skills: [{ id: 's1', name: 'Compétence', level: 3, xp: 10, description: 'desc', notions: [{ id: 'n1', text: 'notion' }] }],
      lifeStages: [{ id: 'l1', title: 'Étape', description: 'desc', when: 'avant', impact: 'impact' }],
      contacts: [{ id: 'ct1', name: 'Contact', number: '123-456' }],
      personaNumber: '987-654',
      messages: [{ id: 'm1', from: 'Contact', content: 'texte', influence: 'inf', read: false }],
      needs: { hunger: 10, energy: 50, hygiene: 60, social: 70, fun: 80, mood: 90 },
    },
    memory: {
      initialized: true, entries: [],
      persona: [{ id: 'p1', name: 'Kyani', summary: 'fait appris' }],
      characters: [{ id: 'c1', name: 'PNJ', age: '30', physique: 'grand', personality: 'calme', extraInfo: 'info', location: 'ici', summary: 'résumé' }],
      links: [
        { id: 'l1', name: 'Lien', linkSubsection: 'rapports', interlocutors: 'A, B', dynamics: 'dyn', attitude: 'att', attachmentLevel: '3', summary: 's' },
        { id: 'l2', name: 'Objet', linkSubsection: 'objets', owner: 'A', origin: 'o', summary: 's' },
        { id: 'l3', name: 'Évènement', linkSubsection: 'evenements', participants: 'A', time: 't', location: 'l', summary: 's' },
        { id: 'l4', name: 'Accord', linkSubsection: 'accords', proposedBy: 'A', participants: 'B', completed: true, summary: 's' },
      ],
      places: [{ id: 'pl1', name: 'Lieu', kind: 'lieux', summary: 's' }],
      factions: [{ id: 'f1', name: 'Faction', kind: 'teams', summary: 's' }],
    },
    characters: [], notes: '',
  });
}

const KNOWLEDGE = [{ id: 'k1', name: 'Univers', files: [{ name: 'Fait.md', content: 'Un fait établi.' }], subFolders: [] }];

function workspace(): any {
  const file = (name: string, content: string) => ({ id: name, name, type: 'markdown', content, updatedAt: DATE, createdAt: DATE });
  return {
    id: 'ws', name: 'WS', modes: [], systemPrompt: '',
    database: { rootFiles: [file('racine.md', 'contenu racine')], folders: [{ id: 'd1', name: 'Dossier', files: [file('a.md', 'contenu a')], subFolders: [] }] },
    tasks: [{ id: 'task-1', title: 'Tâche', enabled: true, promptInjection: 'Fais la tâche.', frequency: 'daily' }],
    automations: [{ id: 'au1', name: 'Auto', description: 'desc', enabled: true }],
  };
}
function bot(): any {
  return { agentTools: [{ id: 'code_exec', enabled: true }, { id: 'file_read', enabled: true }], connectedApps: [], kbSources: [], faqItems: [], customAgents: [] };
}

/** Blocs calculés par des fonctions dont la signature n'a pas changé. */
export function promptBlocksCommon(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of NARRATION_STYLES) out['sim.' + s.id] = buildSimulationPromptInjection(fullSim(s.id), { maxBotChars: 1500 });
  const t = buildRoleplayTurn(fullSim('intrigue'), { knowledgeFolders: KNOWLEDGE as any, maxBotChars: 1500 });
  out['tour.stable'] = t.stable;
  out['tour.volatile'] = t.volatile;
  out['besoins'] = formatNeedsForPrompt({ hunger: 5, energy: 50, hygiene: 60, social: 70, fun: 80, mood: 90 } as any);
  out['chat.capacites'] = buildCapabilitiesPrompt(workspace(), bot());
  out['chat.contexte'] = buildWorkspaceContextPrompt(workspace());
  return out;
}

export const SAMPLE_TASKS = [
  { id: 'task-1', title: 'Tâche', enabled: true, promptInjection: 'Fais la tâche.' },
  { id: 'task-2', title: 'Autre', enabled: true },
];

const LANGS = ['fr', 'en', 'es', 'de', 'it', 'pt', 'zh', 'ja', 'ar'] as const;

/**
 * Blocs dont le code d'avant était en dur dans des fonctions non exportées
 * (mémoire automatique, résumé de fin, injections du chat) : le snapshot a été
 * recopié depuis ce code d'avant ; ici, les mêmes textes via les nouvelles
 * fonctions.
 */
export function promptBlocksMoved(rules: RuleRender = defaultRules): Record<string, string> {
  const out: Record<string, string> = {};
  out['memoire.extraction'] = buildMemoryExtractSystem(rules);
  out['memoire.relance'] = buildMemoryRetrySystem(rules);
  out['memoire.tacheInitiale'] = rules('memoryInitialTask');
  out['memoire.tacheMaj'] = rules('memoryRefreshTask');
  out['memoire.noteInventaire'] = rules('memoryInventoryNote');
  out['resume.systeme'] = rules('summarySystem');
  out['resume.consigne'] = rules('summaryInstruction');
  out['chat.modeRapide'] = buildModeInjection('quick', rules);
  out['chat.modeReflechi'] = buildModeInjection('deep', rules);
  out['chat.taches'] = buildTasksInjection(SAMPLE_TASKS, rules);
  for (const l of LANGS) out['chat.langue.' + l] = rules(chatLangRuleId(l));
  out['chat.tronque'] = rules('chatTruncatedNote', { messages: 5 });
  out['chat.tachesDues'] = rules('chatDueTasksIntro');
  out['chat.agents'] = rules('chatAgentsIntro');
  out['local.tronque'] = rules('localTruncatedNote');
  out['chat.fichiersNonFournis'] = rules('chatFilesNotProvided');
  return out;
}

export function promptBlocksScenarios(): Record<string, string> {
  return { ...promptBlocksCommon(), ...promptBlocksMoved() };
}
