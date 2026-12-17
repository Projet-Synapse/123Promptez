import { describe, expect, it, vi } from 'vitest';

import { buildHistorySnippet, memoryHistoryStart } from '@/services/simulationMemory';
import { TIME_MARKER_PREFIX } from '@/types/simulationClock';
import { makeSystemIndicator } from '@/services/systemIndicators';

vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const msg = (role: 'user' | 'assistant', content: string) => ({ role, content });

describe('passe mémoire incrémentale', () => {
  it('début de la passe : nouveaux messages + 2 de recouvrement', () => {
    expect(memoryHistoryStart(10, 16)).toBe(8);
    expect(memoryHistoryStart(1, 4)).toBe(0);
  });

  it('aucune passe encore, ou historique raccourci : les 8 derniers', () => {
    expect(memoryHistoryStart(0, 20)).toBe(12);
    expect(memoryHistoryStart(30, 20)).toBe(12);
    expect(memoryHistoryStart(0, 5)).toBe(0);
  });

  it('seuls les messages depuis sinceIndex sont envoyés', () => {
    const msgs = [msg('user', 'ANCIEN-1'), msg('assistant', 'ANCIEN-2'), msg('user', 'NOUVEAU-1'), msg('assistant', 'NOUVEAU-2')];
    const out = buildHistorySnippet(msgs, 7000, 2);
    expect(out).toContain('NOUVEAU-1');
    expect(out).toContain('NOUVEAU-2');
    expect(out).not.toContain('ANCIEN');
  });

  it('sans sinceIndex : comportement d’avant (tout dans le budget)', () => {
    const msgs = [msg('user', 'A'), msg('assistant', 'B')];
    expect(buildHistorySnippet(msgs)).toBe('JOUEUR: A\n\nNARRATION: B');
  });

  it('marqueurs de temps et indicateurs système jamais envoyés', () => {
    const msgs = [
      msg('user', 'Je dors.'),
      msg('assistant', `${TIME_MARKER_PREFIX}15 mars 2026 - 08:00`),
      msg('assistant', 'Le matin se lève.'),
      msg('assistant', makeSystemIndicator(['Mémoire mise à jour'])),
    ];
    const out = buildHistorySnippet(msgs);
    expect(out).not.toContain('⟦TEMPS⟧');
    expect(out).not.toContain('⟦SYSTÈME⟧');
    expect(out).toContain('Le matin se lève.');
  });

  it('le message le plus récent passe toujours, tronqué si besoin', () => {
    const long = 'x'.repeat(9000);
    const out = buildHistorySnippet([msg('user', 'court'), msg('assistant', long)], 7000, 0);
    expect(out.length).toBeLessThanOrEqual(7000);
    expect(out).toContain('NARRATION: xxx');
  });
});
