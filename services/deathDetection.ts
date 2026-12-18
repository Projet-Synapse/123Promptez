import { normalizeSwitches } from '@/services/roleplaySwitches';
// deathDetection — repère dans le récit la mort d'un personnage connu (lot MJ-2).
//
// Principe : détecter peu, mais sûr. Une phrase ne compte que si :
//   • elle est dans la NARRATION (le texte entre guillemets — répliques — est ignoré) ;
//   • elle nomme un personnage connu et vivant (nom complet, ou mot propre au nom
//     d'au moins 4 lettres que personne d'autre ne porte) ;
//   • elle affirme la mort de ce personnage (formes « X est mort », « X meurt »,
//     « X a été tué », « le cadavre de X », « … abat X ») ;
//   • elle ne contient ni négation, ni doute, ni hypothèse, ni comparaison
//     (« n'est pas », « presque », « semble », « comme », « si », « aurait »…), et
//     n'est pas une question.
// Une mort ratée (faux négatif) est sans gravité : la mise à jour de la mémoire et
// la joueuse restent là. Une fausse mort est annulable d'un clic.
//
// Module pur.

export interface DeathCandidate {
  id: string;
  name: string;
  key?: string;
  status?: string;
  isPlayerPersona?: boolean;
  /** Autres noms du personnage */
  aliases?: string[];
}

export interface DetectedDeath {
  id: string;
  name: string;
  /** Phrase du récit qui a déclenché la détection */
  sentence: string;
}

const strip = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’`]/g, ' ').replace(/[^a-z0-9.!?…;:,\n -]+/g, ' ');

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const STOP = new Set(['dans', 'avec', 'pour', 'sous', 'vers', 'chez', 'sans', 'leur', 'elle', 'elles', 'lui', 'mais', 'tout', 'tous', 'cette', 'votre', 'notre', 'homme', 'femme', 'monsieur', 'madame', 'docteur', 'capitaine', 'agent', 'officier', 'garde']);

/** Retire répliques et marqueurs : seule la narration est analysée. */
export function narrationOnly(text: string): string {
  return normalizeSwitches(String(text ?? ''))
    .replace(/<<<[^>]*>>>/g, '\n')
    .replace(/«[^»]*»/g, ' ')
    .replace(/“[^”]*”/g, ' ')
    .replace(/"[^"\n]*"/g, ' ')
    .replace(/«[^\n]*/g, ' ')
    .replace(/“[^\n]*/g, ' ');
}

function nameForms(c: DeathCandidate, all: DeathCandidate[]): string[] {
  const full = [c.name, ...(c.aliases ?? [])].map((n) => strip(n).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((n) => n.length >= 2);
  const others = all.filter((o) => o.id !== c.id).flatMap((o) => [o.name, ...(o.aliases ?? [])]).map((n) => strip(n));
  const tokens: string[] = [];
  for (const f of full) {
    for (const t of f.split(' ')) {
      if (t.length < 4 || STOP.has(t)) continue;
      if (others.some((o) => o.split(/[^a-z0-9]+/).includes(t))) continue;
      tokens.push(t);
    }
  }
  return [...new Set([...full, ...tokens])].sort((a, b) => b.length - a.length);
}

const DEAD = '(?:mort|morte|sans vie|decede|decedee)';
const NOT_IDIOM = '(?!\\s+(?:de|d)\\s+(?:rire|peur|fatigue|faim|honte|froid|soif|inquietude|ennui|envie|trouille|jalousie|chaud))';
const APPOS = '(?:\\s*,[^,.!?;\\n]{1,60},)?';
const STATE_VERB = '(?:est|etait|gisait|git|tombe|tomba|retombe|s effondre|s effondra|s ecroule|s ecroula|reste|restait|demeure)';
const DIE_VERB = '(?:meurt|mourut|mourait|est mort|est morte|succombe|succomba|succombait|decede|deceda|perit|rend son dernier souffle|rendit son dernier souffle|rend l ame|rendit l ame|a rendu l ame|perd la vie|perdit la vie|a perdu la vie|cesse de respirer|cessa de respirer|a cesse de respirer|s eteint|s eteignit|se suicide|s est suicide|s est suicidee)';
const PASSIVE = '(?:a ete|fut|est|vient d etre|venait d etre|avait ete)\\s+(?:[a-z]+\\s+)?(?:tue|tuee|abattu|abattue|assassine|assassinee|execute|executee|egorge|egorgee)';
const ACTIVE = '(?:tue|tua|abat|abattit|assassine|assassina|egorge|egorgea|execute|executa)';

const DOUBT = /\b(?:ne|n|pas|jamais|plus|presque|quasi|quasiment|moitie|failli|faillit|aurait|auraient|pourrait|pourraient|si|comme|semble|semblait|sembler|parait|paraissait|croit|croyait|croire|crut|semblant|feint|feignait|feindre|reve|revait|cauchemar|imagine|imaginait|peut|probablement|doute|risque|risquait|va|allait|vont|allaient|sinon|bientot|avant|essaie|essaye|tente|tenta|tentait|veut|voulait|voudrait|menace|menacait|pret|prete|faillir)\b/;

function sentencesOf(text: string): { raw: string; norm: string; question: boolean }[] {
  const parts = String(text).split(/(?<=[.!?…;\n])/);
  return parts.map((raw) => ({ raw: raw.trim(), norm: strip(raw), question: /\?\s*$/.test(raw.trim()) })).filter((s) => s.norm.trim());
}

/** Morts affirmées par le récit pour des personnages connus et vivants. */
export function detectDeaths(text: string, characters: DeathCandidate[]): DetectedDeath[] {
  const living = characters.filter((c) => !c.isPlayerPersona && c.name?.trim() && String(c.status ?? '').toLowerCase() !== 'mort');
  if (!living.length) return [];
  const narration = narrationOnly(text);
  const out: DetectedDeath[] = [];
  const sentences = sentencesOf(narration);
  for (const c of living) {
    const forms = nameForms(c, characters);
    if (!forms.length) continue;
    const N = `(?:${forms.map(esc).join('|')})`;
    const SUBJ = `\\b${N}\\b${APPOS}\\s+`;
    const patterns = [
      new RegExp(`${SUBJ}${STATE_VERB}[\\s,]+(?:[a-z]+[\\s,]+){0,3}?${DEAD}\\b${NOT_IDIOM}`),
      new RegExp(`${SUBJ}${DIE_VERB}\\b${NOT_IDIOM}`),
      new RegExp(`${SUBJ}${PASSIVE}\\b`),
      new RegExp(`\\b(?:le corps sans vie|le cadavre|la depouille)\\s+(?:de|d)\\s+${N}\\b`),
      new RegExp(`\\b${ACTIVE}\\s+${N}\\b`),
    ];
    for (const s of sentences) {
      if (s.question) continue;
      let hit: RegExpMatchArray | null = null;
      for (const re of patterns) { hit = s.norm.match(re); if (hit) break; }
      if (!hit) continue;
      // Doute, négation, hypothèse ou comparaison n'importe où dans la phrase : on s'abstient.
      if (DOUBT.test(s.norm)) continue;
      out.push({ id: c.id, name: c.name, sentence: s.raw.slice(0, 200) });
      break;
    }
  }
  return out;
}
