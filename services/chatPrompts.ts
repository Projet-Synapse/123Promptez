// chatPrompts — consignes du chat 123Promptez (hors roleplay) ajoutées au
// prompt système. Textes : blocs « Règles de l'IA » (groupe Chat), modifiables.
// Seul le marqueur [x:<id>] des tâches reste technique (lu par l'application).
import type { LangCode } from '@/contexts/LanguageContext';
import { defaultRules, type RoleplayRuleId, type RuleRender } from '@/services/roleplayRules';

/** Bloc de la consigne de langue du chat pour une langue d'interface. */
export function chatLangRuleId(lang: LangCode): RoleplayRuleId {
  return ('chatLang' + lang.charAt(0).toUpperCase() + lang.slice(1)) as RoleplayRuleId;
}

/** Consigne du mode de réponse (Rapide / Réfléchie) ; rien pour Auto et Normal. */
export function buildModeInjection(mode: string, rules: RuleRender = defaultRules): string {
  if (mode === 'quick') return `\n${rules('chatModeQuick')}`;
  if (mode === 'deep') return `\n${rules('chatModeDeep')}`;
  return '';
}

export interface ChatTaskLike { id: string; title: string; promptInjection?: string }

/** Check-list du workspace : l'agent coche une tâche en écrivant [x:<id>]. */
export function buildTasksInjection(tasks: ChatTaskLike[], rules: RuleRender = defaultRules): string {
  if (!tasks.length) return '';
  const lines = tasks.map((t) => `- ${t.title}${t.promptInjection ? ` — instructions : ${String(t.promptInjection).slice(0, 300)}` : ''} → marqueur : [x:${t.id}]`).join('\n');
  return `\n\n## TÂCHES DU WORKSPACE (check-list partagée avec l'utilisateur)\n${lines}\n${rules('chatTasksMarkerRule', { exemple: `[x:${tasks[0].id}]` })}`;
}
