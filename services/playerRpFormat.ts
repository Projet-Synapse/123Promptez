// Affichage des messages de la JOUEUSE en roleplay, selon la structure du RP.
//
//   *texte*    → italique (pensées et actions)      — rendu par le markdown
//   **texte**  → gras                               — rendu par le markdown
//   « … » / "…" → bulle du persona (nom du persona)
//   le reste   → narration
//
// Affichage seulement : le texte enregistré et envoyé à l'IA ne change pas.
// Module pur (testable sans React Native).

export interface PlayerRpSegment {
  kind: 'narr' | 'persona';
  content: string;
}

// « … » ou “ … ” ou "…" (guillemets droits, au moins 1 caractère, pas de saut de ligne)
const QUOTE_RE = /«\s*([^«»\n]*?)\s*»|“\s*([^“”\n]*?)\s*”|"([^"\n]+?)"/g;

/** Un guillemet droit isolé ou une apostrophe ne doit pas être pris pour une citation. */
function splitParagraph(p: string): PlayerRpSegment[] {
  const out: PlayerRpSegment[] = [];
  let cursor = 0;
  QUOTE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const pushNarr = (s: string) => {
    if (s.trim()) out.push({ kind: 'narr', content: s.trim() });
  };
  while ((m = QUOTE_RE.exec(p))) {
    const inner = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!inner) continue;
    // guillemet droit : ignorer s'il est collé à un mot des deux côtés (pouces, apostrophes)
    if (m[3] !== undefined) {
      const before = p[m.index - 1] ?? ' ';
      if (/[\p{L}\p{N}]/u.test(before)) continue;
    }
    pushNarr(p.slice(cursor, m.index));
    out.push({ kind: 'persona', content: p.slice(m.index, m.index + m[0].length).trim() });
    cursor = m.index + m[0].length;
  }
  pushNarr(p.slice(cursor));
  return out;
}

export function parsePlayerRpMessage(raw: string): PlayerRpSegment[] {
  const text = String(raw ?? '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];
  const out: PlayerRpSegment[] = [];
  for (const para of text.split(/\n\s*\n/)) {
    if (!para.trim()) continue;
    for (const seg of splitParagraph(para)) {
      const prev = out[out.length - 1];
      if (prev && prev.kind === 'narr' && seg.kind === 'narr') prev.content += '\n\n' + seg.content;
      else out.push(seg);
    }
  }
  return out;
}
