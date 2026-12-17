// roleplayPrompt — assemble les instructions d'un tour de roleplay.
//
// `stable` : règles, monde, persona, PNJ, mémoire, dossiers de connaissances —
//            identique d'un tour à l'autre tant que la partie n'évolue pas.
// `volatile` : l'état du monde recalculé par l'application à chaque tour
//            (horloge, besoins, inventaire, objectif, dernier fait) + les
//            injections du tour (mode de réponse, automatisations).
// chatService place `stable` en tête et `volatile` après l'historique : le
// moteur peut ainsi réutiliser tout le début de la requête depuis son cache.
import { buildSimulationPromptInjection, type SimulationData, type SceneState } from '@/types/simulation';
import { formatClockFr, defaultClock, normalizeClock } from '@/types/simulationClock';
import { buildKnowledgePromptBlock } from '@/types/simulationKnowledge';
import { createRuleRenderer, defaultRules, type RuleRender } from '@/services/roleplayRules';
import { buildWritingGuidesBlock, type WritingGuide } from '@/services/writingGuides';
import { buildDilemmaChoicesBlock, type SimulationDilemmaChoice } from '@/types/simulationDilemma';
import { buildLengthReminder } from '@/services/roleplayLength';
import { buildCharacterGuardBlock, buildLanguageReminder, buildLanguageRule, buildSceneRecallBlock, isTenseScene } from '@/services/roleplayNarration';
import { normalizeMemoryKey } from '@/types/simulationMemory';

export interface RoleplayTurn {
  stable: string;
  volatile: string;
}

/** État du monde consolidé — recalculé par l'application, pas par le modèle. */
export function buildWorldStateBlock(sim: SimulationData, scene: SceneState, rules: RuleRender = defaultRules): string {
  const lines: string[] = [];
  const c = normalizeClock(scene.clock) ?? defaultClock();
  lines.push(`Date et heure actuelles dans l’histoire : ${formatClockFr(c)}.`);
  const needs = scene.needs;
  if (needs) {
    lines.push(`Besoins du persona : ${Object.entries(needs).map(([k, v]) => `${k} ${v}/100`).join(', ')}.`);
  }
  if (scene.inventory.length) {
    lines.push(`Objets portés par ${scene.personaName || 'le persona'} : ${scene.inventory.join(', ')}.`);
  }
  if (scene.newInventory.length) {
    lines.push(`Objets récemment acquis : ${scene.newInventory.join(', ')}.`);
  }
  if (scene.place) {
    lines.push(rules('scenePlaceLine', { lieu: scene.place }));
    const pk = normalizeMemoryKey(scene.place);
    const fiche = sim.memory?.initialized
      ? (sim.memory.places ?? []).find((p) => p.key === pk || normalizeMemoryKey(p.name) === pk)
      : undefined;
    const infos = (fiche?.summary ?? '').trim().replace(/\s+/g, ' ');
    if (infos) lines.push(rules('scenePlaceInfo', { lieu: fiche!.name, infos: infos.length > 300 ? infos.slice(0, 299) + '…' : infos }));
  }
  if (scene.present?.length) lines.push(rules('scenePresentLine', { presents: scene.present.join(', ') }));
  if (scene.objective) {
    lines.push(`Objectif en cours : ${scene.objective}`);
  }
  if (scene.latestStage) {
    lines.push(`Dernier fait établi : ${scene.latestStage}`);
  }
  return rules('worldState', { etat: lines.join('\n') });
}

export function buildRoleplayTurn(
  sim: SimulationData,
  opts: {
    maxBotChars?: number;
    /** Dossiers du workspace (pour les dossiers de connaissances choisis dans la partie) */
    knowledgeFolders?: Parameters<typeof buildKnowledgePromptBlock>[0];
    /**
     * Langue de l'appli (code « fr », « en »…) = langue de la NARRATION. Les
     * personnages parlent leur langue d'origine (voir buildLanguageRule).
     */
    narrationLanguage?: string;
    /** Injections propres à ce tour : mode de réponse, automatisations… */
    turnInjections?: string[];
    /**
     * Derniers messages de la partie (texte brut, le plus ancien d'abord), y
     * compris celui de la joueuse pour ce tour. Sert à savoir quels PNJ sont
     * présents et si la scène est tendue.
     */
    recentTexts?: string[];
    /**
     * Choix de dilemmes valables pour ce tour (voir effectiveDilemmaChoices) ;
     * à défaut, ceux enregistrés dans la simulation.
     */
    dilemmaChoices?: SimulationDilemmaChoice[];
    /** Choix fait à CE tour (message « ➤ Choix : … » en cours d'envoi) */
    currentChoice?: { question?: string; choice: string } | null;
    /** Guides d'écriture de la joueuse (Paramètres ▸ Roleplay), condensés */
    writingGuides?: WritingGuide[];
    /**
     * Blocs de règles : rendu déjà prêt (createRuleRenderer), sinon fabriqué à
     * partir des surcharges de la joueuse ; sans rien, les textes du code.
     */
    rules?: RuleRender;
    ruleOverrides?: unknown;
  },
): RoleplayTurn {
  const rules = opts.rules ?? (opts.ruleOverrides ? createRuleRenderer(opts.ruleOverrides) : defaultRules);
  const { stable, scene } = buildSimulationPromptInjection(sim, { maxBotChars: opts.maxBotChars, split: true, rules });
  const kb = buildKnowledgePromptBlock(opts.knowledgeFolders ?? [], sim.world?.knowledgeFolderIds ?? [], undefined, rules);
  const guides = buildWritingGuidesBlock(opts.writingGuides, rules);
  const recent = opts.recentTexts ?? [];
  // Le rappel de scène, puis le rappel de narration et la fiche condensée des
  // PNJ présents viennent EN DERNIER : c'est ce que le modèle lit juste avant de
  // répondre (les petits modèles suivent surtout la fin du contexte).
  const sceneRecall = buildSceneRecallBlock({
    currentScene: sim.world?.currentScene,
    introduction: sim.world?.introduction || sim.world?.welcomeMessage,
    messageCount: recent.length,
  }, rules);
  const choices = buildDilemmaChoicesBlock(opts.dilemmaChoices ?? sim.dilemmaChoices ?? [], opts.currentChoice, rules);
  const guard = buildCharacterGuardBlock(sim.memory?.characters ?? [], recent, rules, scene.present ?? []);
  const tense = isTenseScene(recent) ? rules('tenseScene') : '';
  return {
    stable: `${buildLanguageRule(opts.narrationLanguage, rules)}${stable}${kb ? `\n\n${kb}` : ''}${guides ? `\n\n${guides}` : ''}`,
    volatile: [
      buildWorldStateBlock(sim, scene, rules),
      ...(opts.turnInjections ?? []).map((s) => s.trim()),
      opts.maxBotChars && opts.maxBotChars > 0 ? buildLengthReminder(opts.maxBotChars, rules) : '',
      rules('completeReply'),
      sceneRecall,
      choices,
      guard,
      // Rappel du format tout près de la fin : un modèle qui ne suit pas la consigne de tête écrit sinon tout en narration.
      rules('formatReminder'),
      // Langue tout près de la fin : c'est la consigne que les modèles oublient le plus.
      buildLanguageReminder(opts.narrationLanguage, rules),
      tense,
    ].filter(Boolean).join('\n\n'),
  };
}
