import { normalizeSceneLog, type SceneChange } from '@/services/sceneChanges';
import { normalizeLiveScene, type LiveScene } from '@/services/sceneCommands';
import { aiCommandList } from '@/services/sceneCommandTags';
import { type SimulationEnding, type SimulationOriginLink, normalizeEnding, normalizeOriginLink, objectivesPromptBlock } from '@/types/simulationEnding';
import { type SimulationNeeds } from '@/types/simulationNeeds';
import { normalizeDilemmaChoices, type SimulationDilemmaChoice } from '@/types/simulationDilemma';
import { type SimulationSave, normalizeSaves } from '@/types/simulationSaves';
/** Types pour l'espace Simulation (roleplay) — worldbuilding, personas, chat. */

import {
  emptySimulationMemory,
  formatMemoryForPrompt,
  normalizeSimulationMemory,
  type SimulationMemory,
} from '@/types/simulationMemory';
import { normalizeClock, defaultClock, formatClockFr, clockPromptBlock } from '@/types/simulationClock';
import { formatNarrationStyleForPrompt } from '@/types/simulationNarrationStyles';
import { buildNarrationRules } from '@/services/roleplayNarration';
import { buildLengthRule } from '@/services/roleplayLength';
import { defaultRules, type RuleRender } from '@/services/roleplayRules';
import {
  normalizeSimulationThemeId,
  type SimulationThemeId,
} from '@/types/simulationTheme';
import {
  emptyFeatureContent,
  formatFeaturesForPrompt,
  normalizeFeatureContent,
  type SimulationFeatureContent,
} from '@/types/simulationFeatureContent';
import { emptyNeeds, formatNeedsForPrompt } from '@/types/simulationNeeds';

export type {
  SimulationFeatureContent,
  SimulationInventoryItem,
  SimulationAlbumItem,
  SimulationSkillItem,
  SimulationLifeStage,
  SimulationFeatureMessageItem,
  SimulationContactItem,
  SimulationKnownNumber,
} from '@/types/simulationFeatureContent';
export {
  emptyFeatureContent,
  emptyContactItem,
  normalizeFeatureContent,
  formatFeaturesForPrompt,
  countUnreadMessages,
  countNewFeatureItems,
  markFeatureSeen,
  mergeInventoryItems,
  removeInventoryItems,
  applySkillGains,
  mergeLifeStages,
  mergeKnownNumbers,
  addContactByNumber,
  extractPhones,
  normalizePhone,
  randomPhone,
} from '@/types/simulationFeatureContent';

export type { SimulationThemeId } from '@/types/simulationTheme';
export {
  SIMULATION_THEME_META,
  resolveSimulationThemeColors,
  simulationThemeLabel,
  normalizeSimulationThemeId,
} from '@/types/simulationTheme';

export type {
  SimulationMemory,
  SimulationMemoryEntry,
  SimulationMemoryItem,
  MemorySectionId,
  MemoryCharacterCategory,
  MemoryLinkSubsection,
} from '@/types/simulationMemory';
export {
  MEMORY_AUTO_UPDATE_EVERY_N,
  MEMORY_SECTION_META,
  normalizeMemoryKey,
  resolveMemoryWikilink,
  shouldAutoUpdateMemory,
  extractWikilinkTargets,
  messagesHaveWikilinks,
  mergeMemoryItems,
  formatMemoryForPrompt,
  emptySimulationMemory,
  markMemoryItemSeen,
  memoryHasUnseen,
  MEMORY_PIN_MAX,
  countPinnedMemory,
  listPinnedMemoryItems,
  toggleMemoryPin,
  MEMORY_CHARACTER_CATEGORY_META,
  MEMORY_LINK_SUBSECTION_META,
  parseAttachmentLevel,
  attachmentLabel,
} from '@/types/simulationMemory';

export type ConversationKind = 'classique' | 'simulation';

/** PNJ / personnages du monde (réponses séparées plus tard). */
export interface SimulationCharacter {
  id: string;
  name: string;
  description: string;
  /** Traits / personnalité (remplis plus tard via UI ou vault) */
  traits: string[];
  avatarColor?: string;
  avatarUri?: string;
}

/** Persona joueur (switchable). */
export interface SimulationPersona {
  id: string;
  /** Nom court affiché dans le switcher */
  name: string;
  avatarUri?: string;
  identity: string;
  physique: string;
  personality: string;
  tastes: string;
  /** Le reste des infos du personnage */
  background: string;
  /** Langue parlée (facultatif ; vide = déduite de l'origine connue du persona dans son univers) */
  spokenLanguage?: string;
}

export interface SimulationWorld {
  /** Titre court (liste / en-tête) — dérivé de l'introduction si vide */
  title: string;
  /** URI locale ou data-URI de l'icône du monde */
  iconUri?: string;
  /** Contexte primordial de l'histoire */
  introduction: string;
  /** Message de bienvenue (affiché / injecté au démarrage) */
  welcomeMessage: string;
  /** Grand champ : monde, contexte, personnages importants */
  backgroundContext: string;
  /**
   * Règles du roleplay — priorité absolue pour l'IA (au-dessus de tout le reste).
   * Absent des apps chatbot classiques ; migration douce → chaîne vide.
   */
  rules: string;
  /** Objectifs / conditions de victoire et de défaite (optionnel) */
  objectives?: string;
  /**
   * Ancien champ étape 1 — conservé pour migration douce.
   * Si `backgroundContext` est vide, on lit `synopsis`.
   */
  synopsis?: string;
  /**
   * Ids de dossiers du vault 123Écriture choisis pour le worldbuilding.
   * Sélectionnés dans les infos du roleplay ; .md lus en lecture seule (simulationKnowledge).
   */
  knowledgeFolderIds: string[];
  /** Horloge in-game « YYYY-MM-DD HH:MM » (t232u) */
  clock?: string;
  /**
   * Scène en cours / état des personnages, tenu à jour par la joueuse
   * (Roleplay ▸ Éditer). Rappelé à chaque tour juste avant la réponse.
   */
  currentScene?: string;
  /**
   * Langue de la narration (code : fr, en, es…). Narration et descriptions toujours
   * dans cette langue ; seules les répliques suivent la langue parlée des personnages.
   * Absent (parties existantes) → français.
   */
  narrationLanguage?: string;
  /**
   * Difficulté du roleplay : facile, normal, difficile ou ultra.
   * Absent (parties existantes) ou inconnu → normal.
   * Enregistrée avec le roleplay ; non transmise à l'IA pour l'instant.
   */
  difficulty?: SimulationDifficulty;
}

/** Difficultés proposées dans les informations du roleplay. */
export type SimulationDifficulty = 'facile' | 'normal' | 'difficile' | 'ultra';

export const SIMULATION_DIFFICULTIES: { code: SimulationDifficulty; label: string }[] = [
  { code: 'facile', label: 'Facile' },
  { code: 'normal', label: 'Normal' },
  { code: 'difficile', label: 'Difficile' },
  { code: 'ultra', label: 'Ultra' },
];

export const DEFAULT_SIMULATION_DIFFICULTY: SimulationDifficulty = 'normal';

/** Difficulté normalisée ; toute valeur absente ou inconnue vaut « normal ». */
export function normalizeSimulationDifficulty(raw: unknown): SimulationDifficulty {
  const v = String(raw ?? '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const alias: Record<string, SimulationDifficulty> = { easy: 'facile', hard: 'difficile' };
  const code = alias[v] ?? v;
  return SIMULATION_DIFFICULTIES.some((d) => d.code === code) ? (code as SimulationDifficulty) : DEFAULT_SIMULATION_DIFFICULTY;
}

/** Langues proposées pour la narration du roleplay. */
export const NARRATION_LANGUAGES: { code: string; label: string }[] = [
  { code: 'fr', label: 'Français' }, { code: 'en', label: 'Anglais' }, { code: 'es', label: 'Espagnol' },
  { code: 'de', label: 'Allemand' }, { code: 'it', label: 'Italien' }, { code: 'pt', label: 'Portugais' },
  { code: 'zh', label: 'Chinois' }, { code: 'ja', label: 'Japonais' }, { code: 'ar', label: 'Arabe' },
];

/** Code de langue de narration normalisé ; toute valeur absente ou inconnue vaut « fr ». */
export function normalizeNarrationLanguage(raw: unknown): string {
  const v = String(raw ?? '').trim().toLowerCase();
  return NARRATION_LANGUAGES.some((l) => l.code === v) ? v : 'fr';
}

/** Identifiants des modules gameplay optionnels (Simulation). */
export type SimulationFeatureId = 'inventory' | 'album' | 'skills' | 'messages' | 'needs';

/**
 * Interrupteurs des fonctionnalités complémentaires — par conversation.
 * Défauts : tout à off (activés seulement si le roleplay en a besoin).
 */
export interface SimulationFeatures {
  /** Inventaire — items qui entrent/sortent selon la progression */
  inventory: boolean;
  /** Album photo — photos partagées ou générées pendant la partie */
  album: boolean;
  /** Carnet d'acquisitions — progression des compétences */
  skills: boolean;
  /** Messages — petits messages d'interaction à influence ultérieure */
  messages: boolean;
  /** Besoins façon Sims (faim, énergie…) */
  needs: boolean;
}

export const DEFAULT_SIMULATION_FEATURES: SimulationFeatures = {
  inventory: false,
  album: false,
  skills: false,
  messages: false,
  needs: false,
};

export const SIMULATION_FEATURE_META: Record<
  SimulationFeatureId,
  { label: string; description: string; emptyHint: string; icon: string }
> = {
  inventory: {
    label: 'Inventaire',
    description: 'Items qui entrent ou sortent selon la progression du roleplay',
    emptyHint: 'Aucun objet pour l’instant. Les items apparaîtront ici au fil de la partie.',
    icon: 'inventory-2',
  },
  album: {
    label: 'Album photo',
    description: 'Photos partagées ou générées pendant la partie',
    emptyHint: 'Aucune photo pour l’instant. Les images partagées ou générées s’afficheront ici.',
    icon: 'photo-library',
  },
  skills: {
    label: 'Carnet d’acquisitions',
    description: 'Compétences (niveaux 0–10) et étapes de vie du persona',
    emptyHint: 'Rien pour l’instant. Compétences et étapes de vie s’ajouteront au fil de la partie.',
    icon: 'menu-book',
  },
  messages: {
    label: 'Messages',
    description: 'Petits messages d’interaction à influence ultérieure',
    emptyHint: 'Aucun message pour l’instant. Les interactions notables s’afficheront ici.',
    icon: 'mark-unread-chat-alt',
  },
  needs: {
    label: 'Besoins',
    description: 'Faim, énergie, hygiène, social, loisirs, humeur (0–100) — façon Sims',
    emptyHint: '',
    icon: 'favorite',
  },
};

export function emptySimulationFeatures(partial?: Partial<SimulationFeatures>): SimulationFeatures {
  return {
    inventory: partial?.inventory ?? false,
    album: partial?.album ?? false,
    skills: partial?.skills ?? false,
    messages: partial?.messages ?? false,
    needs: partial?.needs ?? false,
  };
}

export interface SimulationData {
  world: SimulationWorld;
  /** Personas joueur (plusieurs possibles, un actif) */
  personas: SimulationPersona[];
  activePersonaId?: string;
  /** PNJ — moteur multi-persos plus tard */
  characters: SimulationCharacter[];
  /** Mémoire structurée (Personnages / Liens / Lieux) + journal legacy */
  memory: SimulationMemory;
  notes: string;
  /**
   * false = afficher la page de création avant le chat.
   * Les simulations déjà créées en 1.7.5 passent à true à la normalisation
   * si du contenu existait déjà.
   */
  setupComplete: boolean;
  /**
   * Fonctionnalités complémentaires (gameplay) — toggles par conversation.
   * Défauts off ; contenu dans `featureContent` (CRUD + injection prompt).
   */
  features: SimulationFeatures;
  /**
   * Contenu CRUD des modules activés (inventaire, album, compétences, messages).
   */
  featureContent: SimulationFeatureContent;
  /**
   * Thème UI de cette conversation uniquement (fond + bulles).
   * `default` = thème global de l’app.
   */
  theme: SimulationThemeId;
  /** Arrière-plan image personnalisé (data-URI / file URI) — optionnel. */
  themeBackgroundUri?: string;
  /** Style de narration (preset prompt) — t229u */
  narrationStyleId?: string;
  /** Points de sauvegarde (instantanés) */
  saves?: SimulationSave[];
  /** Partie terminée (gagnée / perdue) : saisie bloquée */
  ending?: SimulationEnding;
  /** Lien vers la conversation parente (partie terminée d'où vient cette suite / branche / nouvelle partie) */
  originConversation?: SimulationOriginLink;
  /** Choix faits aux dilemmes (durables, inclus dans les sauvegardes) */
  dilemmaChoices?: SimulationDilemmaChoice[];
  /** Journal des changements appliqués par l'application (annulables) — services/sceneChanges.ts */
  sceneLog?: SceneChange[];
  /** Scène suivie par l'application : lieu et personnages présents (commandes, balises) */
  liveScene?: LiveScene;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function emptyPersona(partial?: Partial<SimulationPersona>): SimulationPersona {
  return {
    id: partial?.id ?? newId('persona'),
    name: partial?.name ?? '',
    avatarUri: partial?.avatarUri,
    identity: partial?.identity ?? '',
    physique: partial?.physique ?? '',
    personality: partial?.personality ?? '',
    tastes: partial?.tastes ?? '',
    background: partial?.background ?? '',
    ...(partial?.spokenLanguage?.trim() ? { spokenLanguage: partial.spokenLanguage.trim() } : {}),
  };
}

export function emptySimulationData(): SimulationData {
  const persona = emptyPersona({ name: 'Mon persona' });
  return {
    world: {
      title: '',
      iconUri: undefined,
      introduction: '',
      welcomeMessage: '',
      backgroundContext: '',
      rules: '',
      knowledgeFolderIds: [],
    },
    personas: [persona],
    activePersonaId: persona.id,
    characters: [],
    memory: emptySimulationMemory(),
    notes: '',
    setupComplete: false,
    features: emptySimulationFeatures(),
    featureContent: emptyFeatureContent(),
    theme: 'default',
    themeBackgroundUri: undefined,
  };
}

/** Migration douce depuis l'étape 1 (1.7.5) et champs manquants → vides. */
export function normalizeSimulationData(raw: any, opts?: { hadMessages?: boolean }): SimulationData {
  const base = emptySimulationData();
  const sim = raw && typeof raw === 'object' ? raw : {};
  const worldIn = sim.world && typeof sim.world === 'object' ? sim.world : {};
  const synopsis = String(worldIn.synopsis ?? '');
  const backgroundContext = String(worldIn.backgroundContext ?? '') || synopsis;
  const introduction = String(worldIn.introduction ?? '');
  const title =
    String(worldIn.title ?? '').trim() ||
    introduction.trim().slice(0, 48) ||
    synopsis.trim().slice(0, 48) ||
    '';

  const personasRaw = Array.isArray(sim.personas) ? sim.personas : [];
  let personas: SimulationPersona[] = personasRaw.map((p: any) =>
    emptyPersona({
      id: String(p?.id ?? newId('persona')),
      name: String(p?.name ?? '') || 'Persona',
      avatarUri: p?.avatarUri ? String(p.avatarUri) : undefined,
      identity: String(p?.identity ?? ''),
      physique: String(p?.physique ?? ''),
      personality: String(p?.personality ?? ''),
      tastes: String(p?.tastes ?? ''),
      background: String(p?.background ?? ''),
      spokenLanguage: typeof p?.spokenLanguage === 'string' ? p.spokenLanguage : undefined,
    }),
  );
  if (personas.length === 0) {
    personas = [emptyPersona({ name: 'Mon persona' })];
  }

  const activePersonaId = personas.some((p) => p.id === sim.activePersonaId)
    ? String(sim.activePersonaId)
    : personas[0].id;

  // setupComplete : explicite, ou déjà un peu rempli / messages existants
  const explicitSetup = typeof sim.setupComplete === 'boolean' ? sim.setupComplete : undefined;
  const looksConfigured =
    !!(title || introduction || backgroundContext || String(worldIn.welcomeMessage ?? '').trim() || String(worldIn.rules ?? '').trim());
  const setupComplete =
    explicitSetup ?? (opts?.hadMessages === true || looksConfigured);

  return {
    world: {
      title,
      iconUri: worldIn.iconUri ? String(worldIn.iconUri) : undefined,
      introduction,
      welcomeMessage: String(worldIn.welcomeMessage ?? ''),
      backgroundContext,
      rules: String(worldIn.rules ?? ''),
      objectives: worldIn.objectives ? String(worldIn.objectives) : undefined,
      synopsis: synopsis || undefined,
      clock: normalizeClock(worldIn.clock),
      currentScene: String(worldIn.currentScene ?? '').trim() || undefined,
      narrationLanguage: normalizeNarrationLanguage(worldIn.narrationLanguage),
      difficulty: normalizeSimulationDifficulty(worldIn.difficulty),
      knowledgeFolderIds: Array.isArray(worldIn.knowledgeFolderIds)
        ? worldIn.knowledgeFolderIds.map(String)
        : [],
    },
    personas,
    activePersonaId,
    characters: Array.isArray(sim.characters)
      ? sim.characters.map((c: any) => ({
          id: String(c?.id ?? newId('char')),
          name: String(c?.name ?? ''),
          description: String(c?.description ?? ''),
          traits: Array.isArray(c?.traits) ? c.traits.map(String) : [],
          avatarColor: c?.avatarColor ? String(c.avatarColor) : undefined,
          avatarUri: c?.avatarUri ? String(c.avatarUri) : undefined,
        }))
      : [],
    memory: normalizeSimulationMemory(sim.memory),
    notes: String(sim.notes ?? ''),
    setupComplete,
    features: emptySimulationFeatures({
      inventory: !!(sim.features && sim.features.inventory),
      album: !!(sim.features && sim.features.album),
      skills: !!(sim.features && sim.features.skills),
      messages: !!(sim.features && sim.features.messages),
      needs: !!(sim.features && sim.features.needs),
    }),
    featureContent: normalizeFeatureContent(sim.featureContent),
    theme: normalizeSimulationThemeId(sim.theme),
    themeBackgroundUri: sim.themeBackgroundUri ? String(sim.themeBackgroundUri) : undefined,
    narrationStyleId: sim.narrationStyleId ? String(sim.narrationStyleId) : undefined,
    saves: normalizeSaves(sim.saves),
    ending: normalizeEnding(sim.ending),
    ...(normalizeOriginLink(sim.originConversation) ? { originConversation: normalizeOriginLink(sim.originConversation) } : {}),
    dilemmaChoices: normalizeDilemmaChoices(sim.dilemmaChoices),
    ...(normalizeSceneLog(sim.sceneLog) ? { sceneLog: normalizeSceneLog(sim.sceneLog) } : {}),
    ...(normalizeLiveScene(sim.liveScene) ? { liveScene: normalizeLiveScene(sim.liveScene) } : {}),
  };
}

export function defaultTitleForKind(kind: ConversationKind): string {
  return kind === 'simulation' ? 'Nouvelle simulation' : 'Nouvelle conversation';
}

export function getActivePersona(sim?: SimulationData | null): SimulationPersona | undefined {
  if (!sim?.personas?.length) return undefined;
  return sim.personas.find((p) => p.id === sim.activePersonaId) ?? sim.personas[0];
}

/** État de scène consolidé, recalculé par l'application à chaque tour. */
export interface SceneState {
  clock?: string;
  needs?: SimulationNeeds;
  inventory: string[];
  newInventory: string[];
  objective?: string;
  latestStage?: string;
  personaName?: string;
  /** Lieu de la scène suivi par l'application */
  place?: string;
  /** Personnages présents suivis par l'application */
  present?: string[];
}

/** Injection prompt pour le moteur de chat existant (une voix pour l'instant).
 *  `split: true` sépare ce qui ne change pas d'un tour à l'autre (règles, monde,
 *  persona, mémoire) de l'état de la scène qui change à chaque tour (horloge,
 *  besoins) : la partie stable reste identique d'un tour à l'autre, ce qui
 *  permet aux moteurs (Gemini, Claude, Ollama) de réutiliser leur cache au
 *  lieu de tout relire. */
export function buildSimulationPromptInjection(
  sim: SimulationData,
  opts?: { maxBotChars?: number; split?: false; rules?: RuleRender },
): string;
export function buildSimulationPromptInjection(
  sim: SimulationData,
  opts: { maxBotChars?: number; split: true; rules?: RuleRender },
): { stable: string; scene: SceneState };
export function buildSimulationPromptInjection(
  sim: SimulationData,
  opts?: { maxBotChars?: number; split?: boolean; rules?: RuleRender },
): string | { stable: string; scene: SceneState } {
  const split = opts?.split === true;
  // Blocs de règles : textes du code, ou surcharges de la joueuse (Règles de l'IA).
  const rules = opts?.rules ?? defaultRules;
  const w = sim.world;
  const persona = getActivePersona(sim);
  const lines: string[] = [
    rules('simIntro'),
    rules('outputFormat'),
    buildNarrationRules(rules),
  ];
  const maxBot = opts?.maxBotChars;
  if (typeof maxBot === 'number' && maxBot > 0) {
    lines.push(buildLengthRule(maxBot, rules));
  }
  // PRIORITÉ MAXIMALE : les règles battent intro, bienvenue, contexte et persona.
  if (w.rules?.trim()) {
    lines.push(rules('rulesPriority', { regles: w.rules.trim() }));
  }
  // Champs de la joueuse et scène établie > consignes générales (toujours envoyé).
  lines.push(rules('fieldsPriority'));
  // Temps in-game : la règle (stable) reste ici ; la date/heure actuelle part
  // dans l'état de scène si découpé (uniquement si l'horloge ou la règle est renseignée).
  if (!split) {
    if (w.clock?.trim() || rules('clock').trim()) lines.push(clockPromptBlock(w.clock, rules));
  } else {
    lines.push(rules('clock'));
  }
  // Style de narration (après les règles prioritaires)
  lines.push(rules('dilemmaRule'));
  // Commandes de scène de l'IA (balises retirées de l'affichage) — modules actifs seulement.
  lines.push(rules('sceneCommandTags', { commandes: aiCommandList(sim.features) }));
  { const ob = objectivesPromptBlock(sim.world?.objectives, rules); if (ob) lines.push(ob); }
  lines.push(formatNarrationStyleForPrompt(sim.narrationStyleId, rules));
  // Mémoire structurée — priorité juste sous les Règles
  const memBlock = formatMemoryForPrompt(sim.memory, undefined, rules);
  if (memBlock) lines.push(memBlock);
  // Modules gameplay actifs (contenu joueur)
  const features = sim.features ?? { inventory: false, album: false, skills: false, messages: false, needs: false };
  const featBlock = formatFeaturesForPrompt(features, sim.featureContent, undefined, { needsInVolatile: split, rules });
  if (featBlock) lines.push(featBlock);
  if (w.title?.trim()) lines.push(`### Monde — ${w.title.trim()}`);
  if (w.introduction?.trim()) lines.push(`Introduction :\n${w.introduction.trim()}`);
  if (w.backgroundContext?.trim()) lines.push(`Contexte d’arrière-plan :\n${w.backgroundContext.trim()}`);
  if (w.welcomeMessage?.trim()) lines.push(`(Message de bienvenue prévu : ${w.welcomeMessage.trim().slice(0, 280)})`);
  if (persona) {
    lines.push(`### Persona joueur — ${persona.name || 'sans nom'}`);
    if (persona.identity.trim()) lines.push(`Identité : ${persona.identity.trim()}`);
    if (persona.physique.trim()) lines.push(`Physique : ${persona.physique.trim()}`);
    if (persona.personality.trim()) lines.push(`Personnalité : ${persona.personality.trim()}`);
    if (persona.tastes.trim()) lines.push(`Goûts : ${persona.tastes.trim()}`);
    if (persona.background.trim()) lines.push(`Arrière-plan : ${persona.background.trim()}`);
    if (persona.spokenLanguage?.trim()) lines.push(`Langue parlée : ${persona.spokenLanguage.trim()}`);
  }
  if (sim.characters.length > 0) {
    lines.push('### Personnages (PNJ)');
    for (const c of sim.characters) {
      lines.push(`- ${c.name || 'PNJ'}: ${c.description || ''}${c.traits?.length ? ` [${c.traits.join(', ')}]` : ''}`);
    }
  }
  if (sim.notes.trim()) lines.push(`### Notes\n${sim.notes.trim()}`);
  const cleanLines = lines.map((s) => s.trim()).filter(Boolean);
  if (!split) return cleanLines.length ? `\n\n${cleanLines.join('\n\n')}` : '';

  const scene: SceneState = {
    clock: w.clock,
    needs: features.needs && sim.featureContent?.needs ? emptyNeeds(sim.featureContent.needs) : undefined,
    inventory: (sim.featureContent?.inventory ?? []).filter((i) => !i.isNew).map((i) => (i.quantity > 1 ? `${i.name} ×${i.quantity}` : i.name)),
    newInventory: (sim.featureContent?.inventory ?? []).filter((i) => i.isNew).map((i) => (i.quantity > 1 ? `${i.name} ×${i.quantity} (nouveau)` : i.name)),
    objective: sim.world.objectives?.trim().split('\n')[0] || undefined,
    latestStage: sim.featureContent?.lifeStages?.slice(-1)[0]?.title || undefined,
    personaName: persona?.name || undefined,
    place: sim.liveScene?.place || undefined,
    present: sim.liveScene?.present?.length ? sim.liveScene.present : undefined,
  };
  return { stable: cleanLines.length ? cleanLines.join('\n\n') : '', scene };
}
