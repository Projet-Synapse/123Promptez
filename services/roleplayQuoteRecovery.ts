// Rattrapage À L'AFFICHAGE des répliques écrites en ligne, quand le modèle n'a émis
// aucun marqueur <<<char:…>>> : les citations « … » d'un paragraphe de narration
// deviennent des bulles de personnage, sans jamais modifier le message enregistré.
//
// Prudence avant tout : une citation n'est attribuée que si c'est sans ambiguïté.
//   - par défaut, seulement si un PNJ connu est NOMMÉ comme locuteur juste avant ou
//     juste après la citation (« X dit », « dit X », « X : », « la voix de X »…) ;
//   - en option (désactivée par défaut) : si UN SEUL PNJ est connu, avec des garde-fous ;
//   - jamais au persona joueur, ni pour une pensée, un texte lu ou une citation rapportée.
//
// Module pur (testable sans React Native).
import type { SimRpSegment } from '@/services/simulationRoleplayFormat';

export interface QuoteRecoveryContext {
  /** Noms des PNJ connus (jamais le persona) */
  npcNames: string[];
  /** Noms du persona joueur */
  personaNames: string[];
  /** Option « un seul PNJ présent » (désactivée par défaut) */
  singlePresentNpc?: boolean;
  /**
   * PNJ présents dans la scène (option « un seul PNJ présent »). Absent = tous les PNJ connus.
   * L'option ne s'applique que si cette liste contient exactement un PNJ.
   */
  presentNpcNames?: string[];
}

const QUOTE_RE = /«\s*([^«»]*?)\s*»|“\s*([^“”]*?)\s*”/g;
const STRIP_QUOTES = /«[^»]*»|“[^”]*”/g;

const SPEECH_VERB = "(?:dit|répond|murmur\\w*|souffl\\w*|demand\\w*|lâch\\w*|lach\\w*|chuchot\\w*|cri[ae]\\w*|hurl\\w*|ajout\\w*|reprend|reprit|répli\\w*|soupir\\w*|grog\\w*|grond\\w*|bégai\\w*|bredouill\\w*|balbuti\\w*|lanc\\w*|marmonn\\w*|poursui\\w*|continu\\w*|insist\\w*|ordonn\\w*|articul\\w*|déclar\\w*|declar\\w*|s['’]exclam\\w*|s['’]écri\\w*|corrige\\w*|admet|avou\\w*|concéd\\w*|coup\\w*|interromp\\w*|répét\\w*|bafouill\\w*|gémit|suppl\\w*|implor\\w*|rassur\\w*|propos\\w*|conclut|annonc\\w*|constat\\w*|ironis\\w*|plaisant\\w*|bougonn\\w*|siffl\\w*|gliss\\w*|crach\\w*|grince|aboy\\w*|vocif\\w*)";

const THOUGHT_RE = /\b(?:pens\w*|song\w*|se dit|se disait|en lui-même|en elle-même|intérieurement|dans sa tête|dans son esprit|réfléchit|réfléchiss\w*|se souvient|souvenir|se répète|se répéta|résonn\w*)\b/i;
const READ_RE = /\b(?:lit|lisait|lut|lire|lecture|relit|relisait|écrit|écrite|écrits|écrites|inscri\w*|gravé\w*|pancarte|panneau|affiche|lettre|note|message|écran|texto|sms|étiquette|titre|journal|livre|page)\b/i;
const QUOTE_NOUN_RE = /\b(?:mot|mots|terme|expression|surnom)\b/i;
const PERSONA_SPEECH_RE = /\b(?:tu|toi|vous)\s+(?:\w+\s+){0,2}?(?:dis|dit|dites|réponds|répondez|murmures|demandes|souffles|cries|ajoutes|lâches)\b|\b(?:ta|votre)\s+(?:voix|réponse|question|phrase)\b|\bdis-tu\b|\bdites-vous\b/i;
const GENDER_F_RE = /\belle\b/i;
const GENDER_M_RE = /\bil\b/i;

const norm = (s: string) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’\u0060]/g, "'").replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');

interface Named { name: string; re: RegExp }

function nameRegex(name: string): RegExp | null {
  const n = name.trim();
  if (n.length < 2) return null;
  const parts = [n];
  const first = n.split(/\s+/)[0];
  if (first !== n && first.length >= 4) parts.push(first);
  const words = n.split(/\s+/);
  const last = words[words.length - 1];
  if (last !== n && last.length >= 4 && !parts.includes(last)) parts.push(last);
  const alts = parts.map((p) => esc(p).replace(/['’]/g, "['’]")).join('|');
  return new RegExp('(?<![\\p{L}\\p{N}])(?:' + alts + ')(?![\\p{L}\\p{N}])', 'iu');
}

function named(names: string[]): Named[] {
  const seen = new Set<string>();
  const out: Named[] = [];
  for (const raw of names) {
    const name = String(raw ?? '').trim();
    const key = norm(name);
    if (!name || seen.has(key)) continue;
    const re = nameRegex(name);
    if (!re) continue;
    seen.add(key);
    out.push({ name, re });
  }
  return out;
}

const found = (list: Named[], text: string) => list.filter((n) => n.re.test(text));

/** Le personnage est-il désigné comme locuteur dans ce fragment ? */
function speaks(fragment: string, n: Named, side: 'before' | 'after'): boolean {
  const src = n.re.source;
  if (side === 'before') {
    const a = new RegExp(src + "[^.!?«»]{0,40}?\\b" + SPEECH_VERB + "\\b[^.!?«»]{0,40}$", 'iu');
    const b = new RegExp(src + "\\s*[:—–-]\\s*$", 'iu');
    const c = new RegExp("\\b(?:voix|ton)\\s+(?:de\\s+|d['’]\\s*)" + src + "[^.!?«»]{0,30}$", 'iu');
    return a.test(fragment) || b.test(fragment) || c.test(fragment);
  }
  const a = new RegExp("^\\s*[,.]?\\s*" + SPEECH_VERB + "(?:-t-(?:il|elle))?\\s+" + src, 'iu');
  const b = new RegExp("^\\s*[,.]?\\s*" + src + "\\s+" + SPEECH_VERB, 'iu');
  return a.test(fragment) || b.test(fragment);
}

interface Quote { start: number; end: number }

function quotesOf(p: string): Quote[] {
  const out: Quote[] = [];
  QUOTE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = QUOTE_RE.exec(p))) {
    if ((m[1] ?? m[2] ?? '').trim()) out.push({ start: m.index, end: m.index + m[0].length });
  }
  return out;
}

function recoverParagraph(p: string, npcs: Named[], personas: Named[], single: boolean, present: Named[]): SimRpSegment[] | null {
  const qs = quotesOf(p);
  if (!qs.length) return null;
  const outside = p.replace(STRIP_QUOTES, ' ');
  const paraNpcs = found(npcs, p);
  const paraPersona = found(personas, p).length > 0;
  const ambiguousContent = THOUGHT_RE.test(outside) || READ_RE.test(outside) || QUOTE_NOUN_RE.test(outside);
  const personaSpeaks = PERSONA_SPEECH_RE.test(outside);

  const attribution: (string | null)[] = qs.map((q, i) => {
    const prevEnd = i > 0 ? qs[i - 1].end : 0;
    const nextStart = i < qs.length - 1 ? qs[i + 1].start : p.length;
    const before = p.slice(prevEnd, q.start);
    const after = p.slice(q.end, nextStart);
    // 1. locuteur nommé juste avant / juste après
    if (personas.some((n) => speaks(before, n, 'before') || speaks(after, n, 'after'))) return null;
    const byName = npcs.filter((n) => speaks(before, n, 'before') || speaks(after, n, 'after'));
    if (byName.length === 1) {
      if (THOUGHT_RE.test(before) || THOUGHT_RE.test(after) || READ_RE.test(before) || READ_RE.test(after)) return null;
      return byName[0].name;
    }
    if (byName.length > 1) return null;
    // 2. option « un seul PNJ présent » (désactivée par défaut)
    if (!single) return null;
    if (paraPersona || personaSpeaks || ambiguousContent) return null;
    if (present.length !== 1) return null;
    // un autre PNJ nommé dans le paragraphe → ambigu
    if (paraNpcs.some((n) => norm(n.name) !== norm(present[0].name))) return null;
    if (GENDER_F_RE.test(outside) && GENDER_M_RE.test(outside)) return null;
    return present[0].name;
  });

  if (!attribution.some(Boolean)) return null;
  const out: SimRpSegment[] = [];
  let cursor = 0;
  const pushNarr = (s: string) => {
    const c = s.trim();
    if (c) out.push({ kind: 'narr', content: c });
  };
  qs.forEach((q, i) => {
    const who = attribution[i];
    if (!who) return;
    pushNarr(p.slice(cursor, q.start));
    out.push({ kind: 'char', name: who, content: p.slice(q.start, q.end).trim() });
    cursor = q.end;
  });
  pushNarr(p.slice(cursor));
  return out;
}

function merge(segs: SimRpSegment[]): SimRpSegment[] {
  const out: SimRpSegment[] = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (prev && prev.kind === 'narr' && s.kind === 'narr') prev.content += '\n\n' + s.content;
    else out.push({ ...s });
  }
  return out;
}

/**
 * Rattrapage des citations en ligne. Ne fait rien si la réponse contient déjà au
 * moins une bulle de personnage (réponse bien formatée ou repli « Nom : »).
 */
export function recoverInlineQuotes(segments: SimRpSegment[], ctx: QuoteRecoveryContext): SimRpSegment[] {
  if (!segments.length || segments.some((s) => s.kind === 'char')) return segments;
  const personas = named(ctx.personaNames ?? []);
  const personaKeys = new Set(personas.map((p) => norm(p.name)));
  const npcs = named(ctx.npcNames ?? []).filter((n) => !personaKeys.has(norm(n.name)));
  if (!npcs.length) return segments;
  const single = ctx.singlePresentNpc === true;
  // Candidats de l'option : les PNJ présents (sinon tous les PNJ connus), hors persona.
  const present = ctx.presentNpcNames
    ? named(ctx.presentNpcNames).filter((n) => !personaKeys.has(norm(n.name)) && npcs.some((k) => norm(k.name) === norm(n.name)))
    : npcs;
  let changed = false;
  const out: SimRpSegment[] = [];
  for (const seg of segments) {
    if (seg.kind !== 'narr') { out.push(seg); continue; }
    let buf: string[] = [];
    const flushBuf = () => {
      const c = buf.join('').replace(/^\n+|\n+$/g, '').trim();
      if (c) out.push({ kind: 'narr', content: c });
      buf = [];
    };
    for (const part of seg.content.split(/(\n\s*\n)/)) {
      if (/^\n\s*\n$/.test(part)) { buf.push(part); continue; }
      const rec = recoverParagraph(part, npcs, personas, single, present);
      if (rec) { changed = true; flushBuf(); out.push(...rec); }
      else buf.push(part);
    }
    flushBuf();
  }
  return changed ? merge(out) : segments;
}
