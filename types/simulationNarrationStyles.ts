/**
 * Styles de narration Simulation (t229u) — presets de prompt système.
 * Le modèle LLM sous-jacent reste celui configuré ; seul le ton/déroulement change.
 */

import { defaultRules, getRuleDef, type RoleplayRuleId, type RuleRender } from '@/services/roleplayRules';

export const NARRATION_AXES = [
  { key: 'social', label: 'Compréhension sociale et nuances', short: 'Social' },
  { key: 'emotion', label: 'Émotionnalité, piquant', short: 'Émotion' },
  { key: 'coherence', label: 'Cohérence', short: 'Cohérence' },
  { key: 'immersion', label: 'Immersion et détails', short: 'Immersion' },
  { key: 'plot', label: 'Développement de l’intrigue', short: 'Intrigue' },
] as const;

export type NarrationAxisKey = (typeof NARRATION_AXES)[number]['key'];
export type NarrationScores = Record<NarrationAxisKey, number>;

export interface NarrationStyle {
  id: string;
  name: string;
  description: string;
  scores: NarrationScores;
  prompt: string;
}

export const NARRATION_STYLES: NarrationStyle[] = [
  {
    id: 'equilibre',
    name: 'Équilibré',
    description: 'Un peu de tout : rythme régulier, personnages crédibles, intrigue qui avance.',
    scores: { social: 3, emotion: 3, coherence: 4, immersion: 3, plot: 3 },
    prompt: getRuleDef('styleEquilibre').defaultText,
  },
  {
    id: 'intrigue',
    name: 'Intrigue soutenue',
    description: 'Rebondissements, enjeux, secrets : l’histoire avance vite.',
    scores: { social: 2, emotion: 3, coherence: 3, immersion: 3, plot: 5 },
    prompt: getRuleDef('styleIntrigue').defaultText,
  },
  {
    id: 'emotionnel',
    name: 'Émotionnel & piquant',
    description: 'Tension, désir, conflits, répliques qui font mouche.',
    scores: { social: 4, emotion: 5, coherence: 3, immersion: 3, plot: 3 },
    prompt: getRuleDef('styleEmotionnel').defaultText,
  },
  {
    id: 'immersif',
    name: 'Immersif & détaillé',
    description: 'Sensations, décors, ambiance : on s’y croirait.',
    scores: { social: 3, emotion: 3, coherence: 4, immersion: 5, plot: 2 },
    prompt: getRuleDef('styleImmersif').defaultText,
  },
  {
    id: 'slowburn',
    name: 'Slow-burn social',
    description: 'Relations qui se construisent lentement, sous-entendus, finesse.',
    scores: { social: 5, emotion: 4, coherence: 4, immersion: 3, plot: 2 },
    prompt: getRuleDef('styleSlowburn').defaultText,
  },
  {
    id: 'realiste',
    name: 'Cohérent & réaliste',
    description: 'Logique stricte, conséquences réalistes, pas de facilités.',
    scores: { social: 4, emotion: 2, coherence: 5, immersion: 4, plot: 3 },
    prompt: getRuleDef('styleRealiste').defaultText,
  },
];

export const DEFAULT_NARRATION_STYLE_ID = 'equilibre';

export function getNarrationStyle(id?: string | null): NarrationStyle {
  return NARRATION_STYLES.find((s) => s.id === id) ?? NARRATION_STYLES[0];
}

/** Bloc de règles (modifiable dans « Règles de l'IA ») de chaque style. */
export function narrationStyleRuleId(id: string): RoleplayRuleId {
  return ('style' + id.charAt(0).toUpperCase() + id.slice(1)) as RoleplayRuleId;
}

export function formatNarrationStyleForPrompt(id?: string | null, rules: RuleRender = defaultRules): string {
  const s = getNarrationStyle(id);
  const body = [rules(narrationStyleRuleId(s.id)), rules('styleNote')].map((x) => x.trim()).filter(Boolean);
  if (!body.length) return '';
  return [`### STYLE DE NARRATION — ${s.name}`, ...body].join('\n');
}
