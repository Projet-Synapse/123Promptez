import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOCAL_AI, localCompletion } from '@/services/localAI';
import { withCloudFallback } from '@/services/localFallback';

// Reproduit : Open WebUI (protocole OpenAI) envoie le début de la réponse, puis
// la connexion casse. Avant : le repli Gemini effaçait le texte (onToken('')) et
// la génération repartait de zéro ; sans repli, le texte était jeté.
describe('flux Open WebUI coupé en cours de réponse', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  const brokenStream = () => {
    const enc = new TextEncoder();
    let n = 0;
    return new ReadableStream<Uint8Array>({
      pull(c) {
        n++;
        if (n === 1) c.enqueue(enc.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: 'Homelander sourit. ' } }] }) + '\n\n'));
        else if (n === 2) c.enqueue(enc.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: '« You really think »' } }] }) + '\n\n'));
        else c.error(new TypeError('network error'));
      },
    });
  };

  for (const fallbackEnabled of [true, false]) {
    it(`repli Gemini ${fallbackEnabled ? 'activé' : 'désactivé'} : le texte déjà reçu est conservé et jamais effacé`, async () => {
      globalThis.fetch = (async () => new Response(brokenStream())) as typeof fetch;
      const shown: string[] = [];
      let partial = '';
      let cloudCalled = false;
      const config = { ...DEFAULT_LOCAL_AI, enabled: true, protocol: 'openai' as const, url: 'http://192.168.1.45:3000/api', narrativeModel: '57b' };
      const onToken = (t: string) => { partial = t || partial; shown.push(t); };
      const out = await withCloudFallback({
        local: () => localCompletion({ config, purpose: 'narrative', messages: [{ role: 'user', content: 'Salut' }], onToken }),
        cloud: async () => { cloudCalled = true; return 'réponse Gemini'; },
        fallbackEnabled, apiKey: 'AIzaXXXXXXXXXXXX',
        partialText: () => partial,
      });
      expect(out).toBe('Homelander sourit. « You really think »');
      expect(cloudCalled).toBe(false);
      expect(shown).not.toContain('');
    });
  }
});
