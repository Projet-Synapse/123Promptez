// Vérification de la langue de la narration (PR A) : repère un paragraphe de
// narration nettement écrit dans une autre langue que « Langue de la narration ».
// Heuristique volontairement prudente : en cas de doute, rien n'est signalé.
// Aucune relance automatique : un indicateur propose seulement « Régénérer ».
// Module pur.
import { layoutRoleplayBubbles } from '@/services/roleplayBubbles';
import { namesWithAliases } from '@/types/simulationMemory';

type Lang = 'fr' | 'en' | 'es' | 'de' | 'it' | 'pt';

// Mots-outils très fréquents ; les mots communs à plusieurs langues sont retirés ensuite.
const RAW: Record<Lang, string> = {
  fr: 'le la les un une des du de et est sont dans que qui ne pas pour avec sur au aux ce cette ces il elle ils elles on se sa son ses leur leurs mais ou où comme tout tous toute était avait être plus sans vers lui nous vous je tu moi toi alors puis quand très même aussi ça cela',
  en: 'the a an and is are was were in of to that which not for with on at this these those he she they it his her their but or as all had have has be been more without towards him them we you i my your then when very also there from by its into would could',
  es: 'el la los las un una unos unas del de y es son en que no para con por al lo su sus pero o como todo todos era había ser más sin hacia él ella ellos ellas nosotros yo tú entonces cuando muy también se le les',
  de: 'der die das den dem des ein eine einen einem einer und ist sind im in dass nicht für mit auf zu von er sie es sein seine ihre aber oder wie alle war hatte werden mehr ohne ihn ihnen wir du ich dann wenn sehr auch sich',
  it: 'il lo la i gli le un uno una del della dei delle di e è sono in che non per con su al alla da dal suo sua suoi ma o come tutto tutti era aveva essere più senza verso lui lei loro noi voi io tu poi quando molto anche si',
  pt: 'o a os as um uma uns umas do da dos das de e é são em que não para com por ao à seu sua seus mas ou como todo todos era havia ser mais sem ele ela eles elas nós você eu então quando muito também se lhe',
};
const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** Mots exclusifs d'une langue (présents dans une seule liste). */
const EXCLUSIVE: Record<Lang, Set<string>> = (() => {
  const count = new Map<string, number>();
  for (const l of Object.keys(RAW) as Lang[]) for (const w of new Set(words(RAW[l]))) count.set(w, (count.get(w) ?? 0) + 1);
  const out = {} as Record<Lang, Set<string>>;
  for (const l of Object.keys(RAW) as Lang[]) out[l] = new Set(words(RAW[l]).filter((w) => count.get(w) === 1));
  return out;
})();

const LANG_LABEL: Record<string, string> = { fr: 'français', en: 'anglais', es: 'espagnol', de: 'allemand', it: 'italien', pt: 'portugais' };

export const LANGUAGE_CHECK_MIN_WORDS = 12;

function tokens(text: string): string[] {
  return String(text ?? '')
    .replace(/[*_#>`]/g, ' ')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .split(/[^a-zà-öø-ÿ']+/)
    .flatMap((w) => w.split("'"))
    .filter(Boolean);
}

/** Retire répliques entre guillemets, blocs de code et liens : seule la narration compte. */
function narrationOnly(text: string): string {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/«[^»]*»|“[^”]*”|"[^"]*"/g, ' ')
    .replace(/\[\[[^\]]*\]\]/g, ' ');
}

/** Langue nettement dominante d'un paragraphe, ou null si ce n'est pas net. */
export function detectForeignLanguage(paragraph: string, target: string): Lang | null {
  if (!(target in EXCLUSIVE)) return null; // chinois, japonais, arabe : pas d'heuristique fiable
  const t = tokens(narrationOnly(paragraph));
  if (t.length < LANGUAGE_CHECK_MIN_WORDS) return null;
  const scores = {} as Record<Lang, number>;
  for (const l of Object.keys(EXCLUSIVE) as Lang[]) scores[l] = t.filter((w) => EXCLUSIVE[l].has(w)).length;
  const own = scores[target as Lang];
  let best: Lang | null = null;
  for (const l of Object.keys(scores) as Lang[]) if (l !== target && (best === null || scores[l] > scores[best])) best = l;
  if (!best) return null;
  const b = scores[best];
  if (b >= 4 && b >= 3 * Math.max(own, 1) && b / t.length >= 0.15) return best;
  return null;
}

export interface NarrationLanguageIssue { language: Lang; label: string; excerpt: string }

/** Premier paragraphe de narration nettement dans une autre langue que la langue choisie. */
export function checkNarrationLanguage(sim: any, reply: string, target: string): NarrationLanguageIssue | null {
  const chars = (sim?.memory?.characters ?? []).filter((c: any) => !c.isPlayerPersona);
  const npcNames = [...(sim?.characters ?? []).map((c: any) => String(c?.name ?? '')), ...namesWithAliases(chars)].filter(Boolean);
  const personaNames = (sim?.personas ?? []).map((p: any) => String(p?.name ?? '')).filter(Boolean);
  const segs = layoutRoleplayBubbles(String(reply ?? ''), { npcNames, personaNames });
  for (const seg of segs) {
    if (seg.kind !== 'narr') continue;
    for (const para of seg.content.split(/\n+/)) {
      const lang = detectForeignLanguage(para, target);
      if (lang) {
        const clean = para.replace(/[*_`]/g, '').trim();
        return { language: lang, label: LANG_LABEL[lang], excerpt: clean.length > 60 ? clean.slice(0, 59) + '…' : clean };
      }
    }
  }
  return null;
}

export function narrationLanguageLine(issue: NarrationLanguageIssue, targetLabel: string): string {
  return 'Langue de la narration : un passage semble écrit en ' + issue.label + ' au lieu de la langue choisie (' + targetLabel + ') : ' + issue.excerpt;
}
