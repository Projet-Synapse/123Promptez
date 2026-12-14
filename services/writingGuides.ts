// writingGuides — « Guides d'écriture » importés par la joueuse (Paramètres ▸ Roleplay).
//
// Principe : ses guides apprennent au modèle COMMENT écrire. L'appli ne les
// recopie pas tels quels (emojis, ornements, sommaire, consignes de lecture
// gaspillent le contexte d'un petit modèle) : elle les condense en règles
// courtes — titres et règles seulement — dans un budget de caractères affiché.
// Rien n'est mis en dur dans l'appli : c'est la joueuse qui importe ses guides.
//
// Module PUR (aucune dépendance React / réseau) : testé par vitest.

export interface WritingGuide {
  id: string;
  /** Nom affiché (nom du fichier ou saisi) */
  name: string;
  /** Version condensée, seule injectée dans le prompt */
  condensed: string;
  /** Taille du texte d'origine (affichage) */
  sourceChars: number;
  /** Désactivé : gardé mais pas injecté */
  enabled: boolean;
  addedAt: string;
}

/** Budget total injecté dans le prompt, tous guides confondus (caractères). */
export const WRITING_GUIDES_BUDGET = 3000;
/** Plafond d'un guide condensé (avant le budget global). */
export const WRITING_GUIDE_MAX = 3000;
export const WRITING_GUIDES_MAX_COUNT = 8;

// Emojis, variantes, ZWJ, teintes ; ornements (cadres, flèches décoratives, puces fantaisie).
const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D\u20E3]/gu;
const ORNAMENT_RE = /[\u2500-\u259F\u2190-\u21FF\u2300-\u23FF\u25A0-\u25FF\u2700-\u27BF\u2E80-\u2EFF\u3000-\u303F\u2B00-\u2BFF]/g;

function cleanInline(line: string): string {
  return line
    .normalize('NFKC') // lettres « pleine chasse » → lettres normales
    .replace(EMOJI_RE, '')
    .replace(ORNAMENT_RE, ' ')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a, b) => (b ?? a))
    .replace(/\*\*|__/g, '')
    .replace(/(^|\s)[*_]+|[*_]+(?=\s|$|[.,;:!?])/g, '$1')
    .replace(/^\s*(?:->|=>|>)\s*/, '')
    .replace(/\[\s*\.{3}\s*\]|\[\s*…\s*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Titre de section nettoyé : sans numéro décoratif, puce ni deux-points final. */
function cleanTitle(raw: string): string {
  return cleanInline(raw)
    .replace(/^[-•·]\s*/, '')
    .replace(/^(?:chap(?:itre)?\.?\s*\d+|\d+)\s*[•.)\-:]?\s*/i, '')
    .replace(/\s*:\s*$/, '')
    .trim();
}

/** Lignes sans valeur pour le modèle : consignes de lecture, renvois, méta. */
function isMeta(line: string): boolean {
  return /\b(dis[- ]moi|bien lu|fichiers? joints?|redirections?|modifi[ée]+ ?:|created|modified|tags)\b/i.test(line)
    || /^description\s*:?\s*$/i.test(line);
}

interface Section { title: string; body: string[]; level: number }

/**
 * Condense un guide Markdown / MDX en règles courtes : « Titre : règle ».
 * Retire frontmatter, emojis, ornements, sommaire, renvois et consignes de
 * lecture ; garde les titres et le texte des règles. Respecte max caractères.
 */
export function condenseGuide(raw: string, max: number = WRITING_GUIDE_MAX): string {
  let text = String(raw ?? '').replace(/\r\n/g, '\n');
  text = text.replace(/^\uFEFF?---\n[\s\S]*?\n---\s*\n/, ''); // frontmatter
  text = text.replace(/<[^>\n]+>/g, ' '); // balises MDX / HTML
  const sections: Section[] = [{ title: '', body: [], level: 0 }];
  let inSummary = false;
  for (const rawLine of text.split('\n')) {
    const heading = rawLine.match(/^\s*(#{1,6})\s+(.*)$/);
    if (heading) {
      inSummary = false;
      const title = cleanTitle(heading[2]);
      if (title) sections.push({ title, body: [], level: heading[1].length });
      continue;
    }
    const line = cleanInline(rawLine);
    if (!line) continue;
    if (/^sommaire$|^table des mati[eè]res$/i.test(line)) { inSummary = true; continue; }
    if (inSummary || isMeta(line) || /^\s*(?:->|=>|>|[-*])?\s*\[\[[^\]]+\]\]\s*$/.test(rawLine)) continue;
    const body = line.replace(/^description\s*:\s*/i, '');
    if (body) sections[sections.length - 1].body.push(body);
  }
  const lines: string[] = [];
  const groups: boolean[] = [];
  sections.forEach((s, i) => {
    const body = s.body.join(' ').replace(/\s+/g, ' ').trim();
    if (!s.title && !body) return;
    // Section suivie de sous-sections : sa description est la première sacrifiée.
    const next = sections.slice(i + 1).find((n) => n.title);
    groups.push(!s.title || (!!next && next.level > s.level));
    if (!s.title) { lines.push(body); return; }
    lines.push(body ? s.title + ' : ' + body : s.title + ' :');
  });
  // Un titre suivi d'aucune règle avant le titre suivant de même nature reste
  // utile comme intitulé de groupe ; seuls les titres en fin de texte tombent.
  while (lines.length && /:\s*$/.test(lines[lines.length - 1])) { lines.pop(); groups.pop(); }
  return fitToBudget(lines, max, groups);
}

function firstSentence(s: string, max = 160): string {
  const m = s.match(/^.*?[.!?…](?=\s|$)/);
  let out = (m ? m[0] : s).trim();
  if (out.length > max) out = out.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  // Parenthèse ouverte par la coupe : on la referme.
  if ((out.match(/\(/g) ?? []).length > (out.match(/\)/g) ?? []).length) out = out.replace(/[.…]$/, '') + ')';
  return out;
}

function fitToBudget(lines: string[], max: number, groups: boolean[] = []): string {
  let out = lines.join('\n');
  if (out.length <= max) return out;
  // 1) les descriptions de chapitres tombent (on garde leur titre), puis une
  //    seule phrase par règle
  const shortened = lines.map((l, idx) => {
    if (groups[idx]) { const j = l.indexOf(' : '); return j < 0 ? (l.endsWith(':') ? l : '') : l.slice(0, j) + ' :'; }
    const i = l.indexOf(' : ');
    return i < 0 ? firstSentence(l) : l.slice(0, i + 3) + firstSentence(l.slice(i + 3));
  });
  let compact = shortened.filter(Boolean);
  out = compact.join('\n');
  if (out.length <= max) return out;
  // 2) les intitulés de groupe sans règle tombent aussi
  compact = compact.filter((l) => !/ :$|^[^:]+:$/.test(l));
  out = compact.join('\n');
  if (out.length <= max) return out;
  // 3) coupe aux lignes entières
  const kept: string[] = [];
  let len = 0;
  const note = '(guide tronqué : budget atteint)';
  for (const l of compact) {
    if (len + l.length + 1 > max - note.length - 1) break;
    kept.push(l);
    len += l.length + 1;
  }
  return [...kept, note].join('\n');
}

/** Normalise la liste enregistrée (profil) ; absente → vide. */
export function normalizeWritingGuides(raw: unknown): WritingGuide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((g) => g && typeof g === 'object' && String((g as any).condensed ?? '').trim())
    .slice(0, WRITING_GUIDES_MAX_COUNT)
    .map((g: any) => ({
      id: String(g.id ?? 'guide-' + Math.random().toString(36).slice(2, 8)),
      name: String(g.name ?? 'Guide').slice(0, 80) || 'Guide',
      condensed: String(g.condensed).slice(0, WRITING_GUIDE_MAX),
      sourceChars: Number(g.sourceChars) || String(g.condensed).length,
      enabled: g.enabled !== false,
      addedAt: String(g.addedAt ?? new Date().toISOString()),
    }));
}

/** Crée un guide à partir d'un texte importé ou collé. */
export function makeWritingGuide(name: string, raw: string): WritingGuide {
  return {
    id: 'guide-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: String(name ?? '').replace(/\.(mdx?|txt)$/i, '').trim().slice(0, 80) || 'Guide',
    condensed: condenseGuide(raw),
    sourceChars: String(raw ?? '').length,
    enabled: true,
    addedAt: new Date().toISOString(),
  };
}

/** Caractères effectivement injectés (guides actifs, budget global appliqué). */
export function writingGuidesUsage(guides: WritingGuide[]): { used: number; budget: number; over: boolean } {
  const total = guides.filter((g) => g.enabled).reduce((n, g) => n + g.name.length + g.condensed.length + 6, 0);
  return { used: Math.min(total, WRITING_GUIDES_BUDGET), budget: WRITING_GUIDES_BUDGET, over: total > WRITING_GUIDES_BUDGET };
}

/** Bloc stable du prompt : les guides actifs, dans le budget global. Vide sans guide. */
export function buildWritingGuidesBlock(guides: WritingGuide[] | undefined): string {
  const active = normalizeWritingGuides(guides).filter((g) => g.enabled);
  if (!active.length) return '';
  const head = [
    '### GUIDES D’ÉCRITURE DE LA JOUEUSE (méthode à appliquer — techniques, pas contenu à recopier)',
    'Applique ces techniques quand la scène s’y prête. Elles ne priment pas sur les Règles du roleplay, les fiches des personnages ni l’état établi de la scène.',
  ].join('\n');
  let room = WRITING_GUIDES_BUDGET;
  const parts: string[] = [];
  for (const g of active) {
    if (room <= 80) break;
    const body = g.condensed.length + g.name.length + 6 <= room ? g.condensed : fitToBudget(g.condensed.split('\n'), room - g.name.length - 6);
    parts.push('#### ' + g.name + '\n' + body);
    room -= g.name.length + body.length + 6;
  }
  return head + '\n' + parts.join('\n');
}
