// Balises de commandes de l'IA (lot MJ-4) : [/commande arguments] dans la réponse.
// Retirées de l'affichage (pendant le flux et à l'enregistrement) ; seules les
// commandes connues, aux arguments valides, d'un module actif sont exécutées par
// l'application (source « tag ») — le reste est ignoré sans casser l'affichage.
import { isSwitchInner } from '@/services/roleplaySwitches';
import { SCENE_COMMANDS, parseSceneCommandLine, type ParsedSceneCommand, type SceneModule } from '@/services/sceneCommands';

/** Le temps qui passe a déjà son marqueur [TEMPS: …] (garde-fou scène tendue) : pas de double. */
export const AI_EXCLUDED_COMMANDS = new Set<string>(['temps']);

const TAG_RE = /\[\s*\/([^\]\n]{1,240})\]/g;

/** Liste (une ligne par commande) des commandes que l'IA peut utiliser, selon les modules actifs. */
export function aiCommandList(features?: Partial<Record<SceneModule, boolean>> | null): string {
  return SCENE_COMMANDS
    .filter((c) => !AI_EXCLUDED_COMMANDS.has(c.name) && (!c.module || !!features?.[c.module]))
    .map((c) => `- ${c.usage} : ${c.description}`)
    .join('\n');
}

function tidy(text: string, hadTag: boolean): string {
  if (!hadTag) return text;
  return text
    .split('\n')
    .filter((l, i, arr) => !(l.trim() === '' && i > 0 && arr[i - 1].trim() === ''))
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** Extrait les balises d'une réponse terminée : texte nettoyé + commandes reconnues. */
export function extractCommandTags(text: string): { text: string; commands: ParsedSceneCommand[]; ignored: number } {
  const commands: ParsedSceneCommand[] = [];
  let ignored = 0;
  let had = false;
  const cleaned = String(text ?? '').replace(TAG_RE, (m, inner: string) => {
    // Interrupteurs de format [/narration] / [/personnage Nom] : conservés dans le
    // texte enregistré (l'affichage des bulles s'en sert), jamais des commandes.
    if (isSwitchInner(inner)) return m;
    had = true;
    const cmd = parseSceneCommandLine('/' + inner.trim());
    if (cmd && !AI_EXCLUDED_COMMANDS.has(cmd.name)) commands.push(cmd);
    else ignored += 1;
    return '';
  });
  return { text: tidy(cleaned, had), commands, ignored };
}

/** Affichage pendant le flux : balises complètes retirées, balise en cours d'écriture masquée. */
export function stripCommandTagsForDisplay(text: string): string {
  const s = String(text ?? '');
  if (!s.includes('[')) return s;
  let had = false;
  const out = s.replace(TAG_RE, () => { had = true; return ''; }).replace(/\[\s*(\/[^\]\n]*)?$/, () => { had = true; return ''; });
  return had ? out.replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') : s;
}
