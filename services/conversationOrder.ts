// conversationOrder — ordre personnalisé de l'historique des conversations
// (glisser-déposer). Module pur, testé par vitest.
//
// Affichage historique : épinglées d'abord, puis les autres ; dans chaque
// groupe, les plus récemment modifiées d'abord.
//
// Ordre personnalisé : chaque conversation peut porter `sortOrder` (nombre).
// Dans un groupe (épinglées / autres) :
//   - sans aucun sortOrder : ordre historique inchangé (récence) ;
//   - avec un ordre personnalisé : les conversations sans sortOrder (nouvelles,
//     ou désépinglées depuis) passent EN HAUT, par récence, puis celles qui ont
//     un sortOrder, par sortOrder croissant.
// Après un glisser-déposer, toutes les conversations du groupe reçoivent un
// sortOrder (0, 1, 2…), ce qui fige l'ordre affiché.

export interface OrderableConversation {
  id: string;
  pinned?: boolean;
  sortOrder?: number;
  updatedAt: Date | string | number;
}

function time(v: Date | string | number): number {
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function normalizeSortOrder(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return v;
}

function byRecency<T extends OrderableConversation>(a: T, b: T): number {
  return time(b.updatedAt) - time(a.updatedAt);
}

/** Ordre d'un groupe (épinglées OU autres). */
export function sortConversationGroup<T extends OrderableConversation>(group: T[]): T[] {
  const custom = group.some((c) => typeof c.sortOrder === 'number');
  if (!custom) return [...group].sort(byRecency);
  const fresh = group.filter((c) => typeof c.sortOrder !== 'number').sort(byRecency);
  const ordered = group
    .filter((c) => typeof c.sortOrder === 'number')
    .sort((a, b) => (a.sortOrder! - b.sortOrder!) || byRecency(a, b));
  return [...fresh, ...ordered];
}

/** Ordre affiché dans l'historique : épinglées puis autres. */
export function sortConversationsForHistory<T extends OrderableConversation>(convs: T[]): T[] {
  return [
    ...sortConversationGroup(convs.filter((c) => !!c.pinned)),
    ...sortConversationGroup(convs.filter((c) => !c.pinned)),
  ];
}

/** Déplace l'élément `from` vers l'index `to` (dans la liste résultat). Borné, sans effet si identique. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const n = list.length;
  if (n < 2) return list;
  if (!Number.isInteger(from) || from < 0 || from >= n) return list;
  const target = Math.max(0, Math.min(n - 1, Math.trunc(to)));
  if (!Number.isFinite(target) || target === from) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/**
 * Applique un nouvel ordre à UN groupe (épinglé ou non) d'un workspace.
 * `orderedIds` = ids du groupe dans l'ordre voulu. Les conversations du groupe
 * absentes de la liste (créées entre-temps) gardent leur place relative en tête.
 * Les autres groupes ne sont pas touchés. Renvoie la même référence si rien ne change.
 */
export function applyGroupOrder<T extends OrderableConversation>(convs: T[], pinnedGroup: boolean, orderedIds: string[]): T[] {
  const inGroup = convs.filter((c) => !!c.pinned === pinnedGroup);
  const ids = new Set(inGroup.map((c) => c.id));
  const wanted: string[] = [];
  for (const id of orderedIds) if (ids.has(id) && !wanted.includes(id)) wanted.push(id);
  if (wanted.length === 0) return convs;
  // Conversations du groupe non citées : ordre affiché actuel, placées en tête.
  const missing = sortConversationGroup(inGroup).filter((c) => !wanted.includes(c.id)).map((c) => c.id);
  const finalIds = [...missing, ...wanted];
  const orderOf = new Map(finalIds.map((id, i) => [id, i]));
  let changed = false;
  const next = convs.map((c) => {
    if (!!c.pinned !== pinnedGroup) return c;
    const o = orderOf.get(c.id);
    if (o === undefined || c.sortOrder === o) return c;
    changed = true;
    return { ...c, sortOrder: o };
  });
  return changed ? next : convs;
}

/**
 * Index cible pendant un glisser : `rows` = positions verticales (haut, hauteur)
 * des lignes du groupe dans l'ordre affiché ; `pointerY` = position du pointeur.
 * Renvoie l'index où l'élément serait déposé.
 */
export function dropIndexForPointer(rows: { y: number; height: number }[], pointerY: number): number {
  if (rows.length === 0) return 0;
  for (let i = 0; i < rows.length; i++) {
    if (pointerY < rows[i].y + rows[i].height / 2) return i;
  }
  return rows.length - 1;
}
