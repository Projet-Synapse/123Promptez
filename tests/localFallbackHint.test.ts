import { describe, expect, it } from 'vitest';
import { GEMINI_FALLBACK_HINT, LocalAIError, decideCloudFallback, withCloudFallback } from '@/services/localFallback';
import { timeoutMessage } from '@/services/localTimeouts';

const timeout = new LocalAIError('timeout', timeoutMessage('first', 600_000, true));
const key = 'AIzaXXXXXXXXXXXXXXXX';

describe('repli Gemini désactivé + délai dépassé', () => {
  it('le message propose d’activer le repli, sans le déclencher', () => {
    const d = decideCloudFallback(timeout, { userAborted: false, fallbackEnabled: false, apiKey: key });
    expect(d.fallback).toBe(false);
    expect(d.error?.message.startsWith(timeout.message)).toBe(true);
    expect(d.error?.message).toContain('Repli Gemini en cas d’échec');
    expect(d.error?.message).toContain('Paramètres ▸ Config IA ▸ IA locale');
    expect(d.error?.message.endsWith(GEMINI_FALLBACK_HINT)).toBe(true);
  });
  it('pas de proposition si le repli est activé, si l’arrêt vient de l’utilisatrice ou pour une autre erreur', () => {
    expect(decideCloudFallback(timeout, { userAborted: false, fallbackEnabled: true, apiKey: key })).toEqual({ fallback: true, error: null });
    expect(decideCloudFallback(timeout, { userAborted: true, fallbackEnabled: false })).toEqual({ fallback: false, error: null });
    const http = decideCloudFallback(new Error('IA locale HTTP 500 : x'), { userAborted: false, fallbackEnabled: false });
    expect(http.error).toBeNull();
    const net = decideCloudFallback(new TypeError('Failed to fetch'), { userAborted: false, fallbackEnabled: false });
    expect(net.error?.message).not.toContain('Repli Gemini');
  });
  it('comportement par défaut inchangé : withCloudFallback relance l’erreur, jamais d’appel cloud', async () => {
    let cloud = false;
    await expect(withCloudFallback({ local: async () => { throw timeout; }, cloud: async () => { cloud = true; return 'x'; }, fallbackEnabled: false, apiKey: key }))
      .rejects.toThrow(/aucun mot reçu/);
    expect(cloud).toBe(false);
  });
});
