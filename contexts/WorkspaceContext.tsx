import { applyGroupOrder, normalizeSortOrder } from '@/services/conversationOrder';
import React, { createContext, useState, ReactNode, useCallback, useRef } from 'react';
import type { ChatMessage } from '@/contexts/BotContext';
import { isSystemIndicator, appendSystemIndicator, makeSystemIndicator } from '@/services/systemIndicators';
import type { VaultMeta } from '@/services/vaultService';
import {
  type ConversationKind,
  type SimulationData,
  emptySimulationData,
  normalizeSimulationData,
  defaultTitleForKind,
} from '@/types/simulation';

export interface DBFile {
  id: string;
  name: string;
  /** Chemin relatif au vault/dépôt d'origine (si fichier synchronisé) — l'affichage utilise `name` */
  path?: string;
  type: 'note' | 'text' | 'url' | 'markdown' | 'json' | 'code';
  content: string;
  tags: string[];
  size: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBSubFolder {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  files: DBFile[];
  subFolders?: DBSubFolder[];
  createdAt: Date;
}

export interface DBFolder {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  files: DBFile[];
  subFolders: DBSubFolder[];
  createdAt: Date;
  /** Optional vault source (local FS / GitHub) — metadata only in cloud sync */
  vault?: VaultMeta;
  /** Dépôt de code connecté (dossier local ou GitHub), distinct du vault */
  repo?: VaultMeta;
}

export interface WorkspaceMode {
  id: string;
  label: string;
  icon: string;
  description: string;
  promptInjection: string;
  enabled: boolean;
  color: string;
  shortcut?: string;
  /** Origin of this compétence — custom, or mirrored from Builder */
  sourceType?: 'custom' | 'agent' | 'tool';
  /** Builder customAgents.id or agentTools.id when sourceType is agent/tool */
  sourceId?: string;
}

export interface WorkspaceDatabase {
  rootFiles: DBFile[];
  folders: DBFolder[];
}

/** Internal persistence/routing bucket, not a user workspace. Cloud stores a JSON blob,
 * so keeping this namespace preserves compatibility without SQL migrations. */
export const UNASSIGNED_WORKSPACE_ID = '__unassigned_conversations__';
export const isUnassignedWorkspace = (w: { id: string }) => w.id === UNASSIGNED_WORKSPACE_ID;

export interface Conversation {
  id: string;
  title: string;
  /** null = explicitly outside every user workspace; absent = legacy nested ownership. */
  workspaceId?: string | null;
  messages: ChatMessage[];
  /**
   * Type de chat. Absent ou omis sur les anciennes données cloud → traité
   * comme `classique` (voir normalizeConversation) pour ne rien casser.
   */
  kind: ConversationKind;
  /**
   * Données Simulation (monde, personnages, mémoire). Présent seulement
   * quand kind === 'simulation' ; structures vides au départ, remplies
   * aux étapes suivantes (moteur RP, import vault).
   */
  simulation?: SimulationData;
  /** Épinglée en tête de l'historique — persistée avec le workspace */
  pinned?: boolean;
  /**
   * Ordre personnalisé dans l'historique (glisser-déposer), dans son groupe
   * (épinglées / autres). Absent = pas encore placée à la main : en haut du
   * groupe s'il a un ordre personnalisé, sinon par récence. Persisté et synchronisé.
   */
  sortOrder?: number;
  createdAt: Date;
  updatedAt: Date;
}

export type { ConversationKind, SimulationData };

export type TaskFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface WorkspaceTask {
  id: string;
  title: string;
  description: string;
  frequency: TaskFrequency;
  promptInjection: string;
  enabled: boolean;
  color: string;
  icon: string;
  lastCompleted: Date | null;
  nextDue: Date | null;
  createdAt: Date;
}

// ── Automations ────────────────────────────────────────────────────────────────
export type AutomationTrigger =
  | 'message_received'   // On every user message
  | 'conversation_start' // When a new conversation begins
  | 'keyword'            // When a specific keyword is detected in the message
  | 'scheduled'          // Time-based (uses frequency)
  | 'file_added'         // When a file is added to the database
  | 'mode_activated';    // When a mode is enabled

export type AutomationAction =
  | 'inject_prompt'      // Inject text into the system prompt
  | 'set_mode'           // Activate a workspace mode
  | 'send_message'       // Auto-send a message to the AI
  | 'change_model'       // Switch LLM model
  | 'notify';            // Display a notification banner in chat

export interface WorkspaceAutomation {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  triggerKeyword?: string;       // used when trigger === 'keyword'
  triggerFrequency?: TaskFrequency; // used when trigger === 'scheduled'
  action: AutomationAction;
  actionPayload: string;         // text for inject_prompt/send_message/notify, modeId for set_mode, model for change_model
  runCount: number;
  lastRun: Date | null;
  createdAt: Date;
}

export interface Workspace {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  systemPrompt: string;
  modes: WorkspaceMode[];
  tasks: WorkspaceTask[];
  automations: WorkspaceAutomation[];
  database: WorkspaceDatabase;
  conversations: Conversation[];
  activeConversationId: string;
  createdAt: Date;
}

interface WorkspaceContextType {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  activeWorkspace: Workspace;
  setActiveWorkspace: (id: string) => void;
  addWorkspace: (ws: Omit<Workspace, 'id' | 'createdAt' | 'conversations' | 'activeConversationId' | 'tasks' | 'automations'>) => void;
  updateWorkspace: (id: string, updates: Partial<Workspace>) => void;
  removeWorkspace: (id: string) => void;
  hydrateFromCloud: (data: unknown) => void;
  // Modes
  addMode: (workspaceId: string, mode: Omit<WorkspaceMode, 'id'>) => void;
  updateMode: (workspaceId: string, modeId: string, updates: Partial<WorkspaceMode>) => void;
  removeMode: (workspaceId: string, modeId: string) => void;
  toggleMode: (workspaceId: string, modeId: string) => void;
  getActiveModes: (workspaceId: string) => WorkspaceMode[];
  // Tasks
  addTask: (workspaceId: string, task: Omit<WorkspaceTask, 'id' | 'createdAt' | 'lastCompleted' | 'nextDue'>) => void;
  updateTask: (workspaceId: string, taskId: string, updates: Partial<WorkspaceTask>) => void;
  removeTask: (workspaceId: string, taskId: string) => void;
  toggleTask: (workspaceId: string, taskId: string) => void;
  completeTask: (workspaceId: string, taskId: string) => void;
  getDueTasks: (workspaceId: string) => WorkspaceTask[];
  // Automations
  addAutomation: (workspaceId: string, automation: Omit<WorkspaceAutomation, 'id' | 'createdAt' | 'runCount' | 'lastRun'>) => void;
  updateAutomation: (workspaceId: string, autoId: string, updates: Partial<WorkspaceAutomation>) => void;
  removeAutomation: (workspaceId: string, autoId: string) => void;
  toggleAutomation: (workspaceId: string, autoId: string) => void;
  recordAutomationRun: (workspaceId: string, autoId: string) => void;
  getActiveAutomations: (workspaceId: string) => WorkspaceAutomation[];
  // Conversations
  addUnassignedConversation: () => string;
  addConversation: (workspaceId: string, opts?: string | { title?: string; kind?: ConversationKind }) => string;
  removeConversation: (workspaceId: string, conversationId: string) => void;
  /** Crée une conversation Simulation à partir de messages + état (branche / suite). Renvoie son id. */
  forkSimulationConversation: (workspaceId: string, opts: { title: string; messages: ChatMessage[]; simulation: SimulationData }) => string;
  /** Remplace les messages d’une conversation (restauration de sauvegarde). */
  replaceConversationMessages: (workspaceId: string, conversationId: string, messages: ChatMessage[]) => void;
  renameConversation: (workspaceId: string, conversationId: string, title: string) => void;
  setActiveConversation: (workspaceId: string, conversationId: string) => void;
  /** Épingle (ou désépingle) une conversation — persistant et synchronisé */
  setConversationPinned: (workspaceId: string, conversationId: string, pinned: boolean) => void;
  reorderConversations: (workspaceId: string, pinnedGroup: boolean, orderedIds: string[]) => void;
  /** Ajoute un message ; renvoie son id. */
  addMessageToConversation: (workspaceId: string, conversationId: string, msg: Omit<ChatMessage, 'id' | 'timestamp'>) => string;
  /** Ajoute des lignes d'indicateur système en bas de la conversation (regroupées avec le dernier message s'il en est un) — à jour même si plusieurs mises à jour arrivent ensemble. */
  pushSystemIndicatorLines: (workspaceId: string, conversationId: string, lines: string[]) => void;
  clearConversation: (workspaceId: string, conversationId: string) => void;
  /** Remplace les messages à partir de l'état le plus récent (fn renvoie null = rien à changer). */
  updateMessagesWith: (workspaceId: string, conversationId: string, fn: (messages: ChatMessage[]) => ChatMessage[] | null) => void;
  /** Keep messages strictly before messageId (drops that message and everything after). */
  truncateMessagesAfter: (workspaceId: string, conversationId: string, messageId: string) => void;
  /** Garde ce message et tout ce qui précède ; supprime la suite (« repartir d'ici »). */
  keepMessagesThrough: (workspaceId: string, conversationId: string, messageId: string) => void;
  /** Met à jour le texte d'un message (édition in-place). */
  updateMessageContent: (workspaceId: string, conversationId: string, messageId: string, content: string) => void;
  /** Supprime un seul message. */
  deleteMessage: (workspaceId: string, conversationId: string, messageId: string) => void;
  /** Met à jour le blob Simulation d'une conversation. */
  updateSimulation: (workspaceId: string, conversationId: string, simulation: SimulationData) => void;
  /** Met à jour la simulation à partir de son état le plus récent (pas d'écrasement entre deux mises à jour rapprochées). */
  updateSimulationWith: (workspaceId: string, conversationId: string, fn: (simulation: SimulationData) => SimulationData) => void;
  getActiveConversation: (workspaceId: string) => Conversation | undefined;
  // Database — folders
  addFolder: (workspaceId: string, folder: Omit<DBFolder, 'id' | 'files' | 'subFolders' | 'createdAt'>) => void;
  /** Atomically create a vault folder with initial synced files */
  addVaultFolder: (workspaceId: string, folder: Omit<DBFolder, 'id' | 'files' | 'subFolders' | 'createdAt'>, files: Omit<DBFile, 'id' | 'createdAt' | 'updatedAt' | 'size'>[]) => string;
  updateFolder: (workspaceId: string, folderId: string, updates: Partial<DBFolder>) => void;
  removeFolder: (workspaceId: string, folderId: string) => void;
  /** Fusionne le contenu disque d'un vault/dépôt dans le dossier (IDs préservés, sous-dossiers matérialisés) */
  syncFolderFromDisk: (workspaceId: string, folderId: string, files: DiskFileInput[], dirs?: string[], presentPaths?: string[]) => void;
  /** Déplace un dossier racine dans un autre dossier (devient sous-dossier) */
  moveFolderIntoFolder: (workspaceId: string, folderId: string, targetFolderId: string) => void;
  /** Promote un sous-dossier en dossier racine */
  promoteSubFolder: (workspaceId: string, folderId: string, subId: string) => void;
  // Database — sub-folders (imbriqués à toute profondeur)
  addSubFolder: (workspaceId: string, folderId: string, sub: Omit<DBSubFolder, 'id' | 'files' | 'createdAt'>, parentSubId?: string) => string;
  updateSubFolder: (workspaceId: string, folderId: string, subId: string, updates: Partial<DBSubFolder>) => void;
  removeSubFolder: (workspaceId: string, folderId: string, subId: string) => void;
  /** Déplace un fichier dans/entre les listes en l'insérant avant beforeId (ordre manuel) */
  moveFileToIndex: (workspaceId: string, fileId: string, fromLoc: FileLocation, toLoc: FileLocation, beforeId: string | null) => void;
  /** Déplace un sous-dossier avant beforeSubId dans son parent (ordre manuel) */
  moveSubToIndex: (workspaceId: string, folderId: string, parentSubId: string | null, subId: string, beforeSubId: string | null) => void;
  // Database — files
  addFile: (workspaceId: string, location: FileLocation, file: Omit<DBFile, 'id' | 'createdAt' | 'updatedAt' | 'size'>) => void;
  updateFile: (workspaceId: string, location: FileLocation, fileId: string, updates: Partial<DBFile>) => void;
  removeFile: (workspaceId: string, location: FileLocation, fileId: string) => void;
  moveFile: (workspaceId: string, fileId: string, from: FileLocation, to: FileLocation) => void;
}

export type FileLocation = null | string | { folderId: string; subId: string };

/** Fichier brut issu du disque (vault / dépôt) avant attribution d'ID */
export type DiskFileInput = { name: string; type: DBFile['type']; content: string; tags: string[] };

/** Recherche récursive d'un sous-dossier par ID dans l'arbre d'un dossier */
export function findSubIn(subs: DBSubFolder[], id: string): DBSubFolder | null {
  for (const s of subs) {
    if (s.id === id) return s;
    const deep = findSubIn(s.subFolders ?? [], id);
    if (deep) return deep;
  }
  return null;
}
function mapSubIn(subs: DBSubFolder[], id: string, fn: (s: DBSubFolder) => DBSubFolder): DBSubFolder[] {
  return subs.map(s => {
    if (s.id === id) return fn(s);
    if (s.subFolders?.length) return { ...s, subFolders: mapSubIn(s.subFolders, id, fn) };
    return s;
  });
}
function removeSubIn(subs: DBSubFolder[], id: string): DBSubFolder[] {
  return subs
    .filter(s => s.id !== id)
    .map(s => (s.subFolders?.length ? { ...s, subFolders: removeSubIn(s.subFolders, id) } : s));
}
function normalizeSubs(subs: DBSubFolder[] = []): DBSubFolder[] {
  return subs.map(s => ({ ...s, subFolders: normalizeSubs(s.subFolders ?? []) }));
}

const EMPTY_DATABASE: WorkspaceDatabase = { rootFiles: [], folders: [] };

function makeConversation(
  title?: string,
  kind: ConversationKind = 'classique',
): Conversation {
  const resolvedTitle = title?.trim() || defaultTitleForKind(kind);
  const conv: Conversation = {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: resolvedTitle,
    messages: [],
    kind,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  if (kind === 'simulation') {
    conv.simulation = emptySimulationData();
  }
  return conv;
}

/** Garantit kind + simulation cohérents pour les données cloud anciennes. */
function normalizeConversation(raw: any): Conversation {
  const kind: ConversationKind = raw?.kind === 'simulation' ? 'simulation' : 'classique';
  const base: Conversation = {
    id: String(raw?.id ?? `conv-${Date.now()}`),
    title: String(raw?.title ?? defaultTitleForKind(kind)),
    messages: Array.isArray(raw?.messages) ? raw.messages : [],
    kind,
    workspaceId: raw?.workspaceId == null ? raw?.workspaceId : String(raw.workspaceId),
    pinned: raw?.pinned ? true : undefined,
    sortOrder: normalizeSortOrder(raw?.sortOrder),
    createdAt: raw?.createdAt instanceof Date ? raw.createdAt : new Date(raw?.createdAt ?? Date.now()),
    updatedAt: raw?.updatedAt instanceof Date ? raw.updatedAt : new Date(raw?.updatedAt ?? Date.now()),
  };
  if (kind === 'simulation') {
    base.simulation = normalizeSimulationData(raw?.simulation, {
      hadMessages: Array.isArray(raw?.messages) && raw.messages.length > 0,
    });
  }
  return base;
}

function computeNextDue(frequency: TaskFrequency, from: Date = new Date()): Date {
  const d = new Date(from);
  switch (frequency) {
    case 'daily': d.setDate(d.getDate() + 1); break;
    case 'weekly': d.setDate(d.getDate() + 7); break;
    case 'monthly': d.setMonth(d.getMonth() + 1); break;
    case 'yearly': d.setFullYear(d.getFullYear() + 1); break;
  }
  return d;
}

function reviveDates(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(reviveDates);
  const result: any = {};
  for (const key of Object.keys(obj)) {
    const v = obj[key];
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      result[key] = new Date(v);
    } else if (v && typeof v === 'object') {
      result[key] = reviveDates(v);
    } else {
      result[key] = v;
    }
  }
  return result;
}

function normalizeFolders(folders: DBFolder[]): DBFolder[] {
  return folders.map(f => ({ ...f, subFolders: normalizeSubs(f.subFolders ?? []) }));
}

/** Neutral runtime facade for screens whose APIs require a Workspace. No inherited
 * prompt, modes, tasks, database or automation from the previously selected workspace. */
function unassignedBucket(conversations: Conversation[] = [], activeConversationId = ''): Workspace {
  return {
    id: UNASSIGNED_WORKSPACE_ID, name: 'Sans workspace', icon: 'chat-bubble-outline',
    color: '#718096', description: '', systemPrompt: '', modes: [], tasks: [], automations: [],
    database: { rootFiles: [], folders: [] },
    conversations: conversations.map(c => ({ ...c, workspaceId: null })),
    activeConversationId, createdAt: new Date(0),
  };
}

function normalizeWorkspace(ws: any): Workspace {
  if (isUnassignedWorkspace(ws)) {
    return unassignedBucket((ws.conversations ?? []).map(normalizeConversation), ws.activeConversationId ?? '');
  }
  return {
    ...ws,
    automations: ws.automations ?? [],
    conversations: Array.isArray(ws.conversations)
      ? ws.conversations.map(normalizeConversation)
      : [],
    modes: ws.modes ?? [],
    tasks: ws.tasks ?? [],
    systemPrompt: ws.systemPrompt ?? '',
    database: {
      ...ws.database,
      folders: normalizeFolders(ws.database?.folders ?? []),
    },
  };
}

const DEFAULT_CONV_GENERAL = makeConversation('Conversation générale');
const DEFAULT_CONV_DEV = makeConversation('Session de développement');
const DEFAULT_CONV_CREATIVE = makeConversation('Brainstorming créatif');

const DEFAULT_WORKSPACES: Workspace[] = [
  {
    id: 'ws-default', name: 'Général', icon: 'home', color: '#3D7EFF',
    description: 'Workspace polyvalent par défaut',
    systemPrompt: 'Tu es un assistant IA utile, précis et concis. Tu répondras toujours en français sauf si on te parle dans une autre langue.',
    conversations: [DEFAULT_CONV_GENERAL], activeConversationId: DEFAULT_CONV_GENERAL.id,
    tasks: [{ id: 'task-daily-brief', title: 'Brief quotidien', description: "Résumer les priorités du jour", frequency: 'daily', promptInjection: "TÂCHE QUOTIDIENNE: Propose un brief quotidien structuré.", enabled: true, color: '#3D7EFF', icon: 'today', lastCompleted: null, nextDue: new Date(), createdAt: new Date() }],
    automations: [
      { id: 'auto-welcome', name: 'Message de bienvenue', description: 'Envoie un message de bienvenue au démarrage de chaque conversation', icon: 'waving-hand', color: '#3D7EFF', enabled: false, trigger: 'conversation_start', action: 'inject_prompt', actionPayload: 'Au début de cette conversation, souhaite la bienvenue à l\'utilisateur de façon chaleureuse et demande comment tu peux l\'aider.', runCount: 0, lastRun: null, createdAt: new Date() },
    ],
    database: {
      rootFiles: [{ id: 'file-demo-1', name: 'Bienvenue.md', type: 'markdown', content: '# Bienvenue dans votre base de données\n\nAjoutez ici vos documents, notes et références.', tags: ['intro'], size: 120, createdAt: new Date(), updatedAt: new Date() }],
      folders: [{ id: 'folder-docs', name: 'Documentation', icon: 'folder-special', color: '#3D7EFF', description: 'Documents de référence', files: [], subFolders: [], createdAt: new Date() }],
    },
    createdAt: new Date(),
    modes: [
      { id: 'mode-concis', label: 'Mode Concis', icon: 'compress', description: 'Réponses courtes et directes', promptInjection: 'IMPORTANT: Réponses très courtes (max 3 phrases).', enabled: false, color: '#3D7EFF', shortcut: '/court' },
      { id: 'mode-expert', label: 'Mode Expert', icon: 'school', description: 'Réponses détaillées avec explications techniques', promptInjection: "Tu es en mode EXPERT. Fournis des explications détaillées.", enabled: false, color: '#9B59B6', shortcut: '/détail' },
      { id: 'mode-traduction', label: 'Traducteur', icon: 'translate', description: 'Traduit chaque réponse en anglais', promptInjection: 'TRADUCTEUR ACTIF: Ajoute une section "🇬🇧 English:" après chaque réponse.', enabled: false, color: '#00CC6A', shortcut: '/traduis' },
    ],
  },
  {
    id: 'ws-dev', name: 'Développement', icon: 'code', color: '#00FF88',
    description: 'Assistant technique pour le code',
    systemPrompt: 'Tu es un expert développeur senior. Fournis toujours du code propre, commenté et testé.',
    conversations: [DEFAULT_CONV_DEV], activeConversationId: DEFAULT_CONV_DEV.id,
    tasks: [{ id: 'task-weekly-review', title: 'Revue hebdomadaire du code', description: "Rappeler les bonnes pratiques", frequency: 'weekly', promptInjection: "TÂCHE HEBDOMADAIRE: Propose une revue hebdomadaire.", enabled: true, color: '#00FF88', icon: 'rate-review', lastCompleted: null, nextDue: new Date(), createdAt: new Date() }],
    automations: [
      { id: 'auto-debug-keyword', name: 'Mode debug auto', description: 'Active le mode debug quand "error" ou "bug" est détecté', icon: 'bug-report', color: '#FF4455', enabled: false, trigger: 'keyword', triggerKeyword: 'error|bug|erreur', action: 'inject_prompt', actionPayload: 'MODE DEBUG AUTO: L\'utilisateur rencontre une erreur. Analyse le problème méthodiquement: cause racine, explication, solution étape par étape, prévention future.', runCount: 0, lastRun: null, createdAt: new Date() },
    ],
    database: { ...EMPTY_DATABASE, folders: [] },
    createdAt: new Date(),
    modes: [
      { id: 'mode-review', label: 'Code Review', icon: 'rate-review', description: 'Analyse le code', promptInjection: 'MODE CODE REVIEW: Analyse le code. Bugs, perf, sécurité, note /10.', enabled: false, color: '#FF6B35', shortcut: '/review' },
      { id: 'mode-doc', label: 'Auto-Documentation', icon: 'description', description: 'Génère la doc JSDoc/docstring', promptInjection: 'AUTO-DOC: Génère la documentation complète.', enabled: false, color: '#3D7EFF', shortcut: '/doc' },
      { id: 'mode-debug', label: 'Debugger', icon: 'bug-report', description: "Mode investigation d'erreurs", promptInjection: "MODE DEBUG: Cause racine, explication, solution step-by-step.", enabled: false, color: '#FF4455', shortcut: '/debug' },
    ],
  },
  {
    id: 'ws-creative', name: 'Créatif', icon: 'brush', color: '#FF6B35',
    description: 'Écriture, créativité et brainstorming',
    systemPrompt: "Tu es un assistant créatif passionné.",
    conversations: [DEFAULT_CONV_CREATIVE], activeConversationId: DEFAULT_CONV_CREATIVE.id,
    tasks: [],
    automations: [],
    database: { rootFiles: [], folders: [] },
    createdAt: new Date(),
    modes: [
      { id: 'mode-brainstorm', label: 'Brainstorm', icon: 'lightbulb', description: 'Génère 10 idées pour chaque demande', promptInjection: 'BRAINSTORM: Génère toujours minimum 10 idées créatives.', enabled: false, color: '#FFB800', shortcut: '/idées' },
      { id: 'mode-storytelling', label: 'Narrateur', icon: 'auto-stories', description: 'Répond sous forme narrative', promptInjection: 'MODE NARRATEUR: Transforme tes réponses en récit immersif.', enabled: false, color: '#9B59B6', shortcut: '/raconte' },
    ],
  },
];

export const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

interface Props { children: ReactNode; onDataChange?: (workspaces: Workspace[]) => void; }

export function WorkspaceProvider({ children, onDataChange }: Props) {
  const [workspaces, setWorkspacesRaw] = useState<Workspace[]>(DEFAULT_WORKSPACES);
  // Dernier espace actif conservé (web/desktop) : après un refresh, on
  // retombe sur l'espace ouvert avant le rechargement, pas sur « ws-default ».
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    if (typeof localStorage !== 'undefined') {
      try {
        const saved = localStorage.getItem('promptez.lastWorkspace');
        if (saved && (saved === UNASSIGNED_WORKSPACE_ID || DEFAULT_WORKSPACES.some(w => w.id === saved))) return saved;
      } catch {}
    }
    return 'ws-default';
  });
  const isHydrating = useRef(false);
  // Dernier état rendu, lisible depuis les callbacks mémoïsés (deps stables)
  const latestRef = useRef({ workspaces, activeWorkspaceId });
  latestRef.current = { workspaces, activeWorkspaceId };

  const setWorkspaces = useCallback((updater: Workspace[] | ((prev: Workspace[]) => Workspace[])) => {
    setWorkspacesRaw(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (!isHydrating.current) onDataChange?.(next);
      return next;
    });
  }, [onDataChange]);

  const hydrateFromCloud = useCallback((data: unknown) => {
    if (!data) return;
    try {
      isHydrating.current = true;
      const parsed = reviveDates(data) as Workspace[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Préserve la position locale : un rechargement du cloud (ex. écriture
        // serveur de l'IA) ne doit pas éjecter l'utilisateur de son workspace
        // actif ni de la conversation ouverte — tant qu'ils existent encore.
        const prev = latestRef.current;
        const keepActiveWs = parsed.some(w => w.id === prev.activeWorkspaceId) ? prev.activeWorkspaceId : null;
        const normalized = parsed.map(ws => {
          const prevWs = prev.workspaces.find(p => p.id === ws.id);
          const keepConv =
            prevWs && ws.conversations.some(c => c.id === prevWs.activeConversationId)
              ? prevWs.activeConversationId
              : ws.activeConversationId;
          return { ...normalizeWorkspace(ws), activeConversationId: keepConv };
        });
        setWorkspacesRaw(normalized);
        setActiveWorkspaceId(keepActiveWs ?? normalized[0].id);
      }
    } catch (e) {
      console.warn('[WorkspaceContext] hydrateFromCloud failed:', e);
    } finally {
      isHydrating.current = false;
    }
  }, []);

  const activeWorkspace = workspaces.find(w => w.id === activeWorkspaceId) || workspaces[0];
  const setActiveWorkspace = (id: string) => {
    setActiveWorkspaceId(id);
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem('promptez.lastWorkspace', id); } catch {}
    }
  };

  const addWorkspace = (ws: Omit<Workspace, 'id' | 'createdAt' | 'conversations' | 'activeConversationId' | 'tasks' | 'automations'>) => {
    const firstConv = makeConversation('Nouvelle conversation');
    const newWs: Workspace = { ...ws, id: `ws-${Date.now()}`, createdAt: new Date(), conversations: [firstConv], activeConversationId: firstConv.id, tasks: [], automations: [] };
    setWorkspaces(prev => [...prev, newWs]);
  };

  const updateWorkspace = (id: string, updates: Partial<Workspace>) =>
    id !== UNASSIGNED_WORKSPACE_ID && setWorkspaces(prev => prev.map(w => w.id === id ? { ...w, ...updates } : w));

  const removeWorkspace = (id: string) => {
    if (workspaces.filter(w => !isUnassignedWorkspace(w)).length <= 1) return;
    if (id === UNASSIGNED_WORKSPACE_ID) return;
    setWorkspaces(prev => prev.filter(w => w.id !== id));
    if (activeWorkspaceId === id) {
      const nextId = workspaces.find(w => w.id !== id)?.id || 'ws-default';
      setActiveWorkspaceId(nextId);
      if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem('promptez.lastWorkspace', nextId); } catch {}
      }
    }
  };

  // ─── Modes ───────────────────────────────────────────────────────
  const addMode = (wid: string, mode: Omit<WorkspaceMode, 'id'>) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, modes: [...w.modes, { ...mode, id: `mode-${Date.now()}` }] } : w));
  const updateMode = (wid: string, mid: string, updates: Partial<WorkspaceMode>) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, modes: w.modes.map(m => m.id === mid ? { ...m, ...updates } : m) } : w));
  const removeMode = (wid: string, mid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, modes: w.modes.filter(m => m.id !== mid) } : w));
  const toggleMode = (wid: string, mid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, modes: w.modes.map(m => m.id === mid ? { ...m, enabled: !m.enabled } : m) } : w));
  const getActiveModes = (wid: string) => (workspaces.find(w => w.id === wid)?.modes ?? []).filter(m => m.enabled);

  // ─── Tasks ───────────────────────────────────────────────────────
  const addTask = (wid: string, task: Omit<WorkspaceTask, 'id' | 'createdAt' | 'lastCompleted' | 'nextDue'>) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, tasks: [...w.tasks, { ...task, id: `task-${Date.now()}`, lastCompleted: null, nextDue: new Date(), createdAt: new Date() }] } : w));
  const updateTask = (wid: string, tid: string, updates: Partial<WorkspaceTask>) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, tasks: w.tasks.map(t => t.id === tid ? { ...t, ...updates } : t) } : w));
  const removeTask = (wid: string, tid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, tasks: w.tasks.filter(t => t.id !== tid) } : w));
  const toggleTask = (wid: string, tid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, tasks: w.tasks.map(t => t.id === tid ? { ...t, enabled: !t.enabled } : t) } : w));
  const completeTask = (wid: string, tid: string) => {
    const now = new Date();
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, tasks: w.tasks.map(t => t.id !== tid ? t : { ...t, lastCompleted: now, nextDue: computeNextDue(t.frequency, now) }) }));
  };
  const getDueTasks = (wid: string): WorkspaceTask[] => {
    const ws = workspaces.find(w => w.id === wid);
    if (!ws) return [];
    return ws.tasks.filter(t => t.enabled && (!t.nextDue || new Date(t.nextDue) <= new Date()));
  };

  // ─── Automations ─────────────────────────────────────────────────
  const addAutomation = (wid: string, auto: Omit<WorkspaceAutomation, 'id' | 'createdAt' | 'runCount' | 'lastRun'>) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, automations: [...(w.automations ?? []), { ...auto, id: `auto-${Date.now()}`, runCount: 0, lastRun: null, createdAt: new Date() }] } : w));
  const updateAutomation = (wid: string, aid: string, updates: Partial<WorkspaceAutomation>) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, automations: (w.automations ?? []).map(a => a.id === aid ? { ...a, ...updates } : a) } : w));
  const removeAutomation = (wid: string, aid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, automations: (w.automations ?? []).filter(a => a.id !== aid) } : w));
  const toggleAutomation = (wid: string, aid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, automations: (w.automations ?? []).map(a => a.id === aid ? { ...a, enabled: !a.enabled } : a) } : w));
  const recordAutomationRun = (wid: string, aid: string) => {
    const now = new Date();
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, automations: (w.automations ?? []).map(a => a.id === aid ? { ...a, runCount: a.runCount + 1, lastRun: now } : a) } : w));
  };
  const getActiveAutomations = (wid: string) => {
    const ws = workspaces.find(w => w.id === wid);
    return (ws?.automations ?? []).filter(a => a.enabled);
  };

  // ─── Conversations ───────────────────────────────────────────────
  const addUnassignedConversation = (): string => {
    const conv = { ...makeConversation(), workspaceId: null };
    setWorkspaces(prev => {
      const bucket = prev.find(isUnassignedWorkspace);
      return bucket
        ? prev.map(w => isUnassignedWorkspace(w) ? unassignedBucket([...w.conversations, conv], conv.id) : w)
        : [...prev, unassignedBucket([conv], conv.id)];
    });
    setActiveWorkspace(UNASSIGNED_WORKSPACE_ID);
    return conv.id;
  };
  const addConversation = (wid: string, opts?: string | { title?: string; kind?: ConversationKind }): string => {
    const parsed = typeof opts === 'string'
      ? { title: opts, kind: 'classique' as ConversationKind }
      : { title: opts?.title, kind: (opts?.kind ?? 'classique') as ConversationKind };
    const conv = { ...makeConversation(parsed.title, parsed.kind), workspaceId: wid === UNASSIGNED_WORKSPACE_ID ? null : wid };
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, conversations: [...w.conversations, conv], activeConversationId: conv.id } : w));
    return conv.id;
  };
  const forkSimulationConversation = (wid: string, opts: { title: string; messages: ChatMessage[]; simulation: SimulationData }): string => {
    const conv: Conversation = {
      ...makeConversation(opts.title, 'simulation'),
      workspaceId: wid === UNASSIGNED_WORKSPACE_ID ? null : wid,
      messages: opts.messages.map((m) => ({ ...m })),
      simulation: normalizeSimulationData(opts.simulation),
    } as Conversation;
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, conversations: [...w.conversations, conv], activeConversationId: conv.id } : w));
    return conv.id;
  };
  const replaceConversationMessages = (wid: string, cid: string, messages: ChatMessage[]) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : {
      ...w, conversations: w.conversations.map(c => c.id === cid ? { ...c, messages: messages.map((m) => ({ ...m })), updatedAt: new Date() } : c),
    }));
  const removeConversation = (wid: string, cid: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const remaining = w.conversations.filter(c => c.id !== cid);
      if (remaining.length === 0) { const fb = { ...makeConversation(), ...(isUnassignedWorkspace(w) ? { workspaceId: null } : {}) }; return { ...w, conversations: [fb], activeConversationId: fb.id }; }
      const newActive = w.activeConversationId === cid ? remaining[remaining.length - 1].id : w.activeConversationId;
      return { ...w, conversations: remaining, activeConversationId: newActive };
    }));
  const renameConversation = (wid: string, cid: string, title: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, conversations: w.conversations.map(c => c.id === cid ? { ...c, title, updatedAt: new Date() } : c) } : w));
  const setActiveConversation = (wid: string, cid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, activeConversationId: cid } : w));
  // Épingler / désépingler change de groupe : la conversation arrive en tête de
  // son nouveau groupe (sortOrder retiré), sans toucher l'ordre du reste.
  const setConversationPinned = (wid: string, cid: string, pinned: boolean) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, conversations: w.conversations.map(c => {
      if (c.id !== cid) return c;
      const { sortOrder: _drop, ...rest } = c;
      return { ...rest, pinned };
    }) }));

  /** Glisser-déposer : ordre voulu des ids d'un groupe (épinglées ou non) d'un workspace. */
  const reorderConversations = (wid: string, pinnedGroup: boolean, orderedIds: string[]) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const next = applyGroupOrder(w.conversations, pinnedGroup, orderedIds);
      return next === w.conversations ? w : { ...w, conversations: next };
    }));
  const addMessageToConversation = (wid: string, cid: string, msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    // ID unique : deux messages ajoutés dans la même milliseconde (assistant
    // puis résultats d'outils) partageaient le même id → clés React dupliquées
    // → messages invisibles dans la liste.
    const newMsg: ChatMessage = { ...msg, id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, timestamp: new Date() };
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : {
      ...w, conversations: w.conversations.map(c => {
        if (c.id !== cid) return c;
        const isFirst = c.messages.length === 0 && msg.role === 'user';
        let title = c.title;
        if (isFirst) {
          // Titre lisible : sans le bloc « [PIÈCE JOINTE: …] », espaces compactés,
          // coupe nette au mot près.
          const raw = msg.content
            .replace(/^\[PIÈCE JOINTE:[\s\S]*?\]\s*/, '')
            .replace(/\s+/g, ' ')
            .trim();
          title = raw.length > 48
            ? raw.slice(0, 48).replace(/\s+\S*$/, '') + '…'
            : (raw || msg.content.slice(0, 40));
        }
        return { ...c, title, messages: [...c.messages, newMsg], updatedAt: new Date() };
      })
    }));
    return newMsg.id;
  };
  const pushSystemIndicatorLines = (wid: string, cid: string, lines: string[]) => {
    const clean = lines.map((l) => l.trim()).filter(Boolean);
    if (!clean.length) return;
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : {
      ...w, conversations: w.conversations.map(c => {
        if (c.id !== cid) return c;
        const last = c.messages[c.messages.length - 1];
        if (last && isSystemIndicator(last.content)) {
          return { ...c, messages: c.messages.map(m => m.id === last.id ? { ...m, content: appendSystemIndicator(m.content, clean) } : m), updatedAt: new Date() };
        }
        const msg: ChatMessage = { role: 'assistant', content: makeSystemIndicator(clean), id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, timestamp: new Date() } as ChatMessage;
        return { ...c, messages: [...c.messages, msg], updatedAt: new Date() };
      }),
    }));
  };
  const clearConversation = (wid: string, cid: string) =>
    setWorkspaces(prev => prev.map(w => w.id === wid ? { ...w, conversations: w.conversations.map(c => c.id === cid ? { ...c, messages: [], updatedAt: new Date() } : c) } : w));

  const updateMessagesWith = (wid: string, cid: string, fn: (messages: ChatMessage[]) => ChatMessage[] | null) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : {
      ...w, conversations: w.conversations.map(c => {
        if (c.id !== cid) return c;
        const next = fn(c.messages);
        return next ? { ...c, messages: next, updatedAt: new Date() } : c;
      }),
    }));

  const truncateMessagesAfter = (wid: string, cid: string, messageId: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return {
        ...w,
        conversations: w.conversations.map(c => {
          if (c.id !== cid) return c;
          const idx = c.messages.findIndex(m => m.id === messageId);
          if (idx < 0) return c;
          return { ...c, messages: c.messages.slice(0, idx), updatedAt: new Date() };
        }),
      };
    }));
  const keepMessagesThrough = (wid: string, cid: string, messageId: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return {
        ...w,
        conversations: w.conversations.map(c => {
          if (c.id !== cid) return c;
          const idx = c.messages.findIndex(m => m.id === messageId);
          if (idx < 0) return c;
          return { ...c, messages: c.messages.slice(0, idx + 1), updatedAt: new Date() };
        }),
      };
    }));
  const updateMessageContent = (wid: string, cid: string, messageId: string, content: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return {
        ...w,
        conversations: w.conversations.map(c => {
          if (c.id !== cid) return c;
          return {
            ...c,
            messages: c.messages.map(m => m.id === messageId ? { ...m, content } : m),
            updatedAt: new Date(),
          };
        }),
      };
    }));
  const deleteMessage = (wid: string, cid: string, messageId: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return {
        ...w,
        conversations: w.conversations.map(c => {
          if (c.id !== cid) return c;
          return {
            ...c,
            messages: c.messages.filter(m => m.id !== messageId),
            updatedAt: new Date(),
          };
        }),
      };
    }));
  const updateSimulation = (wid: string, cid: string, simulation: SimulationData) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return {
        ...w,
        conversations: w.conversations.map(c => {
          if (c.id !== cid) return c;
          if (c.kind !== 'simulation') return c;
          return {
            ...c,
            simulation: normalizeSimulationData(simulation),
            updatedAt: new Date(),
          };
        }),
      };
    }));
  const updateSimulationWith = (wid: string, cid: string, fn: (simulation: SimulationData) => SimulationData) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return {
        ...w,
        conversations: w.conversations.map(c => {
          if (c.id !== cid || c.kind !== 'simulation' || !c.simulation) return c;
          return { ...c, simulation: normalizeSimulationData(fn(c.simulation)), updatedAt: new Date() };
        }),
      };
    }));
  const getActiveConversation = (wid: string) => {
    const ws = workspaces.find(w => w.id === wid);
    return ws?.conversations.find(c => c.id === ws.activeConversationId);
  };

  // ─── File helpers ─────────────────────────────────────────────────
  // Sous-dossiers imbriqués à toute profondeur : recherche/mise à jour
  // récursives dans l'arbre d'un dossier.
  function getFilesAt(db: WorkspaceDatabase, loc: FileLocation): DBFile[] {
    if (loc === null) return db.rootFiles;
    if (typeof loc === 'string') return db.folders.find(f => f.id === loc)?.files ?? [];
    const folder = db.folders.find(f => f.id === loc.folderId);
    return (folder && findSubIn(folder.subFolders ?? [], loc.subId)?.files) ?? [];
  }
  function setFilesAt(db: WorkspaceDatabase, loc: FileLocation, files: DBFile[]): WorkspaceDatabase {
    if (loc === null) return { ...db, rootFiles: files };
    if (typeof loc === 'string') return { ...db, folders: db.folders.map(f => f.id === loc ? { ...f, files } : f) };
    return { ...db, folders: db.folders.map(f => f.id === loc.folderId ? { ...f, subFolders: mapSubIn(f.subFolders ?? [], loc.subId, s => ({ ...s, files })) } : f) };
  }

  // ─── Folders ─────────────────────────────────────────────────────

  const addVaultFolder = (wid: string, folder: Omit<DBFolder, 'id' | 'files' | 'subFolders' | 'createdAt'>, files: Omit<DBFile, 'id' | 'createdAt' | 'updatedAt' | 'size'>[]): string => {
    const id = `folder-${Date.now()}`;
    const now = new Date();
    const dbFiles: DBFile[] = files.map((f, i) => ({
      ...f,
      id: `file-vault-${Date.now()}-${i}`,
      size: f.content.length,
      createdAt: now,
      updatedAt: now,
    }));
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : {
      ...w,
      database: {
        ...w.database,
        folders: [...w.database.folders, { ...folder, id, files: dbFiles, subFolders: [], createdAt: now }],
      },
    }));
    return id;
  };

  const addFolder = (wid: string, folder: Omit<DBFolder, 'id' | 'files' | 'subFolders' | 'createdAt'>) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, database: { ...w.database, folders: [...w.database.folders, { ...folder, id: `folder-${Date.now()}`, files: [], subFolders: [], createdAt: new Date() }] } }));
  const updateFolder = (wid: string, fid: string, updates: Partial<DBFolder>) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, database: { ...w.database, folders: w.database.folders.map(f => f.id === fid ? { ...f, ...updates } : f) } }));
  const removeFolder = (wid: string, fid: string) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, database: { ...w.database, folders: w.database.folders.filter(f => f.id !== fid) } }));

  // Fusion disque → app pour un dossier vault/dépôt. Reconstruit l'ARBRE
  // complet des sous-dossiers depuis les chemins relatifs (imbriqués à toute
  // profondeur), conserve les IDs des fichiers/sous-dossiers connus, stocke
  // le chemin disque dans `path` et n'affiche que le nom court dans `name`.
  // Synchro MIROIR disque → app : le disque fait foi pour les fichiers suivis
  // (avec chemin) — mises à jour, créations ET suppressions. Les fichiers
  // virtuels (créés dans l'app, sans chemin) sont conservés à leur place.
  const syncFolderFromDisk = (wid: string, fid: string, diskFiles: DiskFileInput[], diskDirs: string[] = [], presentPaths: string[] = []) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const folder = w.database.folders.find(f => f.id === fid);
      if (!folder) return w;
      const now = new Date();

      // Index des fichiers existants par chemin disque (les anciens versions
      // stockaient le chemin dans `name`) — sur tout l'arbre, avec leur emplacement.
      const existingByPath = new Map<string, DBFile>();
      const oldLocation = new Map<DBFile, string>(); // fichier → chemin du sous-dossier ('' = racine)
      const indexFiles = (files: DBFile[], loc: string) => { for (const f of files) { const k = f.path ?? f.name; existingByPath.set(k, f); oldLocation.set(f, loc); } };
      indexFiles(folder.files, '');
      const indexSubsFiles = (subs: DBSubFolder[], prefix: string) => subs.forEach(s => { const p = prefix ? `${prefix}/${s.name}` : s.name; indexFiles(s.files, p); indexSubsFiles(s.subFolders ?? [], p); });
      indexSubsFiles(folder.subFolders ?? [], '');

      // Index des sous-dossiers existants par chaîne de noms ("a/b/c")
      const existingSubsByPath = new Map<string, DBSubFolder>();
      const indexSubs = (subs: DBSubFolder[], prefix: string) => subs.forEach(s => {
        const p = prefix ? `${prefix}/${s.name}` : s.name;
        existingSubsByPath.set(p, s);
        indexSubs(s.subFolders ?? [], p);
      });
      indexSubs(folder.subFolders ?? [], '');

      // Arbre cible construit depuis les chemins disque
      interface Node { path: string; name: string; files: DBFile[]; subs: Map<string, Node>; }
      const root: Node = { path: '', name: '', files: [], subs: new Map() };
      const nodeAt = (segments: string[]): Node => {
        let node = root;
        let path = '';
        for (const seg of segments) {
          path = path ? `${path}/${seg}` : seg;
          let child = node.subs.get(seg);
          if (!child) { child = { path, name: seg, files: [], subs: new Map() }; node.subs.set(seg, child); }
          node = child;
        }
        return node;
      };
      for (const df of diskFiles) {
        const segments = df.name.split('/');
        const base = segments.pop() ?? df.name;
        const prevFile = existingByPath.get(df.name);
        const changed = !prevFile || prevFile.content !== df.content;
        const file: DBFile = prevFile
          ? { ...prevFile, path: df.name, name: base, type: df.type, content: df.content, size: df.content.length, updatedAt: changed ? now : prevFile.updatedAt }
          : { ...df, path: df.name, name: base, id: `file-vault-${now.getTime()}-${existingByPath.size}-${Math.random().toString(36).slice(2, 5)}`, size: df.content.length, createdAt: now, updatedAt: now };
        nodeAt(segments).files.push(file);
      }
      // Dossiers vides du disque : matérialisés aussi
      for (const dir of diskDirs) nodeAt(dir.split('/'));

      // ── Miroir : fichiers existants non fournis par le disque ──
      const presentSet = new Set(presentPaths.length > 0 ? presentPaths : diskFiles.map(f => f.name));
      const diskSet = new Set(diskFiles.map(f => f.name));
      for (const [k, f] of existingByPath) {
        if (diskSet.has(k)) continue;      // déjà (ré)incorporé depuis le disque
        if (presentSet.has(k)) {
          // Existe toujours sur le disque mais non importable (trop gros,
          // format non textuel) : conservé tel quel à son emplacement.
          nodeAt(k.split('/').slice(0, -1)).files.push(f);
          continue;
        }
        if (!f.path) {
          // Fichier VIRTUEL (créé dans l'app, jamais synchronisé) : conservé
          // à son emplacement — à la racine du dossier si son sous-dossier a
          // disparu du disque.
          const loc = oldLocation.get(f) ?? '';
          nodeAt(loc ? loc.split('/') : []).files.push(f);
          continue;
        }
        // Fichier suivi supprimé du disque → SUPPRIMÉ de l'app (miroir).
      }

      const toSubFolders = (node: Node): DBSubFolder[] =>
        [...node.subs.values()]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(n => {
            const prev = existingSubsByPath.get(n.path);
            return {
              id: prev?.id ?? `sub-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
              name: n.name,
              icon: prev?.icon ?? 'folder',
              color: prev?.color ?? folder.color,
              description: prev?.description ?? (folder.vault ? 'Dossier du vault' : 'Dossier du dépôt'),
              files: n.files.sort((a, b) => a.name.localeCompare(b.name)),
              subFolders: toSubFolders(n),
              createdAt: prev?.createdAt ?? now,
            };
          });

      const rootFiles = [...nodeAt([]).files].sort((a, b) => a.name.localeCompare(b.name));
      return { ...w, database: { ...w.database, folders: w.database.folders.map(f => f.id !== fid ? f : { ...f, files: rootFiles, subFolders: toSubFolders(root) }) } };
    }));

  const moveFolderIntoFolder = (wid: string, folderId: string, targetFolderId: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid || folderId === targetFolderId) return w;
      const folder = w.database.folders.find(f => f.id === folderId);
      const target = w.database.folders.find(f => f.id === targetFolderId);
      if (!folder || !target) return w;
      return {
        ...w,
        database: {
          ...w.database,
          folders: w.database.folders
            .filter(f => f.id !== folderId)
            .map(f => f.id !== targetFolderId ? f : {
              ...f,
              subFolders: [...(f.subFolders ?? []), {
                id: `sub-${Date.now()}`, name: folder.name, icon: folder.icon, color: folder.color,
                description: folder.description, files: folder.files, createdAt: folder.createdAt,
              }],
            }),
        },
      };
    }));

  const promoteSubFolder = (wid: string, folderId: string, subId: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const folder = w.database.folders.find(f => f.id === folderId);
      const sub = folder ? findSubIn(folder.subFolders ?? [], subId) : null;
      if (!folder || !sub) return w;
      const promoted: DBFolder = {
        id: `folder-${Date.now()}`,
        name: sub.name, icon: sub.icon, color: sub.color, description: sub.description,
        files: sub.files, subFolders: sub.subFolders ?? [], createdAt: sub.createdAt,
      };
      return {
        ...w,
        database: {
          ...w.database,
          folders: w.database.folders
            .map(f => f.id !== folderId ? f : { ...f, subFolders: removeSubIn(f.subFolders ?? [], subId) })
            .concat(promoted),
        },
      };
    }));

  // ─── Sub-Folders (imbriqués à toute profondeur) ────────────────────
  const addSubFolder = (wid: string, fid: string, sub: Omit<DBSubFolder, 'id' | 'files' | 'createdAt'>, parentSubId?: string): string => {
    const newSub: DBSubFolder = { ...sub, id: `sub-${Date.now()}`, files: [], subFolders: [], createdAt: new Date() };
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return { ...w, database: { ...w.database, folders: w.database.folders.map(f => {
        if (f.id !== fid) return f;
        if (!parentSubId) return { ...f, subFolders: [...(f.subFolders ?? []), newSub] };
        return { ...f, subFolders: mapSubIn(f.subFolders ?? [], parentSubId, s => ({ ...s, subFolders: [...(s.subFolders ?? []), newSub] })) };
      }) } };
    }));
    return newSub.id;
  };
  const updateSubFolder = (wid: string, fid: string, sid: string, updates: Partial<DBSubFolder>) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, database: { ...w.database, folders: w.database.folders.map(f => f.id !== fid ? f : { ...f, subFolders: mapSubIn(f.subFolders ?? [], sid, s => ({ ...s, ...updates })) }) } }));
  const removeSubFolder = (wid: string, fid: string, sid: string) =>
    setWorkspaces(prev => prev.map(w => w.id !== wid ? w : { ...w, database: { ...w.database, folders: w.database.folders.map(f => f.id !== fid ? f : { ...f, subFolders: removeSubIn(f.subFolders ?? [], sid) }) } }));

  // Ordre manuel : déplace un fichier dans/entre les listes, inséré avant beforeId
  const moveFileToIndex = (wid: string, fileId: string, fromLoc: FileLocation, toLoc: FileLocation, beforeId: string | null) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      let db = w.database;
      const file = getFilesAt(db, fromLoc).find(f => f.id === fileId);
      if (!file) return w;
      db = setFilesAt(db, fromLoc, getFilesAt(db, fromLoc).filter(f => f.id !== fileId));
      const list = [...getFilesAt(db, toLoc)];
      const idx = beforeId ? list.findIndex(f => f.id === beforeId) : -1;
      if (idx >= 0) list.splice(idx, 0, file); else list.push(file);
      db = setFilesAt(db, toLoc, list);
      return { ...w, database: db };
    }));
  // Ordre manuel : déplace un sous-dossier avant beforeSubId dans son parent
  const moveSubToIndex = (wid: string, folderId: string, parentSubId: string | null, subId: string, beforeSubId: string | null) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const folder = w.database.folders.find(f => f.id === folderId);
      if (!folder) return w;
      const listAt = (subs: DBSubFolder[]) => parentSubId ? (findSubIn(subs, parentSubId)?.subFolders ?? []) : subs;
      const writeAt = (subs: DBSubFolder[], next: DBSubFolder[]) => parentSubId ? mapSubIn(subs, parentSubId, s => ({ ...s, subFolders: next })) : next;
      const list = [...listAt(folder.subFolders ?? [])];
      const sub = list.find(s => s.id === subId);
      if (!sub) return w;
      const without = list.filter(s => s.id !== subId);
      const idx = beforeSubId ? without.findIndex(s => s.id === beforeSubId) : -1;
      if (idx >= 0) without.splice(idx, 0, sub); else without.push(sub);
      return { ...w, database: { ...w.database, folders: w.database.folders.map(f => f.id !== folderId ? f : { ...f, subFolders: writeAt(f.subFolders ?? [], without) }) } };
    }));

  // ─── Files ───────────────────────────────────────────────────────
  const addFile = (wid: string, location: FileLocation, file: Omit<DBFile, 'id' | 'createdAt' | 'updatedAt' | 'size'>) => {
    const newFile: DBFile = { ...file, id: `file-${Date.now()}`, size: file.content.length, createdAt: new Date(), updatedAt: new Date() };
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return { ...w, database: setFilesAt(w.database, location, [...getFilesAt(w.database, location), newFile]) };
    }));
  };
  const updateFile = (wid: string, location: FileLocation, fileId: string, updates: Partial<DBFile>) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const files = getFilesAt(w.database, location).map(f => f.id === fileId ? { ...f, ...updates, updatedAt: new Date(), size: (updates.content ?? f.content).length } : f);
      return { ...w, database: setFilesAt(w.database, location, files) };
    }));
  const removeFile = (wid: string, location: FileLocation, fileId: string) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      return { ...w, database: setFilesAt(w.database, location, getFilesAt(w.database, location).filter(f => f.id !== fileId)) };
    }));
  const moveFile = (wid: string, fileId: string, from: FileLocation, to: FileLocation) =>
    setWorkspaces(prev => prev.map(w => {
      if (w.id !== wid) return w;
      const file = getFilesAt(w.database, from).find(f => f.id === fileId);
      if (!file) return w;
      let db = setFilesAt(w.database, from, getFilesAt(w.database, from).filter(f => f.id !== fileId));
      db = setFilesAt(db, to, [...getFilesAt(db, to), file]);
      return { ...w, database: db };
    }));

  return (
    <WorkspaceContext.Provider value={{
      workspaces, activeWorkspaceId, activeWorkspace,
      setActiveWorkspace, addWorkspace, updateWorkspace, removeWorkspace, hydrateFromCloud,
      addMode, updateMode, removeMode, toggleMode, getActiveModes,
      addTask, updateTask, removeTask, toggleTask, completeTask, getDueTasks,
      addAutomation, updateAutomation, removeAutomation, toggleAutomation, recordAutomationRun, getActiveAutomations,
      addUnassignedConversation, addConversation, forkSimulationConversation, replaceConversationMessages, removeConversation, renameConversation, setActiveConversation, setConversationPinned, reorderConversations,
      addMessageToConversation, clearConversation, updateMessagesWith, truncateMessagesAfter, keepMessagesThrough, updateMessageContent, deleteMessage, updateSimulation, updateSimulationWith, pushSystemIndicatorLines, getActiveConversation,
      addFolder, addVaultFolder, updateFolder, removeFolder,
      syncFolderFromDisk, moveFolderIntoFolder, promoteSubFolder,
      addSubFolder, updateSubFolder, removeSubFolder,
      moveFileToIndex, moveSubToIndex,
      addFile, updateFile, removeFile, moveFile,
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}
