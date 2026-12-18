import { normalizeSwitches } from '@/services/roleplaySwitches';
// Bulles de roleplay gérées par l'INTERFACE (affichage seulement).
//
// Toute réplique entre guillemets devient une bulle, que le modèle ait écrit des
// marqueurs ou non. Attribution, par ordre de priorité :
//   1. marqueur <<<char:Nom>>> du bloc ;
//   2. étiquette « Nom : “…” » / « Nom (didascalie): « … » » (même nom inconnu)
//      ou locuteur nommé à proximité ;
//   3. un seul PNJ présent ;
//   4. sinon bulle SANS nom (style neutre).
// Le persona n'est jamais attribué à un PNJ.
//
// Le texte enregistré et envoyé à l'IA n'est jamais modifié.
// Module pur (testable sans React Native).

export interface BubbleSegment {
  kind: 'narr' | 'char' | 'persona';
  /** Nom du locuteur (absent = bulle sans nom) */
  name?: string;
  /** Didascalie entre parenthèses */
  stage?: string;
  content: string;
}

export interface BubbleContext {
  npcNames: string[];
  personaNames: string[];
  presentNpcNames?: string[];
  /** true pour un message de la joueuse : une citation sans locuteur est SA réplique */
  player?: boolean;
}

const norm = (s: string) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’\u0060]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Named { name: string; re: RegExp }

function nameRe(name: string): RegExp | null {
  const n = name.trim();
  if (n.length < 2) return null;
  const parts = [n];
  const words = n.split(/\s+/);
  for (const w of [words[0], words[words.length - 1]]) if (w !== n && w.length >= 4 && !parts.includes(w)) parts.push(w);
  const alts = parts.map((p) => esc(p).replace(/['’]/g, "['’]")).join('|');
  return new RegExp('(?<![\\p{L}\\p{N}])(?:' + alts + ')(?![\\p{L}\\p{N}])', 'iu');
}

function named(names: string[]): Named[] {
  const seen = new Set<string>();
  const out: Named[] = [];
  for (const raw of names ?? []) {
    const name = String(raw ?? '').trim();
    const k = norm(name);
    if (!name || seen.has(k)) continue;
    const re = nameRe(name);
    if (!re) continue;
    seen.add(k);
    out.push({ name, re });
  }
  return out;
}

const SPEECH_VERB = "(?:dit|répond|murmur\\w*|souffl\\w*|demand\\w*|lâch\\w*|lach\\w*|chuchot\\w*|cri[ae]\\w*|hurl\\w*|ajout\\w*|reprend|reprit|répli\\w*|soupir\\w*|grog\\w*|grond\\w*|bégai\\w*|bredouill\\w*|balbuti\\w*|lanc\\w*|marmonn\\w*|poursui\\w*|continu\\w*|insist\\w*|ordonn\\w*|articul\\w*|déclar\\w*|declar\\w*|s['’]exclam\\w*|s['’]écri\\w*|corrige\\w*|admet|avou\\w*|concéd\\w*|coup\\w*|interromp\\w*|répét\\w*|bafouill\\w*|gémit|suppl\\w*|implor\\w*|rassur\\w*|propos\\w*|conclut|annonc\\w*|constat\\w*|ironis\\w*|plaisant\\w*|bougonn\\w*|siffl\\w*|gliss\\w*|crach\\w*|grince|aboy\\w*|vocif\\w*)";
const THOUGHT_RE = /\b(?:pens\w*|song\w*|se dit|se disait|en lui-même|en elle-même|intérieurement|dans sa tête|dans son esprit|réfléchit|réfléchiss\w*|se souvient|souvenir|se répète|se répéta|résonn\w*)\b/i;
const READ_RE = /\b(?:lit|lisait|lut|lire|lecture|relit|relisait|écrit|écrite|écrits|écrites|inscri\w*|gravé\w*|pancarte|panneau|affiche|lettre|note|message|écran|texto|sms|étiquette|titre|journal|livre|page)\b/i;
const PERSONA_SPEECH_RE = /\b(?:tu|toi|vous)\s+(?:\w+\s+){0,2}?(?:dis|dit|dites|réponds|répondez|murmures|demandes|souffles|cries|ajoutes|lâches)\b|\b(?:ta|votre)\s+(?:voix|réponse|question|phrase)\b|\bdis-tu\b|\bdites-vous\b/i;
const QUOTE_NOUN_RE = /\b(?:mot|mots|terme|expression|surnom)\b/i;

function speaks(fragment: string, n: Named, side: 'before' | 'after'): boolean {
  const src = n.re.source;
  if (side === 'before') {
    const a = new RegExp(src + "[^.!?«»“”\\n]{0,40}?\\b" + SPEECH_VERB + "\\b[^.!?«»“”\\n]{0,40}$", 'iu');
    const b = new RegExp(src + "\\s*[:—–-]\\s*$", 'iu');
    const c = new RegExp("\\b(?:voix|ton)\\s+(?:de\\s+|d['’]\\s*)" + src + "[^.!?«»“”\\n]{0,30}$", 'iu');
    return a.test(fragment) || b.test(fragment) || c.test(fragment);
  }
  const a = new RegExp("^\\s*[,.]?\\s*" + SPEECH_VERB + "(?:-t-(?:il|elle))?\\s+" + src, 'iu');
  const b = new RegExp("^\\s*[,.]?\\s*" + src + "\\s+" + SPEECH_VERB, 'iu');
  return a.test(fragment) || b.test(fragment);
}

const LABEL_RE = /^\s*(?:[-–—•]\s*)?(?:\*\*|\[\[)?([\p{L}][\p{L}\p{N}'’.\- ]{0,48}?)(?:\*\*|\]\])?\s*(?:\(([^()\n]{1,120})\)\s*)?[:：]\s*(?=[«“"])/u;
/** Étiquette d'un locuteur CONNU, même sans guillemets (« Homelander : Bonjour »). */
const KNOWN_LABEL_RE = /^\s*(?:[-–—•]\s*)?(?:\*\*|\[\[)?([\p{L}][\p{L}\p{N}'’.\- ]{0,48}?)(?:\*\*|\]\])?\s*(?:\(([^()\n]{1,120})\)\s*)?(?::|—|–)\s*(.+)$/u;
const LABEL_STOP = /^(?:note|notes|lieu|lieux|date|heure|objectif|objectifs|inventaire|résumé|resume|attention|indice|indices|info|infos|rappel|exemple|titre|temps|jour|chapitre|scène|scene|question|réponse|reponse|choix|option|options|niveau|règle|regle|règles|conseil|description|message|messages|ps|nb)$/i;

/** Une étiquette de locuteur est un nom ou un rôle, pas une proposition (« Il lit la pancarte : », « Tu réponds : »). */
const LABEL_CLAUSE = /^(?:il|elle|ils|elles|tu|vous|je|on|nous|le|la|les|un|une|des|ce|cette|ces|son|sa|ses|puis|et|mais)\b|\b(?:dit|répond|murmur\w*|souffl\w*|demand\w*|lâch\w*|chuchot\w*|cri[ae]\w*|hurl\w*|ajout\w*|reprend|pens\w*|song\w*|lit|lisait|lut|écrit|écri\w*|soupir\w*|déclar\w*|annonc\w*|lanc\w*|grogn\w*)\b/i;

export interface SpeakerLabel { name: string; stage?: string; length: number }

export function readSpeakerLabel(line: string): SpeakerLabel | null {
  const m = line.match(LABEL_RE);
  if (!m) return null;
  const name = m[1].trim().replace(/[.,;]+$/, '');
  if (!name) return null;
  if (name.split(/\s+/).length > 5) return null;
  if (LABEL_STOP.test(name)) return null;
  if (/[!?…]/.test(name)) return null;
  if (LABEL_CLAUSE.test(name)) return null;
  return { name, stage: m[2]?.trim() || undefined, length: m[0].length };
}

interface Piece { quote: boolean; text: string }

function splitQuotes(line: string): Piece[] {
  const out: Piece[] = [];
  let i = 0;
  let buf = '';
  while (i < line.length) {
    const ch = line[i];
    const isOpen = ch === '«' || ch === '“' || (ch === '"' && !/[\p{L}\p{N}]/u.test(line[i - 1] ?? ' '));
    if (isOpen) {
      const closer = ch === '«' ? '»' : ch === '“' ? '”' : '"';
      let j = i + 1;
      while (j < line.length && line[j] !== closer) j++;
      const closed = j < line.length;
      const end = closed ? j + 1 : line.length;
      if (buf) { out.push({ quote: false, text: buf }); buf = ''; }
      out.push({ quote: true, text: line.slice(i, end) });
      i = end;
      continue;
    }
    buf += ch;
    i++;
  }
  if (buf) out.push({ quote: false, text: buf });
  return out;
}

/** Retire un astérisque isolé (italique non fermé) pour qu'il ne s'affiche pas et n'avale pas la suite. */
export function tidyAsterisks(text: string): string {
  return text.split('\n').map((line) => {
    const count = (line.replace(/\*\*/g, '').match(/\*/g) ?? []).length;
    if (count % 2 === 0) return line;
    for (let k = line.length - 1; k >= 0; k--) {
      if (line[k] === '*' && line[k - 1] !== '*' && line[k + 1] !== '*') {
        return (line.slice(0, k) + line.slice(k + 1)).replace(/[ \t]+$/, '');
      }
    }
    return line;
  }).join('\n');
}

interface Ctx { npcs: Named[]; personas: Named[]; present: Named[]; player: boolean }

function isPersonaName(name: string, c: Ctx): boolean {
  const k = norm(name);
  return c.personas.some((p) => norm(p.name) === k);
}

function canonical(name: string, c: Ctx): string {
  const k = norm(name);
  const hit = c.npcs.find((n) => norm(n.name) === k) ?? c.npcs.find((n) => k.length >= 4 && n.re.test(name));
  return hit ? hit.name : name.trim();
}

const SPEECH_AFTER = new RegExp('^\\s*[,.]?\\s*(?:(?:dit|répond|murmur\\w*|souffl\\w*|demand\\w*|lâch\\w*|chuchot\\w*|cri[ae]\\w*|hurl\\w*|ajout\\w*|reprend|lance|lâcha)(?:-t-(?:il|elle))?\\b)', 'i');
const SPEECH_BEFORE = new RegExp('\\b' + SPEECH_VERB + '\\b\\s*[:：]?\\s*$', 'i');

function isShortQuotedWord(q: string): boolean {
  const inner = q.replace(/^[«“"]\s*|\s*[»”"]$/g, '').trim();
  return inner.length > 0 && inner.length <= 25 && !/\s/.test(inner) && !/[.!?…,;:]/.test(inner);
}

function attributeInline(before: string, after: string, paragraph: string, marker: string | undefined, c: Ctx): { kind: 'char' | 'persona'; name?: string } | null {
  if (THOUGHT_RE.test(before) || THOUGHT_RE.test(after)) return null;
  if (READ_RE.test(before) || READ_RE.test(after)) return null;
  if (QUOTE_NOUN_RE.test(before)) return null;
  if (marker) {
    if (isPersonaName(marker, c)) return { kind: 'persona' };
    return { kind: 'char', name: canonical(marker, c) };
  }
  if (c.personas.some((p) => speaks(before, p, 'before') || speaks(after, p, 'after'))) return { kind: 'persona' };
  if (PERSONA_SPEECH_RE.test(before) || PERSONA_SPEECH_RE.test(after)) return { kind: 'persona' };
  const byName = c.npcs.filter((n) => speaks(before, n, 'before') || speaks(after, n, 'after'));
  if (byName.length === 1) return { kind: 'char', name: byName[0].name };
  if (byName.length > 1) return { kind: 'char' };
  if (c.player) return { kind: 'persona' };
  const outside = paragraph.replace(/«[^»]*»|“[^”]*”|"[^"\n]*"/g, ' ');
  const paraNpcs = c.npcs.filter((n) => n.re.test(paragraph));
  const personaMentioned = c.personas.some((p) => p.re.test(outside));
  if (c.present.length === 1 && paraNpcs.every((n) => norm(n.name) === norm(c.present[0].name)) && !personaMentioned) {
    if (/\belle\b/i.test(outside) && /\bil\b/i.test(outside)) return { kind: 'char' };
    return { kind: 'char', name: c.present[0].name };
  }
  return { kind: 'char' };
}

function layoutText(text: string, c: Ctx, marker: string | undefined, out: BubbleSegment[]): void {
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let label = readSpeakerLabel(line);
    let knownRest: string | null = null;
    if (!label) {
      const km = line.match(KNOWN_LABEL_RE);
      if (km) {
        const kn = km[1].trim();
        const known = isPersonaName(kn, c) || c.npcs.some((n) => norm(n.name) === norm(kn)) || norm(marker ?? '') === norm(kn);
        if (known && kn.split(/\s+/).length <= 5 && !LABEL_STOP.test(kn)) {
          label = { name: kn, stage: km[2]?.trim() || undefined, length: 0 };
          knownRest = km[3];
        }
      }
    }
    let rest = line;
    let lineSpeaker: { kind: 'char' | 'persona'; name?: string; stage?: string } | null = null;
    if (label) {
      rest = knownRest ?? line.slice(label.length);
      if (isPersonaName(label.name, c)) lineSpeaker = { kind: 'persona', stage: label.stage };
      else lineSpeaker = { kind: 'char', name: canonical(label.name, c), stage: label.stage };
    }
    const rejectedLabel = !label && /[:：]\s*[«“"]/.test(line) && /^\s*(?:[-–—•]\s*)?[\p{L}]/u.test(line);
    const pieces = splitQuotes(rest);
    if (lineSpeaker && knownRest !== null && !pieces.some((p) => p.quote)) {
      const t = tidyAsterisks(rest).trim();
      if (t) out.push({ kind: lineSpeaker.kind, name: lineSpeaker.name, stage: lineSpeaker.stage, content: t });
      continue;
    }
    if (!pieces.some((p) => p.quote)) {
      const t = tidyAsterisks(line).trim();
      if (!t) continue;
      if (marker !== undefined) {
        if (isPersonaName(marker, c)) out.push({ kind: 'persona', content: t });
        else out.push({ kind: 'char', name: canonical(marker, c), content: t });
      } else out.push({ kind: 'narr', content: t });
      continue;
    }
    pieces.forEach((p, i) => {
      if (!p.quote) {
        const t = tidyAsterisks(p.text).trim();
        if (!t) return;
        const prevSeg = out[out.length - 1];
        if (prevSeg && prevSeg.kind === 'narr' && i > 0 && pieces[i - 1].quote) { prevSeg.content += (/^[.!?…,;:]+$/.test(t) ? '' : ' ') + t; return; }
        if (marker !== undefined && !lineSpeaker) {
          if (isPersonaName(marker, c)) out.push({ kind: 'persona', content: t });
          else out.push({ kind: 'char', name: canonical(marker, c), content: t });
          return;
        }
        out.push({ kind: 'narr', content: t });
        return;
      }
      const before = pieces.slice(0, i).map((x) => x.text).join(' ');
      const after = pieces.slice(i + 1).map((x) => x.text).join(' ');
      const content = p.text.trim();
      const pushNarrQuote = () => {
        const prev = out[out.length - 1];
        if (prev && prev.kind === 'narr') prev.content += ' ' + content;
        else out.push({ kind: 'narr', content });
      };
      if (rejectedLabel) { pushNarrQuote(); return; }
      if (lineSpeaker) {
        out.push({ kind: lineSpeaker.kind, name: lineSpeaker.name, stage: lineSpeaker.stage, content });
        lineSpeaker = { ...lineSpeaker, stage: undefined };
        return;
      }
      if (isShortQuotedWord(content) && !marker && !SPEECH_AFTER.test(after) && !SPEECH_BEFORE.test(before)) { pushNarrQuote(); return; }
      const a = attributeInline(before, after, rest, marker, c);
      if (!a) { pushNarrQuote(); return; }
      out.push({ kind: a.kind, name: a.name, content });
    });
  }
}

const MARK_RE = /^<<<\s*(narr|char(?:\s*:\s*([^>]*))?)\s*>>>$/i;

export function layoutRoleplayBubbles(raw: string, ctx: BubbleContext): BubbleSegment[] {
  const text = normalizeSwitches(String(raw ?? '')).replace(/\r\n/g, '\n')
    .replace(/[ \t]*(<<<\s*(?:narr|char)[^>]*>>>)[ \t]*/gi, '\n$1\n');
  if (!text.trim()) return [];
  const personas = named(ctx.personaNames ?? []);
  const personaKeys = new Set(personas.map((p) => norm(p.name)));
  const npcs = named(ctx.npcNames ?? []).filter((n) => !personaKeys.has(norm(n.name)));
  const present = named(ctx.presentNpcNames ?? ctx.npcNames ?? []).filter((n) => !personaKeys.has(norm(n.name)));
  const c: Ctx = { npcs, personas, present, player: ctx.player === true };
  const out: BubbleSegment[] = [];
  let marker: string | undefined;
  let buf: string[] = [];
  const flush = () => { if (buf.length) layoutText(buf.join('\n'), c, marker, out); buf = []; };
  for (const line of text.split('\n')) {
    const m = line.trim().match(MARK_RE);
    if (m) {
      flush();
      const isChar = m[1].toLowerCase().startsWith('char');
      marker = isChar ? ((m[2] ?? '').replace(/^\[\[|\]\]$/g, '').trim() || 'Personnage') : undefined;
      continue;
    }
    buf.push(line);
  }
  flush();
  return mergeSameSpeaker(out);
}

/**
 * Segments consécutifs du même personnage (actions, paragraphes, répliques)
 * regroupés dans UNE bulle, séparés par un saut de paragraphe.
 * - jamais à travers une narration ni un autre locuteur ;
 * - bulles de personnage SANS nom : jamais fusionnées (peut-être deux personnes) ;
 * - didascalie : celle du premier segment reste en tête de bulle ; une
 *   didascalie différente d'un segment suivant est gardée en italique au début
 *   de son paragraphe.
 */
function mergeSameSpeaker(segs: BubbleSegment[]): BubbleSegment[] {
  const out: BubbleSegment[] = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (prev && prev.kind === 'narr' && s.kind === 'narr') { prev.content += '\n\n' + s.content; continue; }
    const same = !!prev && prev.kind === s.kind && s.kind !== 'narr'
      && (s.kind === 'persona' || (!!s.name && norm(prev.name ?? '') === norm(s.name)));
    if (!same) { out.push({ ...s }); continue; }
    let content = s.content;
    if (s.stage && norm(s.stage) !== norm(prev.stage ?? '')) content = `*(${s.stage})* ${content}`;
    prev.content += '\n\n' + content;
  }
  return out;
}

export interface DetectedSpeaker { name: string; stage?: string; sample: string }

/** Locuteurs étiquetés « Nom : “…” » qui ne sont ni une fiche connue ni le persona. */
export function detectUnknownSpeakers(texts: string[], ctx: Pick<BubbleContext, 'npcNames' | 'personaNames'>): DetectedSpeaker[] {
  const personas = named(ctx.personaNames ?? []);
  const npcs = named(ctx.npcNames ?? []);
  const out: DetectedSpeaker[] = [];
  const seen = new Set<string>();
  for (const t of texts) {
    for (const line of normalizeSwitches(String(t ?? '')).replace(/<<<[^>]*>>>/g, '\n').split('\n')) {
      const label = readSpeakerLabel(line);
      if (!label) continue;
      const k = norm(label.name);
      if (!k || seen.has(k)) continue;
      if (personas.some((p) => norm(p.name) === k)) continue;
      if (npcs.some((n) => norm(n.name) === k || (k.length >= 4 && n.re.test(label.name)))) continue;
      seen.add(k);
      out.push({ name: label.name, stage: label.stage, sample: line.slice(label.length).trim().slice(0, 200) });
    }
  }
  return out;
}
