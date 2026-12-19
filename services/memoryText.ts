/**
 * Aperçu d'un texte long sans le couper au milieu d'un mot (encadrés Mémoire).
 */
export function clipAtWord(text: string, max: number): { text: string; clipped: boolean } {
  const t = String(text ?? '').trim();
  if (max <= 0 || t.length <= max) return { text: t, clipped: false };
  const head = t.slice(0, max + 1);
  const cut = head.search(/\s\S*$/);
  const base = (cut > max * 0.5 ? head.slice(0, cut) : t.slice(0, max)).replace(/[\s,;:·–—-]+$/u, '');
  return { text: base + '…', clipped: true };
}
