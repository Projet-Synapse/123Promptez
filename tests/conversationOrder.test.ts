import { describe, expect, it } from 'vitest';
import {
  applyGroupOrder, dropIndexForPointer, moveItem, normalizeSortOrder, sortConversationsForHistory,
} from '@/services/conversationOrder';

const d = (n: number) => new Date(2026, 0, n);
const c = (id: string, day: number, extra: Record<string, unknown> = {}) => ({ id, updatedAt: d(day), ...extra }) as any;
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe('ordre affiché', () => {
  it('sans ordre personnalisé : épinglées d’abord, puis récence (ordre historique inchangé)', () => {
    const list = [c('a', 1), c('b', 3, { pinned: true }), c('c', 5), c('d', 2, { pinned: true })];
    expect(ids(sortConversationsForHistory(list))).toEqual(['b', 'd', 'c', 'a']);
  });

  it('avec ordre personnalisé : suit sortOrder dans chaque groupe', () => {
    const list = [c('a', 9, { sortOrder: 2 }), c('b', 1, { sortOrder: 0 }), c('c', 5, { sortOrder: 1 }), c('p', 1, { pinned: true })];
    expect(ids(sortConversationsForHistory(list))).toEqual(['p', 'b', 'c', 'a']);
  });

  it('nouvelle conversation (sans sortOrder) : en haut de son groupe, sans casser l’ordre personnalisé', () => {
    const list = [c('a', 1, { sortOrder: 0 }), c('b', 2, { sortOrder: 1 }), c('new', 10), c('p', 3, { pinned: true, sortOrder: 0 })];
    expect(ids(sortConversationsForHistory(list))).toEqual(['p', 'new', 'a', 'b']);
  });

  it('deux nouvelles : la plus récente en premier', () => {
    const list = [c('a', 1, { sortOrder: 0 }), c('n1', 4), c('n2', 6)];
    expect(ids(sortConversationsForHistory(list))).toEqual(['n2', 'n1', 'a']);
  });

  it('liste vide ou un élément', () => {
    expect(sortConversationsForHistory([])).toEqual([]);
    expect(ids(sortConversationsForHistory([c('a', 1)]))).toEqual(['a']);
  });
});

describe('moveItem', () => {
  it('déplace vers le bas et vers le haut', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });
  it('même position, hors bornes, liste vide ou 1 élément : inchangé', () => {
    const l = ['a', 'b'];
    expect(moveItem(l, 1, 1)).toBe(l);
    expect(moveItem(l, 5, 0)).toBe(l);
    expect(moveItem(l, -1, 0)).toBe(l);
    expect(moveItem(['a', 'b', 'c'], 0, 99)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, -4)).toEqual(['c', 'a', 'b']);
    const one = ['a'];
    expect(moveItem(one, 0, 0)).toBe(one);
    const empty: string[] = [];
    expect(moveItem(empty, 0, 0)).toBe(empty);
  });
});

describe('applyGroupOrder', () => {
  it('fige l’ordre affiché du groupe et ne touche pas l’autre groupe', () => {
    const list = [c('a', 3), c('b', 2), c('p', 1, { pinned: true })];
    const next = applyGroupOrder(list, false, ['b', 'a']);
    expect(next.find((x) => x.id === 'b')!.sortOrder).toBe(0);
    expect(next.find((x) => x.id === 'a')!.sortOrder).toBe(1);
    expect(next.find((x) => x.id === 'p')!.sortOrder).toBeUndefined();
    expect(ids(sortConversationsForHistory(next))).toEqual(['p', 'b', 'a']);
  });

  it('groupe des épinglées réordonné séparément', () => {
    const list = [c('p1', 3, { pinned: true }), c('p2', 2, { pinned: true }), c('a', 1)];
    const next = applyGroupOrder(list, true, ['p2', 'p1']);
    expect(ids(sortConversationsForHistory(next))).toEqual(['p2', 'p1', 'a']);
    // ids de l'autre groupe ignorés
    expect(applyGroupOrder(list, true, ['a'])).toBe(list);
  });

  it('ids inconnus ou en double ignorés ; rien à faire → même référence', () => {
    const list = [c('a', 2, { sortOrder: 0 }), c('b', 1, { sortOrder: 1 })];
    expect(applyGroupOrder(list, false, ['a', 'b', 'zz', 'a'])).toBe(list);
    expect(applyGroupOrder(list, false, [])).toBe(list);
  });

  it('conversation créée pendant le glisser : reste en tête', () => {
    const list = [c('a', 3, { sortOrder: 0 }), c('b', 2, { sortOrder: 1 }), c('new', 9)];
    const next = applyGroupOrder(list, false, ['b', 'a']);
    expect(ids(sortConversationsForHistory(next))).toEqual(['new', 'b', 'a']);
  });

  it('sérialisation JSON (synchro) : sortOrder conservé ; valeurs invalides ignorées', () => {
    const list = applyGroupOrder([c('a', 2), c('b', 1)], false, ['b', 'a']);
    const back = JSON.parse(JSON.stringify(list));
    expect(ids(sortConversationsForHistory(back))).toEqual(['b', 'a']);
    expect(normalizeSortOrder(2)).toBe(2);
    expect(normalizeSortOrder('2')).toBeUndefined();
    expect(normalizeSortOrder(NaN)).toBeUndefined();
    expect(normalizeSortOrder(undefined)).toBeUndefined();
  });
});

describe('dropIndexForPointer', () => {
  const rows = [{ y: 0, height: 40 }, { y: 40, height: 40 }, { y: 80, height: 40 }];
  it('choisit la ligne sous le pointeur, bornée', () => {
    expect(dropIndexForPointer(rows, -10)).toBe(0);
    expect(dropIndexForPointer(rows, 10)).toBe(0);
    expect(dropIndexForPointer(rows, 30)).toBe(1);
    expect(dropIndexForPointer(rows, 70)).toBe(2);
    expect(dropIndexForPointer(rows, 500)).toBe(2);
    expect(dropIndexForPointer([], 10)).toBe(0);
  });
});
