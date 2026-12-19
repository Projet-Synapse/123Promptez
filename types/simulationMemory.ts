/**
 * Mémoire de roleplay (Simulation) — Personnages / Liens / Map / Factions.
 * Inspirée PolyBuzz, sans doublons (fusion par nom normalisé) ni écrasement
 * des edits manuels (`userEdited`).
 */

import { defaultRules, type RuleRender } from '@/services/roleplayRules';

/** MAJ auto tous les N messages (user + assistant). Documenté / constant. */
export const MEMORY_AUTO_UPDATE_EVERY_N = 10;

/** Nombre max d’entrées épinglées dans la Mémoire. */
export const MEMORY_PIN_MAX = 10;

export type MemorySectionId = 'persona' | 'characters' | 'links' | 'places' | 'factions';

/** Catégories Personnages — LEGACY (bulles retirées t209u). Conservé pour migration. */
export type MemoryCharacterCategory = 'principal' | 'secondaires' | 'enjeux' | 'anecdotiques';

/** Sous-sections Liens : Objets / Liens relationnels / Évènements / Accords. */
export type MemoryLinkSubsection = 'objets' | 'rapports' | 'evenements' | 'accords';

export const MEMORY_CHARACTER_CATEGORY_META: Record<
  MemoryCharacterCategory,
  { label: string; hint: string }
> = {
  principal: {
    label: 'Principal',
    hint: 'PNJ le plus présent (un seul) — pas le persona joueur',
  },
  secondaires: {
    label: 'Secondaires',
    hint: 'Personnages récurrents importants',
  },
  enjeux: {
    label: 'Enjeux',
    hint: 'Figures liées aux enjeux / conflits du roleplay',
  },
  anecdotiques: {
    label: 'Anecdotiques',
    hint: 'Apparitions ponctuelles',
  },
};

export const MEMORY_LINK_SUBSECTION_META: Record<
  MemoryLinkSubsection,
  { label: string; hint: string }
> = {
  objets: {
    label: 'Objets clés',
    hint: 'Propriétaire, nom, description, origine',
  },
  rapports: {
    label: 'Liens relationnels',
    hint: 'Interlocuteurs, dynamique, attitude, attachement',
  },
  evenements: {
    label: 'Évènements marquants',
    hint: 'Participants, description, temps, emplacement',
  },
  accords: {
    label: 'Accords et tâches',
    hint: 'Case à cocher + proposé par, participants, description',
  },
};

/**
 * Champs fiche Personnage (remplacent les bulles catégories).
 * Textes d'aide : la fonction du champ et ce que l'IA en fait — jamais d'exemple
 * de nom, de scène ou de réplique.
 */
export const MEMORY_CHARACTER_FICHE_FIELDS: {
  key: 'aliases' | 'age' | 'physique' | 'personality' | 'extraInfo' | 'nationality' | 'spokenLanguage';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}[] = [
  {
    key: 'aliases',
    label: 'Autres noms (alias)',
    placeholder: 'Surnoms, titres ou autres noms, séparés par des virgules. L’application et l’IA les reconnaissent comme ce personnage.',
  },
  { key: 'age', label: 'Âge', placeholder: 'En chiffres. L’IA en tient compte pour son corps, sa façon de parler et ses réactions.' },
  { key: 'physique', label: 'Description physique', multiline: true, placeholder: 'Apparence, corpulence, signes distinctifs. L’IA s’en sert pour le décrire toujours de la même façon.' },
  { key: 'personality', label: 'Personnalité', multiline: true, placeholder: 'Caractère, valeurs, contradictions. L’IA s’en sert pour ses choix et ses réactions ; un extrait est rappelé à chaque tour où il est présent.' },
  { key: 'extraInfo', label: 'Informations complémentaires', multiline: true, placeholder: 'Ce qui compte encore : passé, métier, secrets, habitudes. L’IA le lit avec le reste de la fiche.' },
  {
    key: 'nationality',
    label: 'Nationalité et origines',
    placeholder: 'Pays, peuple ou culture dans son univers. L’IA s’en sert pour ses références, sa culture et, si la langue est vide, sa langue.',
  },
  {
    key: 'spokenLanguage',
    label: 'Langue parlée (facultatif)',
    placeholder: 'Vide : l’IA la déduit de ses origines. Sinon, ses répliques sont écrites dans cette langue ; la narration reste en français.',
  },
];

/** Aide des champs hors liste (nom, notes, statut, répliques modèles), par section. */
export const MEMORY_FIELD_HELP = {
  name: 'Nom tel qu’il apparaît dans le récit. L’IA l’écrit tel quel.',
  characterNotes: 'Faits à retenir sur ce personnage dans l’histoire. L’IA les relit avec la mémoire à chaque tour.',
  status: 'Mort : l’IA ne le fait plus parler ni agir, et l’application signale toute réplique de sa part.',
  sampleLine: 'Une réplique type, pour donner le ton de sa voix. L’IA s’en inspire sans la recopier.',
  sampleLines: 'Rappelées à l’IA à chaque tour où le personnage est présent (les deux premières).',
  placeSummary: 'Aspect, ambiance, accès, dangers. Quand la scène s’y trouve, l’IA relit ce résumé à chaque tour.',
  factionSummary: 'But, membres, influence, rivalités. L’IA en tient compte dès que ce groupe intervient.',
  newItemName: 'Nom de la nouvelle fiche…',
  attachment: 'De −10 (hostile) à +10 (très attaché). L’IA règle la chaleur ou la froideur de leurs échanges.',
} as const;

/** Champs fiche Évènement marquant (Description = summary). */
export const MEMORY_EVENT_FICHE_FIELDS: {
  key: 'participants' | 'summary' | 'time' | 'location';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}[] = [
  { key: 'participants', label: 'Participants', placeholder: 'Personnages impliqués, séparés par des virgules. L’IA se souvient qu’ils y étaient.' },
  { key: 'summary', label: 'Description de l’évènement', multiline: true, placeholder: 'Ce qui s’est passé et ce que cela a changé. L’IA s’en sert pour garder la suite cohérente.' },
  { key: 'time', label: 'Temps', placeholder: 'Quand, dans le temps de l’histoire. Aide l’IA à le situer par rapport à la scène.' },
  { key: 'location', label: 'Emplacement', placeholder: 'Où cela s’est passé. L’IA peut y faire référence quand la scène y revient.' },
];

/** Objets clés */
export const MEMORY_OBJECT_FICHE_FIELDS: {
  key: 'owner' | 'name' | 'summary' | 'origin';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}[] = [
  { key: 'owner', label: 'Propriétaire', placeholder: 'Qui le possède. L’IA ne le fait pas changer de mains sans raison dans le récit.' },
  { key: 'name', label: 'Nom de l’article', placeholder: 'Nom de l’objet dans le récit. L’IA l’écrit tel quel.' },
  { key: 'summary', label: 'Description', multiline: true, placeholder: 'Aspect, usage, pouvoirs ou limites. L’IA le décrit et l’utilise toujours de la même façon.' },
  { key: 'origin', label: 'Origine', placeholder: 'D’où il vient. L’IA peut s’en servir pour son histoire.' },
];

/** Niveau d’attachement −10…+10 (stocké en texte pour compat). null si non numérique. */
export function parseAttachmentLevel(s?: string | number | null): number | null {
  if (s === undefined || s === null) return null;
  const m = String(s).replace('−', '-').match(/[-+]?\d+/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  if (!Number.isFinite(n)) return null;
  return Math.max(-10, Math.min(10, n));
}

export function attachmentLabel(n: number): string {
  if (n <= -7) return 'hostile';
  if (n <= -3) return 'méfiant';
  if (n < 0) return 'froid';
  if (n === 0) return 'neutre';
  if (n < 3) return 'cordial';
  if (n < 7) return 'proche';
  return 'très attaché';
}

/** Évolution progressive : au plus ±3 par passe d’extraction. */
export function mergeAttachmentLevel(prev?: string, next?: string): string | undefined {
  const a = parseAttachmentLevel(prev);
  const b = parseAttachmentLevel(next);
  if (b === null) return prev || next;
  if (a === null) return String(b);
  const d = Math.max(-3, Math.min(3, b - a));
  return String(Math.max(-10, Math.min(10, a + d)));
}

/** Liens relationnels (ex-Rapports) */
export const MEMORY_RELATION_FICHE_FIELDS: {
  key: 'interlocutors' | 'dynamics' | 'attitude' | 'attachmentLevel';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}[] = [
  { key: 'interlocutors', label: 'Interlocuteurs', placeholder: 'Les personnes liées, séparées par des virgules. L’IA applique ce lien quand elles se croisent.' },
  { key: 'dynamics', label: 'Dynamique', multiline: true, placeholder: 'Nature du lien et son évolution. L’IA règle leurs échanges en conséquence.' },
  { key: 'attitude', label: 'Attitude', multiline: true, placeholder: 'Comment l’un se comporte envers l’autre. L’IA le montre dans leurs paroles et leurs gestes.' },
  { key: 'attachmentLevel', label: 'Niveau d’attachement' },
];

/** Accords et tâches (description = summary) */
export const MEMORY_ACCORD_FICHE_FIELDS: {
  key: 'proposedBy' | 'participants' | 'summary';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}[] = [
  { key: 'proposedBy', label: 'Proposé par', placeholder: 'Qui a proposé l’accord ou la tâche.' },
  { key: 'participants', label: 'Participants', placeholder: 'Qui s’est engagé, séparés par des virgules. L’IA s’en souvient quand ils se revoient.' },
  { key: 'summary', label: 'Description', multiline: true, placeholder: 'Ce qui a été convenu. L’IA en tient compte, qu’il soit tenu ou non.' },
];

/** Faits appris sur le persona (différents du persona de base) */
export const MEMORY_PERSONA_FICHE_FIELDS: {
  key: 'name' | 'summary';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}[] = [
  { key: 'name', label: 'Fait appris', placeholder: 'Un fait appris en jeu sur ton persona, en quelques mots. L’IA le respecte.' },
  { key: 'summary', label: 'Détail', multiline: true, placeholder: 'Précisions sur ce fait. L’IA les ajoute à ce qu’elle sait de ton persona.' },
];

export const MEMORY_CHARACTER_CATEGORIES: MemoryCharacterCategory[] = [
  'principal',
  'secondaires',
  'enjeux',
  'anecdotiques',
];

export const MEMORY_LINK_SUBSECTIONS: MemoryLinkSubsection[] = ['objets', 'rapports', 'evenements', 'accords'];


export interface SimulationMemoryEntry {
  id: string;
  text: string;
  createdAt: string;
}

/** Entrée structurée d'une section mémoire. */
export type CharacterLifeStatus = 'vivant' | 'mort';

/** Statut de vie normalisé : toute valeur absente ou inconnue vaut « vivant ». */
export function normalizeLifeStatus(raw: unknown): CharacterLifeStatus {
  const v = String(raw ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return v === 'mort' || v === 'morte' || v === 'dead' || v === 'decede' || v === 'decedee' ? 'mort' : 'vivant';
}

export interface SimulationMemoryItem {
  id: string;
  name: string;
  summary: string;
  /** true = l'utilisateur a modifié à la main → les MAJ auto ne l'écrasent pas */
  userEdited: boolean;
  /** Clé normalisée (accents/casse) pour fusion et résolution [[wikilink]] */
  key: string;
  /** Liens objets/rapports : extrémités optionnelles */
  from?: string;
  to?: string;
  /** Personnages : catégorie LEGACY (bulles retirées). Conservée en migration. */
  characterCategory?: MemoryCharacterCategory;
  /** Personnages : true si c'est le persona joueur */
  isPlayerPersona?: boolean;
  /** Liens : Objets / Relationnels / Évènements / Accords */
  linkSubsection?: MemoryLinkSubsection;
  /** Type générique (Map : pays/villes/zones/lieux ; Factions : …) */
  kind?: string;
  /** Factions : membres (noms de personnages de la mémoire ou du monde) */
  members?: string[];
  /** Personnages — autres noms (surnoms, titres), séparés par des virgules */
  aliases?: string;
  /** Fiche personnage */
  age?: string;
  physique?: string;
  personality?: string;
  extraInfo?: string;
  /** Personnages — répliques modèles (saisies par l'utilisatrice, jamais écrasées par la MAJ auto), une par bulle.
   *  Les anciens champs « Traits clés » et « N'est PAS » sont migrés dans « Informations complémentaires ». */
  sampleLines?: string[];
  /** Personnages — langue dans laquelle il/elle parle (facultatif ; vide = déduite de l'origine connue de son univers) */
  spokenLanguage?: string;
  /** Personnages — nationalité et origines (remplace l'ancien « Emplacement ») */
  nationality?: string;
  /** Personnages — statut : vivant (défaut) ou mort */
  status?: CharacterLifeStatus;
  /** Mise à jour automatique seulement : résurrection explicitement racontée (autorise mort → vivant) */
  resurrection?: boolean;
  /** Emplacement (évènement). Ancien champ des personnages : migré vers « Informations complémentaires ». */
  location?: string;
  /** Évènements / accords : participants */
  participants?: string;
  /** Évènements : temps / moment */
  time?: string;
  /** Objets clés : propriétaire */
  owner?: string;
  /** Objets clés : origine */
  origin?: string;
  /** Liens relationnels : interlocuteurs (peut remplacer from/to) */
  interlocutors?: string;
  /** Liens relationnels : dynamique */
  dynamics?: string;
  /** Liens relationnels : attitude */
  attitude?: string;
  /** Liens relationnels : niveau d’attachement */
  attachmentLevel?: string;
  /** Accords : proposé par */
  proposedBy?: string;
  /** Accords : libellé de la tâche (sinon name) */
  task?: string;
  /** Accords : case cochée = fait / tenu */
  completed?: boolean;
  updatedAt: string;
  /** Date réelle d’ajout / génération (absente pour les anciennes entrées) */
  createdAt?: string;
  /** true = nouveauté non encore consultée → badge 🔴 */
  isNew?: boolean;
  /** Champs changés par l'IA (MAJ auto, balises, détection) depuis la dernière consultation — détail du 🔴 */
  aiChangedFields?: string[];
  /** Fiche créée par l'IA, pas encore consultée */
  aiNew?: boolean;
  /** Épinglé (max MEMORY_PIN_MAX au total) */
  pinned?: boolean;
  /** Photo de profil (personnages mémoire) — data-URI ou file URI */
  avatarUri?: string;
  /** Couleur de secours avatar */
  avatarColor?: string;
}

export interface SimulationMemory {
  /** Ancien journal libre — conservé pour migration douce */
  entries: SimulationMemoryEntry[];
  /** false = jamais générée ; première ouverture de la page → génération */
  initialized: boolean;
  lastUpdatedAt?: string;
  /** messages.length au moment de la dernière génération / MAJ auto */
  messageCountAtLastUpdate: number;
  /** Intervalle de MAJ auto (défaut MEMORY_AUTO_UPDATE_EVERY_N) */
  updateEveryN: number;
  /** Faits appris sur le persona joueur (≠ infos du persona de base) */
  persona: SimulationMemoryItem[];
  characters: SimulationMemoryItem[];
  links: SimulationMemoryItem[];
  places: SimulationMemoryItem[];
  factions: SimulationMemoryItem[];
}

export const MEMORY_SECTION_META: Record<
  MemorySectionId,
  { label: string; icon: string; empty: string; addLabel: string }
> = {
  persona: {
    label: 'Persona',
    icon: 'face',
    empty: 'Aucun fait nouveau appris sur le persona pour l’instant.',
    addLabel: 'Ajouter un fait persona',
  },
  characters: {
    label: 'Personnages',
    icon: 'groups',
    empty: 'Aucun personnage mémorisé pour l’instant.',
    addLabel: 'Ajouter un personnage',
  },
  links: {
    label: 'Liens',
    icon: 'hub',
    empty: 'Aucun lien / relation mémorisé pour l’instant.',
    addLabel: 'Ajouter un lien',
  },
  places: {
    label: 'Map',
    icon: 'map',
    empty: 'Aucun lieu mémorisé pour l’instant.',
    addLabel: 'Ajouter un lieu',
  },
  factions: {
    label: 'Factions',
    icon: 'groups',
    empty: 'Aucune faction mémorisée pour l’instant.',
    addLabel: 'Ajouter une faction',
  },
};

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Normalise un nom pour fusion / wikilink (casse, accents, ponctuation). */
export function normalizeMemoryKey(name: string): string {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Alias : texte « a, b » ou tableau → texte dédoublonné (insensible aux accents et à la casse). */
export function normalizeAliases(v: unknown, exclude?: string): string | undefined {
  const raw = Array.isArray(v) ? v.map(String) : String(v ?? '').split(/[,;\n]/);
  const seen = new Set<string>(exclude ? [normalizeMemoryKey(exclude)] : []);
  const out: string[] = [];
  for (const a of raw) {
    const t = a.trim();
    const k = normalizeMemoryKey(t);
    if (!t || !k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out.length ? out.join(', ') : undefined;
}

/** Liste des alias d'une fiche. */
export function aliasList(it: { aliases?: unknown } | null | undefined): string[] {
  return (normalizeAliases(it?.aliases) ?? '').split(', ').filter(Boolean);
}

/** Noms et alias d'une liste de fiches (reconnaissance des locuteurs, présences…). */
export function namesWithAliases(items: { name?: string; aliases?: unknown }[]): string[] {
  return items.flatMap((c) => [String(c.name ?? ''), ...aliasList(c)]).filter(Boolean);
}

/** Préfixes de migration des anciens champs (lot 12) — repérables, jamais ajoutés deux fois. */
export const LEGACY_CORE_TRAITS_PREFIX = 'Traits clés (ancien champ) :';
export const LEGACY_NOT_THIS_PREFIX = 'Ce que ce personnage n’est pas (ancien champ) :';

/** Ajoute à la fin des informations complémentaires le contenu des anciens champs, sans doublon. */
export function migrateLegacyCharacterFields(extraInfo: unknown, coreTraits: unknown, notThis: unknown): string {
  let out = String(extraInfo ?? '').trim();
  for (const [prefix, raw] of [[LEGACY_CORE_TRAITS_PREFIX, coreTraits], [LEGACY_NOT_THIS_PREFIX, notThis]] as const) {
    const v = String(raw ?? '').trim();
    if (!v) continue;
    const line = `${prefix} ${v}`;
    if (out.includes(line)) continue;
    out = out ? `${out}\n${line}` : line;
  }
  return out;
}

/** Répliques modèles : tableau (une bulle = une réplique) ; ancien texte → une ligne = une bulle. */
export function normalizeSampleLines(v: unknown): string[] | undefined {
  const list = Array.isArray(v) ? v.map((x) => String(x ?? '')) : String(v ?? '').split('\n');
  const out = list.map((l) => l.trim()).filter(Boolean);
  return out.length ? out : undefined;
}

function optStr(v: unknown): string | undefined {
  const s = String(v ?? '').trim();
  return s ? s : undefined;
}

function joinFromTo(from?: unknown, to?: unknown): string | undefined {
  const a = optStr(from);
  const b = optStr(to);
  if (!a && !b) return undefined;
  if (a && b) return `${a} / ${b}`;
  return a || b;
}

export function emptyMemoryItem(
  partial?: Partial<SimulationMemoryItem> & { name?: string },
): SimulationMemoryItem {
  const name = String(partial?.name ?? '').trim() || 'Sans nom';
  const key = partial?.key?.trim() || normalizeMemoryKey(name);
  const characterCategory = normalizeCharacterCategory(partial?.characterCategory);
  const linkSubsection = normalizeLinkSubsection(partial?.linkSubsection);
  return {
    id: partial?.id ?? newId('memitem'),
    name,
    summary: String(partial?.summary ?? ''),
    userEdited: partial?.userEdited === true,
    key: key || normalizeMemoryKey(name) || newId('key'),
    from: optStr(partial?.from),
    to: optStr(partial?.to),
    characterCategory,
    isPlayerPersona: partial?.isPlayerPersona === true,
    linkSubsection,
    kind: optStr(partial?.kind),
    members: normalizeFactionMembers(partial?.members),
    aliases: normalizeAliases(partial?.aliases),
    age: optStr(partial?.age),
    physique: optStr(partial?.physique),
    personality: optStr(partial?.personality),
    extraInfo: optStr(migrateLegacyCharacterFields(partial?.extraInfo, (partial as any)?.coreTraits, (partial as any)?.notThis)),
    sampleLines: normalizeSampleLines(partial?.sampleLines),
    spokenLanguage: optStr(partial?.spokenLanguage),
    nationality: optStr(partial?.nationality),
    status: partial?.status !== undefined ? normalizeLifeStatus(partial.status) : undefined,
    resurrection: partial?.resurrection === true ? true : undefined,
    location: optStr(partial?.location),
    participants: optStr(partial?.participants),
    time: optStr(partial?.time),
    owner: optStr(partial?.owner),
    origin: optStr(partial?.origin),
    interlocutors: optStr(partial?.interlocutors) ?? joinFromTo(partial?.from, partial?.to),
    dynamics: optStr(partial?.dynamics),
    attitude: optStr(partial?.attitude),
    attachmentLevel: optStr(partial?.attachmentLevel),
    proposedBy: optStr(partial?.proposedBy),
    task: optStr(partial?.task),
    completed: partial?.completed === true,
    updatedAt: partial?.updatedAt ?? new Date().toISOString(),
    createdAt: optStr(partial?.createdAt),
    isNew: partial?.isNew === true,
    ...(partial?.isNew === true && normalizeAiFields(partial?.aiChangedFields) ? { aiChangedFields: normalizeAiFields(partial?.aiChangedFields) } : {}),
    ...(partial?.isNew === true && partial?.aiNew === true ? { aiNew: true } : {}),
    pinned: partial?.pinned === true,
    avatarUri: optStr(partial?.avatarUri),
    avatarColor: optStr(partial?.avatarColor),
  };
}

export function normalizeCharacterCategory(raw: any): MemoryCharacterCategory {
  const v = String(raw ?? '').toLowerCase().trim();
  if (v === 'principal') return 'principal';
  if (v === 'enjeux') return 'enjeux';
  if (v === 'anecdotiques' || v === 'anecdotique') return 'anecdotiques';
  return 'secondaires';
}

export function normalizeLinkSubsection(raw: any): MemoryLinkSubsection {
  const v = String(raw ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (v === 'objets' || v === 'objet' || v === 'objets cles' || v.includes('objet')) return 'objets';
  if (
    v === 'evenements' ||
    v === 'evenement' ||
    v.includes('evenement') ||
    v.includes('event')
  ) {
    return 'evenements';
  }
  if (
    v === 'accords' ||
    v === 'accord' ||
    v.includes('accord') ||
    v.includes('tache') ||
    v.includes('task')
  ) {
    return 'accords';
  }
  if (
    v === 'relationnels' ||
    v.includes('relationnel') ||
    v === 'rapports' ||
    v.includes('rapport')
  ) {
    return 'rapports';
  }
  return 'rapports';
}

export function emptySimulationMemory(partial?: Partial<SimulationMemory>): SimulationMemory {
  return {
    entries: Array.isArray(partial?.entries) ? partial!.entries! : [],
    initialized: partial?.initialized === true,
    lastUpdatedAt: partial?.lastUpdatedAt,
    messageCountAtLastUpdate:
      typeof partial?.messageCountAtLastUpdate === 'number' ? partial!.messageCountAtLastUpdate! : 0,
    updateEveryN:
      typeof partial?.updateEveryN === 'number' && partial!.updateEveryN! > 0
        ? Math.floor(partial!.updateEveryN!)
        : MEMORY_AUTO_UPDATE_EVERY_N,
    persona: Array.isArray(partial?.persona) ? partial!.persona! : [],
    characters: Array.isArray(partial?.characters) ? partial!.characters! : [],
    links: Array.isArray(partial?.links) ? partial!.links! : [],
    places: Array.isArray(partial?.places) ? partial!.places! : [],
    factions: Array.isArray(partial?.factions) ? partial!.factions! : [],
  };
}

function normalizeItemList(raw: any): SimulationMemoryItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SimulationMemoryItem[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const item = emptyMemoryItem({
      id: r.id ? String(r.id) : undefined,
      name: String(r.name ?? ''),
      summary: String(r.summary ?? r.description ?? ''),
      userEdited: r.userEdited === true,
      key: r.key ? String(r.key) : undefined,
      from: r.from ? String(r.from) : undefined,
      to: r.to ? String(r.to) : undefined,
      characterCategory: r.characterCategory,
      isPlayerPersona: r.isPlayerPersona === true,
      linkSubsection: r.linkSubsection,
      kind: r.kind ?? r.type,
      members: r.members ?? r.membres ?? r.membre,
      aliases: r.aliases ?? r.alias,
      age: r.age,
      physique: r.physique ?? r.physicalDescription ?? r.descriptionPhysique,
      personality: r.personality ?? r.personnalite,
      extraInfo: r.extraInfo ?? r.infosComplementaires ?? r.notes,
      // Anciens champs : migrés par emptyMemoryItem vers « Informations complémentaires »
      ...({ coreTraits: r.coreTraits, notThis: r.notThis } as Record<string, unknown>),
      sampleLines: r.sampleLines,
      spokenLanguage: r.spokenLanguage ?? r.langueParlee,
      nationality: r.nationality ?? r.nationalite ?? r.origines,
      status: r.status ?? r.statut,
      resurrection: r.resurrection === true || String(r.resurrection ?? '').toLowerCase() === 'true' || String(r.resurrection ?? '').toLowerCase() === 'oui' ? true : undefined,
      location: r.location ?? r.emplacement ?? r.place,
      participants: r.participants,
      time: r.time ?? r.temps ?? r.when,
      owner: r.owner ?? r.proprietaire,
      origin: r.origin ?? r.origine,
      interlocutors: r.interlocutors ?? r.interlocuteurs,
      dynamics: r.dynamics ?? r.dynamique,
      attitude: r.attitude,
      attachmentLevel: r.attachmentLevel ?? r.niveauAttachement ?? r.attachement,
      proposedBy: r.proposedBy ?? r.proposePar ?? r.proposed_by,
      task: r.task ?? r.tache,
      completed: r.completed === true || r.done === true || r.coche === true,
      updatedAt: r.updatedAt ? String(r.updatedAt) : undefined,
      createdAt: r.createdAt ? String(r.createdAt) : undefined,
      isNew: r.isNew === true,
      aiChangedFields: r.aiChangedFields,
      aiNew: r.aiNew === true,
      pinned: r.pinned === true,
      avatarUri: r.avatarUri ? String(r.avatarUri) : undefined,
      avatarColor: r.avatarColor ? String(r.avatarColor) : undefined,
    });
    if (!item.key || seen.has(item.key)) continue;
    seen.add(item.key);
    out.push(item);
  }
  return out;
}

/**
 * Ancien champ « Emplacement » des fiches personnage : déplacé à la fin de
 * « Informations complémentaires » sous la forme « Emplacement : … », sans perte
 * ni écrasement. Idempotent. Les évènements gardent leur emplacement.
 */
/**
 * Statut après une mise à jour automatique :
 * - passe à « mort » quand la mise à jour l'établit ;
 * - un personnage mort ne redevient « vivant » que si une résurrection est explicitement signalée ;
 * - sinon le statut précédent est conservé.
 */
export function mergeLifeStatus(prev: unknown, incoming: unknown, resurrection = false): CharacterLifeStatus {
  const p = normalizeLifeStatus(prev);
  if (incoming === undefined || incoming === null || incoming === '') return p;
  const n = normalizeLifeStatus(incoming);
  if (n === 'mort') return 'mort';
  if (p === 'mort' && !resurrection) return 'mort';
  return 'vivant';
}

export function migrateCharacterLocation(it: SimulationMemoryItem): SimulationMemoryItem {
  const loc = String(it.location ?? '').trim();
  if (!loc) return it.location === undefined ? it : { ...it, location: undefined };
  const line = `Emplacement : ${loc}`;
  const extra = String(it.extraInfo ?? '').trim();
  const already = extra.split('\n').some((l) => l.trim() === line);
  return {
    ...it,
    extraInfo: already ? extra : (extra ? `${extra}\n${line}` : line),
    location: undefined,
  };
}

export function normalizeSimulationMemory(raw: any): SimulationMemory {
  const mem = raw && typeof raw === 'object' ? raw : {};
  const entries = Array.isArray(mem.entries)
    ? mem.entries.map((e: any) => ({
        id: String(e?.id ?? newId('mem')),
        text: String(e?.text ?? ''),
        createdAt: String(e?.createdAt ?? new Date().toISOString()),
      }))
    : [];
  const base = emptySimulationMemory({
    entries,
    initialized: mem.initialized === true,
    lastUpdatedAt: mem.lastUpdatedAt ? String(mem.lastUpdatedAt) : undefined,
    messageCountAtLastUpdate:
      typeof mem.messageCountAtLastUpdate === 'number' ? mem.messageCountAtLastUpdate : 0,
    updateEveryN:
      typeof mem.updateEveryN === 'number' && mem.updateEveryN > 0
        ? Math.floor(mem.updateEveryN)
        : MEMORY_AUTO_UPDATE_EVERY_N,
    persona: normalizeItemList(mem.persona),
    characters: normalizeItemList(mem.characters),
    links: normalizeItemList(mem.links),
    places: normalizeItemList(mem.places),
    factions: normalizeItemList(mem.factions),
  });
  base.characters = base.characters.map(migrateCharacterLocation);
  base.persona = base.persona.map(migrateCharacterLocation);

  // Si des sections existent déjà (données cloud), considérer comme initialisé
  if (
    !base.initialized &&
    (
      base.persona.length > 0 ||
      base.characters.length > 0 ||
      base.links.length > 0 ||
      base.places.length > 0 ||
      base.factions.length > 0
    )
  ) {
    base.initialized = true;
  }
  return base;
}

/**
 * Fusionne `incoming` dans `existing` :
 * - même `key` + `userEdited` → on garde l'entrée manuelle intacte
 * - même `key` sans edit → on met à jour résumé / from / to
 * - nouvelle clé → on ajoute
 * Déduplique aussi l'incoming sur sa propre clé.
 */
/** Champs suivis pour le détail du 🔴 (libellés affichés dans la page Mémoire). */
export const MEMORY_TRACKED_FIELDS: Record<string, string> = {
  name: 'Nom', aliases: 'Autres noms', summary: 'Résumé / notes', characterCategory: 'Type', linkSubsection: 'Type', kind: 'Type',
  age: 'Âge', physique: 'Description physique', personality: 'Personnalité', extraInfo: 'Informations complémentaires',
  nationality: 'Nationalité et origines', spokenLanguage: 'Langue parlée', status: 'Statut', location: 'Emplacement',
  participants: 'Participants', time: 'Temps', owner: 'Propriétaire', origin: 'Origine', interlocutors: 'Interlocuteurs',
  from: 'Relation', to: 'Relation', dynamics: 'Dynamique', attitude: 'Attitude', attachmentLevel: 'Attachement',
  proposedBy: 'Proposé par', task: 'Tâche', completed: 'Fait / à faire',
};

function normalizeAiFields(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = [...new Set(v.map(String).filter((k) => k in MEMORY_TRACKED_FIELDS))];
  return out.length ? out : undefined;
}

const fieldValue = (v: unknown) => (v === undefined || v === null || v === false ? '' : String(v).trim());

/** Champs suivis qui diffèrent entre deux versions d'une fiche. */
export function changedMemoryFields(prev: Partial<SimulationMemoryItem>, next: Partial<SimulationMemoryItem>): string[] {
  const val = (it: any, k: string) => (k === 'status' ? normalizeLifeStatus(it.status) : fieldValue(it[k]));
  return Object.keys(MEMORY_TRACKED_FIELDS).filter((k) => val(prev, k) !== val(next, k));
}

/**
 * Marque une fiche changée par l'IA : 🔴 + champs touchés, cumulés tant que la fiche
 * n'a pas été consultée. Sans changement réel, l'état du 🔴 reste celui d'avant.
 */
export function withAiTracking<T extends SimulationMemoryItem>(prev: SimulationMemoryItem, next: T): T {
  const changed = changedMemoryFields(prev, next);
  if (!changed.length) {
    return { ...next, isNew: prev.isNew === true, aiChangedFields: prev.aiChangedFields, aiNew: prev.aiNew };
  }
  const before = prev.isNew ? (prev.aiChangedFields ?? []) : [];
  return { ...next, isNew: true, aiChangedFields: [...new Set([...before, ...changed])], aiNew: prev.isNew ? prev.aiNew : undefined };
}

/** Même marquage pour un changement ponctuel (balise de l'IA, détection) sur des champs connus. */
export function markAiFields<T extends { isNew?: boolean; aiChangedFields?: string[]; aiNew?: boolean }>(item: T, fields: string[]): T {
  const before = item.isNew ? (item.aiChangedFields ?? []) : [];
  return { ...item, isNew: true, aiChangedFields: [...new Set([...before, ...fields])], ...(item.isNew ? {} : { aiNew: undefined }) };
}

export function mergeMemoryItems(
  existing: SimulationMemoryItem[],
  incoming: SimulationMemoryItem[],
): SimulationMemoryItem[] {
  const map = new Map<string, SimulationMemoryItem>();
  for (const e of existing) {
    if (!e.key) continue;
    map.set(e.key, e);
  }
  const seenIncoming = new Set<string>();
  for (const raw of incoming) {
    const item = emptyMemoryItem(raw);
    if (!item.key || seenIncoming.has(item.key)) continue;
    seenIncoming.add(item.key);
    const prev = map.get(item.key);
    if (!prev) {
      // Ajout manuel (userEdited) : pas de badge ; ajout IA / seed → nouveauté
      map.set(item.key, {
        ...item,
        createdAt: item.createdAt ?? new Date().toISOString(),
        userEdited: item.userEdited === true,
        isNew: item.userEdited === true ? false : true,
        ...(item.userEdited === true ? {} : { aiNew: true }),
      });
      continue;
    }
    if (prev.userEdited) {
      // Préserve fiche manuelle ; enrichit seulement les champs vides
      map.set(item.key, withAiTracking(prev, {
        ...prev,
        from: prev.from || item.from,
        to: prev.to || item.to,
        characterCategory: prev.characterCategory ?? item.characterCategory,
        linkSubsection: prev.linkSubsection ?? item.linkSubsection,
        kind: prev.kind ?? item.kind,
        members: prev.members?.length ? prev.members : item.members,
        isPlayerPersona: prev.isPlayerPersona || item.isPlayerPersona,
        aliases: prev.aliases || item.aliases,
        age: prev.age || item.age,
        physique: prev.physique || item.physique,
        personality: prev.personality || item.personality,
        extraInfo: prev.extraInfo || item.extraInfo,
        location: prev.location || item.location,
        nationality: prev.nationality || item.nationality,
        status: prev.status ?? item.status,
        participants: prev.participants || item.participants,
        time: prev.time || item.time,
        owner: prev.owner || item.owner,
        origin: prev.origin || item.origin,
        interlocutors: prev.interlocutors || item.interlocutors,
        dynamics: prev.dynamics || item.dynamics,
        attitude: prev.attitude || item.attitude,
        attachmentLevel: prev.attachmentLevel || item.attachmentLevel,
        proposedBy: prev.proposedBy || item.proposedBy,
        task: prev.task || item.task,
        completed: prev.completed === true ? true : item.completed === true,
        pinned: prev.pinned === true,
        avatarUri: prev.avatarUri || item.avatarUri,
        avatarColor: prev.avatarColor || item.avatarColor,
        updatedAt: prev.updatedAt,
        isNew: prev.isNew === true,
      }));
      continue;
    }
    map.set(item.key, withAiTracking(prev, {
      ...prev,
      name: item.name.trim() || prev.name,
      summary: item.summary.trim() || prev.summary,
      from: item.from ?? prev.from,
      to: item.to ?? prev.to,
      characterCategory: item.characterCategory ?? prev.characterCategory,
      linkSubsection: item.linkSubsection ?? prev.linkSubsection,
      kind: item.kind ?? prev.kind,
      members: normalizeFactionMembers([...(prev.members ?? []), ...(item.members ?? [])]),
      isPlayerPersona: prev.isPlayerPersona || item.isPlayerPersona,
      aliases: normalizeAliases([...aliasList(prev), ...aliasList(item)], item.name.trim() || prev.name),
      age: item.age || prev.age,
      physique: item.physique || prev.physique,
      personality: item.personality || prev.personality,
      extraInfo: item.extraInfo || prev.extraInfo,
      location: item.location || prev.location,
      nationality: item.nationality || prev.nationality,
      status: mergeLifeStatus(prev.status, item.status, item.resurrection === true),
      participants: item.participants || prev.participants,
      time: item.time || prev.time,
      owner: item.owner || prev.owner,
      origin: item.origin || prev.origin,
      interlocutors: item.interlocutors || prev.interlocutors,
      dynamics: item.dynamics || prev.dynamics,
      attitude: item.attitude || prev.attitude,
      attachmentLevel: mergeAttachmentLevel(prev.attachmentLevel, item.attachmentLevel),
      proposedBy: item.proposedBy || prev.proposedBy,
      task: item.task || prev.task,
      completed: item.completed === true || prev.completed === true,
      pinned: prev.pinned === true,
      avatarUri: prev.avatarUri || item.avatarUri,
      avatarColor: prev.avatarColor || item.avatarColor,
      userEdited: false,
      updatedAt: new Date().toISOString(),
      isNew: true,
    }));
  }
  return ensureSinglePrincipal(Array.from(map.values()));
}

/**
 * Garantit au plus un Principal, et jamais le persona joueur.
 * Si plusieurs / invalides → le premier PNJ non-persona en Principal, le reste en secondaires.
 */
export function ensureSinglePrincipal(items: SimulationMemoryItem[]): SimulationMemoryItem[] {
  const principals = items.filter(
    (it) => it.characterCategory === 'principal' && !it.isPlayerPersona,
  );
  let keepId: string | null = principals[0]?.id ?? null;
  return items.map((it) => {
    if (it.isPlayerPersona && it.characterCategory === 'principal') {
      return { ...it, characterCategory: 'secondaires' as MemoryCharacterCategory };
    }
    if (it.characterCategory === 'principal') {
      if (keepId && it.id === keepId) return it;
      if (!keepId) {
        keepId = it.id;
        return it;
      }
      return { ...it, characterCategory: 'secondaires' as MemoryCharacterCategory };
    }
    return it;
  });
}

/** Choisit le PNJ le plus mentionné dans l'historique comme Principal (hors persona). */
export function pickPrincipalByMentions(
  characters: SimulationMemoryItem[],
  messages: { content: string }[],
): SimulationMemoryItem[] {
  const corpus = messages.map((m) => m.content || '').join('\n').toLowerCase();
  const candidates = characters.filter((c) => !c.isPlayerPersona);
  if (!candidates.length) return ensureSinglePrincipal(characters);

  // Respecte un Principal déjà userEdited
  const locked = characters.find(
    (c) => c.characterCategory === 'principal' && c.userEdited && !c.isPlayerPersona,
  );
  if (locked) return ensureSinglePrincipal(characters);

  let best = candidates[0];
  let bestScore = -1;
  for (const c of candidates) {
    const name = c.name.trim();
    if (name.length < 2) continue;
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    const score = (corpus.match(re) || []).length;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return ensureSinglePrincipal(
    characters.map((c) => {
      if (c.isPlayerPersona) {
        return { ...c, characterCategory: (c.characterCategory === 'principal' ? 'secondaires' : c.characterCategory) as MemoryCharacterCategory };
      }
      if (c.id === best.id) return { ...c, characterCategory: 'principal' as MemoryCharacterCategory };
      if (c.characterCategory === 'principal' && !c.userEdited) {
        return { ...c, characterCategory: 'secondaires' as MemoryCharacterCategory };
      }
      return c;
    }),
  );
}

/** Extrait les cibles [[wikilink]] / [[cible|alias]] d’un texte. */
export function extractWikilinkTargets(text: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
  let m: RegExpExecArray | null;
  const src = String(text ?? '');
  while ((m = re.exec(src))) {
    const target = (m[1] || '').trim();
    if (target) out.push(target);
  }
  return out;
}

/** true si au moins un message contient des [[wikilinks]]. */
export function messagesHaveWikilinks(
  ...texts: (string | undefined | null)[]
): boolean {
  return texts.some((t) => !!t && /\[\[[^\]]+\]\]/.test(t));
}

/** Mots évoquant un objet gagné / perdu (module Inventaire). */
export const INVENTORY_KEYWORDS = /\b(ramass|obtien|obtenu|re[çc]oi[st]?|re[çc]u|achet|prend[sz]?|pris|empoch|r[ée]cup[èée]r|trouv|offr|donn[ée]|perd|perdu|vol[ée]|consomm|mang[ée]|bu|jet[ée]|range|sac|poche|inventaire)/i;
/** Mots évoquant un SMS / le téléphone (module Messages). */
export const MESSAGE_KEYWORDS = /\b(sms|texto|message|t[ée]l[ée]phone|portable|vibre|notification|[ée]crit|num[ée]ro)/i;

/**
 * Faut-il lancer une passe mémoire automatique après ce tour ?
 * Chaque passe est un appel IA complet (≈ 9 000 tokens) : on regroupe les
 * tours au lieu d'en lancer une presque à chaque échange. La passe lit tous
 * les messages depuis la précédente, donc regrouper ne perd aucun fait.
 *  - immédiate : un numéro de téléphone est échangé (le téléphone doit suivre) ;
 *  - après ≥ 2 échanges : un objet ou un message semble avoir changé ;
 *  - après ≥ 3 échanges : nouveaux [[noms]], ou un contact peut écrire ;
 *  - sinon après 6 échanges (12 messages du récit), pour garder la mémoire à jour.
 * Évènements de scène (lot MJ-5) : une mort ou un nouveau locuteur → passe dès le
 * tour ; une commande appliquée (joueuse ou IA) → dès 2 messages du récit.
 * freshStory = messages du récit depuis la dernière passe (sans indicateurs ni
 * marqueurs de temps) ; à défaut, la différence de compteurs.
 */
export function decideAutoMemoryPass(opts: {
  memory: Pick<SimulationMemory, 'initialized'> & { messageCountAtLastUpdate?: number };
  messageCount: number;
  lastUser?: string;
  lastAssistant?: string;
  features: { inventory?: boolean; messages?: boolean; skills?: boolean; needs?: boolean };
  pendingNumberCount?: number;
  random?: () => number;
  freshStory?: number;
  sceneEvent?: 'death' | 'newSpeaker' | 'command' | null;
  /** Première réponse de l'IA d'un RP neuf ou réinitialisé (cf. isFirstAiReply). */
  firstAiReply?: boolean;
}): { run: boolean; reason: string; mode?: 'initial' | 'refresh' } {
  if (!opts.memory.initialized) {
    // Nouveau RP / RP réinitialisé : la mémoire se génère d'elle-même après la 1re réponse de l'IA.
    if (opts.firstAiReply) return { run: true, reason: 'première réponse de l’IA', mode: 'initial' };
    return { run: false, reason: 'mémoire non initialisée' };
  }
  const last = Math.min(opts.memory.messageCountAtLastUpdate ?? 0, opts.messageCount);
  const fresh = typeof opts.freshStory === 'number' ? opts.freshStory : opts.messageCount - last;
  if (opts.sceneEvent === 'death' && fresh >= 1) return { run: true, reason: 'mort dans la scène' };
  if (opts.sceneEvent === 'newSpeaker' && fresh >= 1) return { run: true, reason: 'nouveau personnage' };
  if (opts.sceneEvent === 'command' && fresh >= 2) return { run: true, reason: 'commande de scène' };
  const turn = `${opts.lastUser ?? ''}\n${opts.lastAssistant ?? ''}`;
  const f = opts.features;
  if (f.messages && /\b\d{3}[-‐–]\d{3}\b/.test(turn)) return { run: true, reason: 'numéro échangé' };
  if (fresh >= 4 && ((f.inventory && INVENTORY_KEYWORDS.test(turn)) || (f.messages && MESSAGE_KEYWORDS.test(turn)))) {
    return { run: true, reason: 'objet ou message' };
  }
  const pendingChance = !!f.messages && (opts.pendingNumberCount ?? 0) > 0 && (opts.random ?? Math.random)() < 0.25;
  if (fresh >= 6 && (messagesHaveWikilinks(opts.lastUser, opts.lastAssistant) || pendingChance)) {
    return { run: true, reason: pendingChance ? 'contact' : 'nouveaux noms' };
  }
  if (fresh >= 12) return { run: true, reason: 'mise à jour régulière' };
  return { run: false, reason: 'regroupé avec un prochain tour' };
}

/**
 * Vrai si la réponse IA qui vient d'arriver est la première de la conversation :
 * aucun message assistant avant elle, hormis le message d'intro (welcomeMessage)
 * écrit par l'utilisatrice et posé en tête de conversation.
 */
export function isFirstAiReply(
  priorStory: { role?: string; content?: unknown }[],
  welcomeMessage?: string | null,
): boolean {
  const welcome = String(welcomeMessage ?? '').trim();
  const assistants = priorStory.filter((m) => m?.role === 'assistant');
  if (assistants.length === 0) return true;
  if (assistants.length === 1 && welcome && priorStory[0]?.role === 'assistant'
    && String(priorStory[0]?.content ?? '').trim() === welcome) return true;
  return false;
}

/**
 * Déclencheur MAJ mémoire (t227u) : dès qu’un message joueur ou IA
 * contient des [[noms]] — plus tous les N messages.
 * Conservé pour compat : `shouldAutoUpdateMemory` délègue ici si on passe des textes.
 */
export function shouldAutoUpdateMemory(
  memory: SimulationMemory,
  messageCount: number,
  recentTexts?: (string | undefined | null)[],
): boolean {
  if (!memory.initialized) return false;
  if (recentTexts && recentTexts.length > 0) {
    return messagesHaveWikilinks(...recentTexts);
  }
  // Legacy fallback (sans textes) : ancien seuil N — désactivé en pratique
  // (les appelants passent les textes). Garde-fou : ne jamais auto-MAJ.
  void messageCount;
  void MEMORY_AUTO_UPDATE_EVERY_N;
  return false;
}

/** Résumé injecté dans le prompt (sous les Règles). */

/** Compte les entrées épinglées toutes sections confondues. */
export function countPinnedMemory(memory: SimulationMemory): number {
  return (
    memory.persona.filter((it) => it.pinned).length +
    memory.characters.filter((it) => it.pinned).length +
    memory.links.filter((it) => it.pinned).length +
    memory.places.filter((it) => it.pinned).length +
    memory.factions.filter((it) => it.pinned).length
  );
}

/** Liste plate des entrées épinglées (pour bandeau chat / tri). */
export function listPinnedMemoryItems(
  memory: SimulationMemory,
): { section: MemorySectionId; item: SimulationMemoryItem }[] {
  const out: { section: MemorySectionId; item: SimulationMemoryItem }[] = [];
  for (const section of ['persona', 'characters', 'links', 'places', 'factions'] as MemorySectionId[]) {
    for (const item of memory[section]) {
      if (item.pinned) out.push({ section, item });
    }
  }
  return out;
}

/** Épingle / désépingle une fiche (max MEMORY_PIN_MAX). Renvoie null si quota atteint. */
export function toggleMemoryPin(
  memory: SimulationMemory,
  section: MemorySectionId,
  itemId: string,
): SimulationMemory | null {
  const target = memory[section].find((it) => it.id === itemId);
  if (!target) return memory;
  if (!target.pinned && countPinnedMemory(memory) >= MEMORY_PIN_MAX) return null;
  const list = memory[section].map((it) =>
    it.id === itemId ? { ...it, pinned: !it.pinned, userEdited: true } : it,
  );
  return emptySimulationMemory({ ...memory, [section]: list });
}

/** Retire le badge nouveauté après consultation d'une fiche. */
export function markMemoryItemSeen(
  memory: SimulationMemory,
  section: MemorySectionId,
  itemId: string,
): SimulationMemory {
  const list = memory[section].map((it) =>
    it.id === itemId && (it.isNew || it.aiChangedFields || it.aiNew)
      ? { ...it, isNew: false, aiChangedFields: undefined, aiNew: undefined }
      : it,
  );
  return emptySimulationMemory({ ...memory, [section]: list });
}

/** true s'il reste au moins une nouveauté non consultée. */
export function memoryHasUnseen(memory: SimulationMemory | undefined | null): boolean {
  if (!memory) return false;
  return (
    memory.persona.some((it) => it.isNew) ||
    memory.characters.some((it) => it.isNew) ||
    memory.links.some((it) => it.isNew) ||
    memory.places.some((it) => it.isNew) ||
    memory.factions.some((it) => it.isNew)
  );
}

/** Noms cités au maximum quand une section déborde. */
export const MEMORY_OVERFLOW_MAX_NAMES = 60;
const CATEGORY_ORDER: Record<string, number> = { principal: 0, secondaires: 1, enjeux: 2, anecdotiques: 3 };

/**
 * Ordre stable de la mémoire dans le prompt : épinglées d'abord, puis par catégorie
 * de personnage (principal → anecdotiques), sinon l'ordre de la mémoire. Ne dépend
 * pas de la scène : la partie stable du prompt reste identique d'un tour à l'autre.
 */
export function orderMemoryForPrompt<T extends { pinned?: boolean; characterCategory?: string }>(items: T[]): T[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) =>
      Number(b.it.pinned === true) - Number(a.it.pinned === true)
      || (CATEGORY_ORDER[a.it.characterCategory ?? ''] ?? 4) - (CATEGORY_ORDER[b.it.characterCategory ?? ''] ?? 4)
      || a.i - b.i)
    .map((x) => x.it);
}

export function formatMemoryForPrompt(memory: SimulationMemory, maxPerSection = 24, rules: RuleRender = defaultRules): string {
  if (!memory.initialized) return '';
  const blocks: string[] = [];
  const pushSection = (title: string, rawItems: SimulationMemoryItem[]) => {
    if (!rawItems.length) return;
    const items = orderMemoryForPrompt(rawItems);
    const lines = items.slice(0, maxPerSection).map((it) => {
      const bits: string[] = [];
      const sub = it.linkSubsection ?? 'rapports';
      if (title === 'Persona') {
        if (it.summary) bits.push(it.summary);
      } else if (title === 'Personnages') {
        if (it.aliases) bits.push(`aussi appelé: ${it.aliases}`);
        if (it.age) bits.push(`âge: ${it.age}`);
        if (it.physique) bits.push(`physique: ${it.physique}`);
        if (it.personality) bits.push(`personnalité: ${it.personality}`);
        if (it.extraInfo) bits.push(`infos: ${it.extraInfo}`);
        if (it.spokenLanguage) bits.push(`langue parlée: ${it.spokenLanguage}`);
        if (it.nationality) bits.push(`nationalité et origines: ${it.nationality}`);
        bits.push(`statut: ${normalizeLifeStatus(it.status)}`);
        if (it.sampleLines?.length) bits.push(`répliques: ${it.sampleLines.join(' ; ')}`);
        if (it.summary) bits.push(it.summary);
      } else if (title === 'Liens' && sub === 'evenements') {
        if (it.participants) bits.push(`participants: ${it.participants}`);
        if (it.summary) bits.push(it.summary);
        if (it.time) bits.push(`temps: ${it.time}`);
        if (it.location) bits.push(`emplacement: ${it.location}`);
      } else if (title === 'Liens' && sub === 'objets') {
        if (it.owner) bits.push(`propriétaire: ${it.owner}`);
        if (it.summary) bits.push(it.summary);
        if (it.origin) bits.push(`origine: ${it.origin}`);
      } else if (title === 'Liens' && sub === 'rapports') {
        if (it.interlocutors) bits.push(`interlocuteurs: ${it.interlocutors}`);
        else if (it.from || it.to) bits.push([it.from, it.to].filter(Boolean).join(' → '));
        if (it.dynamics) bits.push(`dynamique: ${it.dynamics}`);
        if (it.attitude) bits.push(`attitude: ${it.attitude}`);
        if (it.attachmentLevel) {
          const n = parseAttachmentLevel(it.attachmentLevel);
          bits.push(n === null ? `attachement: ${it.attachmentLevel}` : `attachement: ${n > 0 ? '+' : ''}${n}/10 (${attachmentLabel(n)})`);
        }
        if (it.summary) bits.push(it.summary);
      } else if (title === 'Liens' && sub === 'accords') {
        bits.push(it.completed ? '✓ fait' : '○ en cours');
        if (it.proposedBy) bits.push(`proposé par: ${it.proposedBy}`);
        if (it.participants) bits.push(`participants: ${it.participants}`);
        if (it.summary) bits.push(it.summary);
      } else {
        if (it.from || it.to) bits.push([it.from, it.to].filter(Boolean).join(' → '));
        if (title === 'Factions' && it.members?.length) bits.push(`membres: ${it.members.join(', ')}`);
        if (it.summary) bits.push(it.summary);
      }
      const kind =
        title === 'Liens' && it.linkSubsection
          ? ` [${MEMORY_LINK_SUBSECTION_META[it.linkSubsection]?.label ?? it.linkSubsection}]`
          : title === 'Factions' && it.kind
            ? ` [${MEMORY_FACTION_KIND_LABELS[it.kind] ?? it.kind}]`
            : '';
      const label = it.name;
      return `- ${label}${kind}: ${bits.filter(Boolean).join(' · ') || '—'}`;
    });
    const rest = items.slice(maxPerSection).map((it) => it.name).filter(Boolean);
    if (rest.length) {
      const shown = rest.slice(0, MEMORY_OVERFLOW_MAX_NAMES).join(', ') + (rest.length > MEMORY_OVERFLOW_MAX_NAMES ? ', …' : '');
      lines.push(rules('memoryOverflow', { section: title, noms: shown }));
    }
    blocks.push(`#### ${title}\n${lines.join('\n')}`);
  };
  pushSection('Persona', memory.persona);
  pushSection('Personnages', memory.characters.filter((c) => !c.isPlayerPersona));
  pushSection('Liens', memory.links);
  pushSection('Map', memory.places);
  pushSection('Factions', memory.factions);
  if (!blocks.length && memory.entries.length) {
    blocks.push(
      '#### Notes libres\n' +
        memory.entries
          .slice(-12)
          .map((e) => `- ${e.text}`)
          .join('\n'),
    );
  }
  if (!blocks.length) return '';
  return [
    rules('memoryHeader'),
    ...blocks,
  ].map((s) => s.trim()).filter(Boolean).join('\n');
}

/** Résout un [[cible]] vers une entrée mémoire (prépare le clic futur). */
export function resolveMemoryWikilink(
  memory: SimulationMemory | undefined | null,
  target: string,
): { section: MemorySectionId; item: SimulationMemoryItem } | null {
  if (!memory) return null;
  const key = normalizeMemoryKey(target);
  if (!key) return null;
  const sections: MemorySectionId[] = ['persona', 'characters', 'links', 'places', 'factions'];
  for (const section of sections) {
    const item = memory[section].find(
      (it) => it.key === key || normalizeMemoryKey(it.name) === key,
    );
    if (item) return { section, item };
  }
  // Alias (après les noms : un nom exact l'emporte toujours)
  for (const section of sections) {
    const item = memory[section].find((it) => aliasList(it).some((a) => normalizeMemoryKey(a) === key));
    if (item) return { section, item };
  }
  return null;
}

export const MEMORY_PLACE_KINDS = ['pays', 'villes', 'zones', 'lieux'] as const;
export const MEMORY_PLACE_KIND_LABELS: Record<string, string> = { pays: 'Pays', villes: 'Villes', zones: 'Zones', lieux: 'Lieux' };
export function normalizeKind(raw: unknown, keys: readonly string[], fallback: string): string {
  const v = String(raw ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!v) return fallback;
  const hit = keys.find((k) => v === k || v.startsWith(k.replace(/s$/, '')));
  return hit ?? fallback;
}

/** Synonymes (FR/EN, singulier/pluriel) reconnus pour le type d'un lieu de la Map. */
const PLACE_KIND_SYNONYMS: Record<string, readonly string[]> = {
  pays: ['pays', 'country', 'countries', 'nation', 'nations', 'royaume', 'royaumes', 'kingdom', 'empire', 'empires', 'etat', 'etats', 'state', 'continent', 'continents', 'monde', 'mondes', 'world', 'planete', 'planetes', 'planet'],
  villes: ['ville', 'villes', 'city', 'cities', 'town', 'towns', 'village', 'villages', 'cite', 'cites', 'capitale', 'capitales', 'metropole', 'bourg', 'hameau'],
  zones: ['zone', 'zones', 'area', 'areas', 'quartier', 'quartiers', 'district', 'districts', 'region', 'regions', 'province', 'provinces', 'territoire', 'territoires', 'foret', 'forets', 'forest', 'desert', 'montagne', 'montagnes', 'banlieue', 'secteur', 'secteurs', 'comte', 'contree', 'neighborhood', 'neighbourhood'],
  lieux: ['lieu', 'lieux', 'place', 'places', 'location', 'batiment', 'batiments', 'building', 'piece', 'pieces', 'room', 'endroit', 'endroits', 'site', 'maison', 'immeuble'],
};

/** Type d'un lieu (pays / villes / zones / lieux) : accepte synonymes, accents,
 *  majuscules, singulier/pluriel. Renvoie undefined si la valeur est vide ou
 *  inconnue, pour que l'appelant garde le type actuel au lieu de forcer « lieux ». */
export function normalizePlaceKind(raw: unknown): (typeof MEMORY_PLACE_KINDS)[number] | undefined {
  const v = String(raw ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (!v) return undefined;
  for (const k of MEMORY_PLACE_KINDS) if (v === k) return k;
  const words = v.split(/[^a-z]+/).filter(Boolean);
  for (const k of MEMORY_PLACE_KINDS) {
    if (words.some((w) => PLACE_KIND_SYNONYMS[k].includes(w))) return k;
  }
  return undefined;
}

export const MEMORY_FACTION_KINDS = ['populations', 'institutions', 'teams', 'lignees'] as const;
export const MEMORY_FACTION_KIND_LABELS: Record<string, string> = { populations: 'Populations', institutions: 'Institutions', teams: 'Équipes / Teams', lignees: 'Lignées' };

/** Synonymes (sans accents, minuscules) → type de faction. */
const FACTION_KIND_SYNONYMS: [RegExp, (typeof MEMORY_FACTION_KINDS)[number]][] = [
  [/^(team|equipe|escouade|groupe|bande|gang|crew|guilde|ligue|squad|unite|brigade|commando|super ?heros)/, 'teams'],
  [/^(institution|organisation|organization|entreprise|societe|compagnie|corporation|firme|gouvernement|etat|agence|armee|police|eglise|ordre|administration|parti|conseil|ministere|universite|ecole)/, 'institutions'],
  [/^(lignee|famille|clan|dynastie|maison|lignage|tribu)/, 'lignees'],
  [/^(population|peuple|nation|ethnie|espece|race|communaute|civil|habitant)/, 'populations'],
];

/** Type de faction : clé exacte, singulier ou synonyme courant (FR/EN) ; sinon fallback. */
export function normalizeFactionKind(raw: unknown, fallback: string = 'populations'): string {
  const v = String(raw ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!v) return fallback;
  const exact = MEMORY_FACTION_KINDS.find((k) => v === k || v === k.replace(/s$/, ''));
  if (exact) return exact;
  for (const [re, k] of FACTION_KIND_SYNONYMS) if (re.test(v)) return k;
  return fallback;
}

/** Membres d'une faction : tableau ou texte séparé par virgules / retours ; trim, sans doublon (accents/casse), max 50. */
export function normalizeFactionMembers(raw: unknown): string[] | undefined {
  const list: unknown[] = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,;\n]/) : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of list) {
    const name = String(typeof r === 'object' && r ? ((r as any).name ?? '') : (r ?? '')).replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const k = normalizeMemoryKey(name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(name);
    if (out.length >= 50) break;
  }
  return out.length ? out : undefined;
}

/** Ajoute ou retire un membre (comparaison sans accents/casse). */
export function toggleFactionMember(members: string[] | undefined, name: string): string[] {
  const k = normalizeMemoryKey(name);
  const cur = normalizeFactionMembers(members) ?? [];
  if (!k) return cur;
  return cur.some((m) => normalizeMemoryKey(m) === k)
    ? cur.filter((m) => normalizeMemoryKey(m) !== k)
    : [...cur, name.trim()];
}
