import { describe, it, expect, vi } from 'vitest';
import { composerStore } from '@/services/composerStore';

describe('composerStore', () => {
  it('notifie seulement les abonnés, et seulement si le texte change', () => {
    const l = vi.fn();
    const off = composerStore.subscribe(l);
    composerStore.set('a');
    composerStore.set('a');
    composerStore.set((prev) => prev + 'b');
    expect(composerStore.get()).toBe('ab');
    expect(l).toHaveBeenCalledTimes(2);
    off();
    composerStore.set('');
    expect(l).toHaveBeenCalledTimes(2);
    expect(composerStore.listenerCount()).toBe(0);
  });
});
