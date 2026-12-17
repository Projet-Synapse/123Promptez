// sceneCommands — commandes de scène (lot MJ-3) : « /lieu Le hall », « /mort Murphy »…
//
// La joueuse les tape dans le champ de message (ou les choisit dans le bouton
// « Scène ») ; l'application les exécute SANS appel à l'IA, les inscrit au journal
// (services/sceneChanges.ts) et affiche un indicateur avec bouton Annuler.
// Une commande dont le module est désactivé est refusée avec un message clair.
// Les noms se tapent avec ou sans accents (/étape = /etape).
//
// Module pur.

import { diffSim, makeChange, type SceneChange, type SceneChangeSource, type SlicePath } from '@/services/sceneChanges';
import { markAiFields, normalizeLifeStatus, normalizeMemoryKey } from '@/types/simulationMemory';
import {
  applySkillGains, emptyContactItem, emptyFeatureContent, emptyFeatureMessageItem, emptySkillItem, mergeInventoryItems,
  mergeKnownNumbers, mergeLifeStages, normalizePhone, removeInventoryItems, SKILL_MAX_LEVEL,
} from '@/types/simulationFeatureContent';
import { applyNeedDeltas, decayNeeds, emptyNeeds, NEED_KEYS, NEED_META, type NeedKey } from '@/types/simulationNeeds';
import { advanceClock, defaultClock, formatClockFr, normalizeClock, parseClock, parseTimeMarker } from '@/types/simulationClock';

export type SceneModule = 'inventory' | 'messages' | 'skills' | 'needs';

export type SceneCommandName =
  | 'temps' | 'lieu' | 'entre' | 'sort' | 'mort' | 'vivant'
  | 'objet' | 'message' | 'contact' | 'numero'
  | 'competence' | 'niveau' | 'etape' | 'besoin' | 'objectif';

export interface SceneCommandDef {
  name: SceneCommandName;
  /** Forme à insérer dans le champ (bouton Scène) */
  insert: string;
  usage: string;
  description: string;
  group: 'Scène' | 'Personnages' | 'Inventaire' | 'Téléphone' | 'Compétences' | 'Besoins' | 'Objectifs';
  module?: SceneModule;
}

export const SCENE_COMMANDS: SceneCommandDef[] = [
  { name: 'temps', insert: '/temps +', usage: '/temps +2h · /temps +1j · /temps =2026-03-15 08:00', description: 'Fait passer le temps (ou fixe la date et l’heure)', group: 'Scène' },
  { name: 'lieu', insert: '/lieu ', usage: '/lieu <lieu>', description: 'Change le lieu de la scène', group: 'Scène' },
  { name: 'entre', insert: '/entre ', usage: '/entre <nom>[, <nom>]', description: 'Un ou plusieurs personnages entrent dans la scène', group: 'Personnages' },
  { name: 'sort', insert: '/sort ', usage: '/sort <nom>[, <nom>]', description: 'Un ou plusieurs personnages quittent la scène', group: 'Personnages' },
  { name: 'mort', insert: '/mort ', usage: '/mort <nom>', description: 'Marque un personnage comme mort', group: 'Personnages' },
  { name: 'vivant', insert: '/vivant ', usage: '/vivant <nom> résurrection', description: 'Ramène un personnage à la vie (le mot « résurrection » est obligatoire)', group: 'Personnages' },
  { name: 'objet', insert: '/objet +', usage: '/objet +<objet> [x2] · /objet -<objet>', description: 'Ajoute ou retire un objet de l’inventaire', group: 'Inventaire', module: 'inventory' },
  { name: 'message', insert: '/message ', usage: '/message <contact> : <texte>', description: 'Un contact envoie un message au téléphone', group: 'Téléphone', module: 'messages' },
  { name: 'contact', insert: '/contact ', usage: '/contact <nom> [123-456]', description: 'Ajoute un contact (et son numéro)', group: 'Téléphone', module: 'messages' },
  { name: 'numero', insert: '/numero ', usage: '/numero <nom>', description: 'Ton persona donne son numéro à quelqu’un', group: 'Téléphone', module: 'messages' },
  { name: 'competence', insert: '/competence ', usage: '/competence <compétence> +<xp>', description: 'Donne de l’expérience à une compétence', group: 'Compétences', module: 'skills' },
  { name: 'niveau', insert: '/niveau ', usage: '/niveau <compétence> <0-10>', description: 'Fixe le niveau d’une compétence', group: 'Compétences', module: 'skills' },
  { name: 'etape', insert: '/etape ', usage: '/etape <titre> [: description]', description: 'Ajoute une étape de vie', group: 'Compétences', module: 'skills' },
  { name: 'besoin', insert: '/besoin ', usage: '/besoin <faim|énergie|hygiène|social|loisirs|humeur> <+N|-N|=N>', description: 'Change un besoin du persona', group: 'Besoins', module: 'needs' },
  { name: 'objectif', insert: '/objectif ', usage: '/objectif <objectif>', description: 'Fixe l’objectif en cours', group: 'Objectifs' },
];

export const MODULE_LABELS: Record<SceneModule, string> = {
  inventory: 'Inventaire', messages: 'Messages', skills: 'Carnet d’acquisitions', needs: 'Besoins',
};

const fold = (s: string) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function findCommandDef(name: string): SceneCommandDef | undefined {
  const n = fold(name).replace(/^\//, '');
  return SCENE_COMMANDS.find((c) => c.name === n);
}

export interface ParsedSceneCommand { name: SceneCommandName; args: string; raw: string }

/** Une ligne « /commande arguments » connue → commande ; sinon null. */
export function parseSceneCommandLine(line: string): ParsedSceneCommand | null {
  const m = String(line ?? '').trim().match(/^\/([\p{L}-]+)(?:\s+([\s\S]*))?$/u);
  if (!m) return null;
  const def = findCommandDef(m[1]);
  if (!def) return null;
  return { name: def.name, args: (m[2] ?? '').trim(), raw: line.trim() };
}

/**
 * Sépare un message de la joueuse : les lignes de commande EN TÊTE sont des
 * commandes, le reste (s'il y en a) est le message envoyé à l'IA.
 */
export function splitCommandMessage(text: string): { commands: ParsedSceneCommand[]; rest: string } {
  const lines = String(text ?? '').split('\n');
  const commands: ParsedSceneCommand[] = [];
  let i = 0;
  for (; i < lines.length; i++) {
    if (!lines[i].trim()) { if (commands.length) continue; break; }
    const c = parseSceneCommandLine(lines[i]);
    if (!c) break;
    commands.push(c);
  }
  return { commands, rest: commands.length ? lines.slice(i).join('\n').trim() : String(text ?? '') };
}

/** Scène suivie par l'application : lieu et présents. */
export interface LiveScene {
  place?: string;
  present: string[];
  /** Sortis de la scène (/sort), jusqu'à ce qu'ils reviennent (/entre) — cohérence des réponses */
  left?: string[];
}

export const LIVE_SCENE_MAX_PRESENT = 12;

export function normalizeLiveScene(raw: any): LiveScene | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const place = String(raw.place ?? '').trim() || undefined;
  const present = Array.isArray(raw.present)
    ? [...new Set(raw.present.map((p: any) => String(p ?? '').trim()).filter(Boolean))].slice(0, LIVE_SCENE_MAX_PRESENT) as string[]
    : [];
  const left = Array.isArray(raw.left)
    ? [...new Set(raw.left.map((p: any) => String(p ?? '').trim()).filter(Boolean))].slice(-24) as string[]
    : [];
  if (!place && !present.length && !left.length) return undefined;
  return left.length ? { place, present, left } : { place, present };
}

export interface CommandContext {
  source: SceneChangeSource;
  messageId?: string;
  now?: string;
  features: Partial<Record<SceneModule, boolean>>;
}

export type CommandResult =
  | { ok: true; change: SceneChange; dayChanged?: { before: string; after: string } }
  | { ok: false; error: string };

const NEED_ALIASES: Record<string, NeedKey> = {
  faim: 'hunger', energie: 'energy', hygiene: 'hygiene', social: 'social', loisirs: 'fun', loisir: 'fun', humeur: 'mood',
};

function splitNames(args: string): string[] {
  return args.split(/\s*(?:,|\bet\b)\s*/).map((s) => s.trim()).filter(Boolean);
}

/** Fiche personnage (mémoire) correspondant à un nom : clé, nom complet, mot du nom ou alias. */
export function findCharacter(sim: any, name: string): any | undefined {
  const k = normalizeMemoryKey(name);
  if (!k) return undefined;
  const chars = ((sim?.memory?.characters ?? []) as any[]).filter((c) => !c.isPlayerPersona);
  const aliasesOf = (c: any) => String(c.aliases ?? '').split(',').map((a: string) => normalizeMemoryKey(a)).filter(Boolean);
  return chars.find((c) => c.key === k || normalizeMemoryKey(c.name) === k)
    ?? chars.find((c) => aliasesOf(c).includes(k))
    ?? (k.length >= 4 ? chars.filter((c) => normalizeMemoryKey(c.name).split(' ').includes(k)).length === 1
      ? chars.find((c) => normalizeMemoryKey(c.name).split(' ').includes(k)) : undefined : undefined);
}

function withChars(sim: any, fn: (c: any) => any): any {
  return { ...sim, memory: { ...(sim.memory ?? {}), characters: ((sim.memory?.characters ?? []) as any[]).map(fn) } };
}

function fc(sim: any) { return emptyFeatureContent(sim?.featureContent); }

function withFc(sim: any, patch: Record<string, unknown>): any {
  return { ...sim, featureContent: { ...(sim.featureContent ?? {}), ...patch } };
}

/**
 * Exécute une commande sur l'état donné (celui d'AVANT) : renvoie le changement
 * à enregistrer (recordChange), ou une erreur lisible. Rien n'est écrit ici.
 */
export function executeSceneCommand(sim: any, cmd: ParsedSceneCommand, ctx: CommandContext): CommandResult {
  const def = findCommandDef(cmd.name)!;
  if (def.module && !ctx.features[def.module]) {
    return { ok: false, error: `/${def.name} : module « ${MODULE_LABELS[def.module]} » désactivé dans ce roleplay` };
  }
  const a = cmd.args.trim();
  const usage = `Usage : ${def.usage}`;
  let next: any = sim;
  let paths: SlicePath[] = [];
  let label = '';
  let kind: string = cmd.name;
  let state: 'applied' | 'suggested' = 'applied';
  let dayChanged: { before: string; after: string } | undefined;
  const scene = normalizeLiveScene(sim?.liveScene) ?? { present: [] };

  switch (cmd.name) {
    case 'temps': {
      const tm = parseTimeMarker(`[TEMPS:${a}]`);
      if (!a || !tm || (!tm.minutes && !tm.absolute)) return { ok: false, error: usage };
      const before = normalizeClock(sim?.world?.clock) ?? defaultClock();
      const after = tm.absolute ?? advanceClock(before, tm.minutes!);
      next = { ...sim, world: { ...(sim.world ?? {}), clock: after } };
      paths = ['world.clock'];
      const b = parseClock(before); const af = parseClock(after);
      const mins = b && af ? (af.getTime() - b.getTime()) / 60000 : 0;
      if (ctx.features.needs && mins > 0) {
        next = withFc(next, { needs: decayNeeds(emptyNeeds(fc(sim).needs), mins) });
        paths.push('featureContent.needs');
      }
      if (before.slice(0, 10) !== after.slice(0, 10)) dayChanged = { before, after };
      label = `Temps : ${formatClockFr(after)}`;
      break;
    }
    case 'lieu': {
      if (!a) return { ok: false, error: usage };
      next = { ...sim, liveScene: { ...scene, place: a.slice(0, 120) } };
      paths = ['liveScene'];
      label = `Lieu : ${a.slice(0, 120)}`;
      break;
    }
    case 'entre':
    case 'sort': {
      const names = splitNames(a).map((n) => findCharacter(sim, n)?.name ?? n);
      if (!names.length) return { ok: false, error: usage };
      const set = scene.present.filter((p) => !names.some((n) => normalizeMemoryKey(n) === normalizeMemoryKey(p)));
      const present = cmd.name === 'entre' ? [...set, ...names].slice(-LIVE_SCENE_MAX_PRESENT) : set;
      const keep = (scene.left ?? []).filter((p) => !names.some((n) => normalizeMemoryKey(n) === normalizeMemoryKey(p)));
      const left = cmd.name === 'sort' ? [...keep, ...names].slice(-24) : keep;
      next = { ...sim, liveScene: { ...scene, present, ...(left.length ? { left } : { left: undefined }) } };
      paths = ['liveScene'];
      label = cmd.name === 'entre' ? `Entre dans la scène : ${names.join(', ')}` : `Quitte la scène : ${names.join(', ')}`;
      kind = 'presence';
      break;
    }
    case 'mort':
    case 'vivant': {
      let nameArg = a;
      if (cmd.name === 'vivant') {
        const flag = /\bresurrection\b/i;
        if (!flag.test(fold(a))) return { ok: false, error: '/vivant : ajoute le mot « résurrection » pour ramener un personnage à la vie' };
        nameArg = a.replace(/\s*(?:[-—:,]\s*)?r[ée]surrection\s*$/i, '').trim();
      }
      const c = findCharacter(sim, nameArg);
      if (!c) return { ok: false, error: `/${cmd.name} : personnage introuvable dans la mémoire (« ${nameArg} »)` };
      const target = cmd.name === 'mort' ? 'mort' : 'vivant';
      if (normalizeLifeStatus(c.status) === target) return { ok: false, error: `${c.name} est déjà ${target}` };
      next = withChars(sim, (x) => (x.id === c.id ? (ctx.source === 'command' ? { ...x, status: target } : markAiFields({ ...x, status: target }, ['status'])) : x));
      paths = ['memory.characters'];
      // Fiche modifiée à la main : l'IA ne la change jamais (proposition seulement).
      if (ctx.source !== 'command' && c.userEdited === true) state = 'suggested';
      label = cmd.name === 'mort' ? `Statut : mort — ${c.name}` : `Statut : vivant (résurrection) — ${c.name}`;
      if (state === 'suggested') label += ' — fiche modifiée à la main, non changée';
      kind = 'statut';
      break;
    }
    case 'objet': {
      const m = a.match(/^([+-])\s*(.+?)(?:\s+[x×]\s*(\d+))?$/i);
      if (!m) return { ok: false, error: usage };
      const name = m[2].trim();
      const qty = m[3] ? Math.max(1, Math.min(99, parseInt(m[3], 10))) : 1;
      if (m[1] === '+') {
        const merged = mergeInventoryItems(fc(sim).inventory, [{ name, quantity: qty }]);
        next = withFc(sim, { inventory: merged.next });
        label = `Nouvel objet dans l’inventaire : ${name}${qty > 1 ? ` ×${qty}` : ''}`;
      } else {
        const rem = removeInventoryItems(fc(sim).inventory, [name]);
        if (!rem.removed.length) return { ok: false, error: `/objet : « ${name} » n’est pas dans l’inventaire` };
        next = withFc(sim, { inventory: rem.next });
        label = `Objet retiré de l’inventaire : ${rem.removed[0].name}`;
      }
      paths = ['featureContent.inventory'];
      break;
    }
    case 'message': {
      const m = a.match(/^(.+?)\s*:\s*([\s\S]+)$/);
      if (!m) return { ok: false, error: usage };
      const from = m[1].trim(); const content = m[2].trim().slice(0, 600);
      const f = fc(sim);
      const contact = f.contacts.find((c) => normalizeMemoryKey(c.name) === normalizeMemoryKey(from));
      const pending = f.pendingNumberGivenTo.some((p) => normalizeMemoryKey(p) === normalizeMemoryKey(from));
      if (!contact && !pending) return { ok: false, error: `/message : « ${from} » n’est pas un contact et n’a pas le numéro du persona` };
      next = withFc(sim, {
        messages: [emptyFeatureMessageItem({ from: contact?.name ?? from, content, read: false, fromNumber: contact?.number }), ...f.messages],
      });
      paths = ['featureContent.messages'];
      label = `Nouveau message de ${contact?.name ?? from}`;
      break;
    }
    case 'contact': {
      const m = a.match(/^(.+?)(?:\s+(\d{3}[-‐–]\d{3}))?$/);
      if (!m || !m[1].trim()) return { ok: false, error: usage };
      const name = m[1].trim(); const number = m[2] ? normalizePhone(m[2]) ?? undefined : undefined;
      const f = fc(sim);
      const existing = f.contacts.find((c) => normalizeMemoryKey(c.name) === normalizeMemoryKey(name));
      if (existing && (!number || existing.number === number)) return { ok: false, error: `${name} est déjà dans les contacts` };
      const contacts = existing
        ? f.contacts.map((c) => (c.id === existing.id ? { ...c, number } : c))
        : [...f.contacts, emptyContactItem({ name, number })];
      next = withFc(sim, { contacts, ...(number ? { knownNumbers: mergeKnownNumbers(f.knownNumbers, [{ number, name, source: 'chat' }]) } : {}) });
      paths = ['featureContent.contacts', 'featureContent.knownNumbers'];
      label = `Nouveau contact : ${name}${number ? ` (${number})` : ''}`;
      break;
    }
    case 'numero': {
      if (!a) return { ok: false, error: usage };
      const f = fc(sim);
      if (f.pendingNumberGivenTo.some((p) => normalizeMemoryKey(p) === normalizeMemoryKey(a))) return { ok: false, error: `${a} a déjà le numéro du persona` };
      next = withFc(sim, { pendingNumberGivenTo: [...f.pendingNumberGivenTo, a] });
      paths = ['featureContent.pendingNumberGivenTo'];
      label = `Numéro du persona donné à ${a}`;
      break;
    }
    case 'competence': {
      const m = a.match(/^(.+?)\s+\+?(\d{1,3})\s*(?:xp)?$/i);
      if (!m) return { ok: false, error: usage };
      const xp = Math.min(500, parseInt(m[2], 10));
      if (!xp) return { ok: false, error: usage };
      const g = applySkillGains(fc(sim).skills, [{ name: m[1].trim(), xp }]);
      next = withFc(sim, { skills: g.next });
      paths = ['featureContent.skills'];
      label = `Compétence ${m[1].trim()} : +${xp} XP${g.levelUps.length ? ` (niveau ${g.levelUps[g.levelUps.length - 1].level})` : ''}`;
      break;
    }
    case 'niveau': {
      const m = a.match(/^(.+?)\s+(\d{1,2})$/);
      if (!m) return { ok: false, error: usage };
      const level = parseInt(m[2], 10);
      if (level < 0 || level > SKILL_MAX_LEVEL) return { ok: false, error: `/niveau : entre 0 et ${SKILL_MAX_LEVEL}` };
      const name = m[1].trim();
      const skills = fc(sim).skills;
      const cur = skills.find((s) => normalizeMemoryKey(s.name) === normalizeMemoryKey(name));
      const now = ctx.now ?? new Date().toISOString();
      const list = cur
        ? skills.map((s) => (s.id === cur.id ? { ...s, level, xp: 0, updatedAt: now } : s))
        : [...skills, emptySkillItem({ name, level, xp: 0 })];
      next = withFc(sim, { skills: list });
      paths = ['featureContent.skills'];
      label = `Niveau ${level} : ${cur?.name ?? name}`;
      break;
    }
    case 'etape': {
      const m = a.match(/^([^:]+?)(?:\s*:\s*([\s\S]+))?$/);
      if (!m || !m[1].trim()) return { ok: false, error: usage };
      const merged = mergeLifeStages(fc(sim).lifeStages, [{ title: m[1].trim(), description: (m[2] ?? '').trim(), when: sim?.world?.clock ? formatClockFr(sim.world.clock) : '' }]);
      if (!merged.added.length) return { ok: false, error: `Étape « ${m[1].trim()} » déjà présente` };
      next = withFc(sim, { lifeStages: merged.next });
      paths = ['featureContent.lifeStages'];
      label = `Nouvelle étape de vie : ${m[1].trim()}`;
      break;
    }
    case 'besoin': {
      const m = fold(a).match(/^([a-z]+)\s*([+=-])\s*(\d{1,3})$/);
      const key = m ? NEED_ALIASES[m[1]] : undefined;
      if (!m || !key) return { ok: false, error: usage };
      const cur = emptyNeeds(fc(sim).needs);
      const n = parseInt(m[3], 10);
      const needs = m[2] === '='
        ? { ...cur, [key]: Math.max(0, Math.min(100, n)) }
        : applyNeedDeltas(cur, { [key]: m[2] === '+' ? n : -n });
      next = withFc(sim, { needs });
      paths = ['featureContent.needs'];
      label = `Besoin ${NEED_META[key].label} : ${needs[key]}/100`;
      break;
    }
    case 'objectif': {
      if (!a) return { ok: false, error: usage };
      const prev = String(sim?.world?.objectives ?? '').trim();
      const objectives = prev ? `${a}\n${prev}` : a;
      next = { ...sim, world: { ...(sim.world ?? {}), objectives } };
      paths = ['world.objectives'];
      label = `Objectif en cours : ${a}`;
      break;
    }
  }
  const ops = diffSim(sim, next, paths);
  if (!ops.length) return { ok: false, error: `/${cmd.name} : rien à changer` };
  const change = makeChange({
    ops, label, kind, source: ctx.source, state, clock: next?.world?.clock ?? sim?.world?.clock, messageId: ctx.messageId, now: ctx.now,
  });
  return { ok: true, change, dayChanged };
}

/** Vrai si le nom de besoin est connu (pour l'aide). */
export const NEED_COMMAND_NAMES = Object.keys(NEED_ALIASES).filter((k) => k !== 'loisir');
void NEED_KEYS;
