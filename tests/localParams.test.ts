import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOCAL_AI, LOCAL_KEEP_ALIVE, configuredNumCtx, localCompletion, localEndpoint } from '@/services/localAI';

const config = { ...DEFAULT_LOCAL_AI, enabled: true, narrativeModel: 'story', memoryModel: 'memory' };
const msgs = [{ role: 'user', content: 'Bonjour' }];
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function capture(cfg: typeof config, purpose: 'narrative' | 'memory' = 'narrative'): Promise<{ url: string; body: any }> {
  let out: { url: string; body: any } | undefined;
  globalThis.fetch = (async (url: any, init?: any) => {
    out = { url: String(url), body: JSON.parse(init.body) };
    return new Response(JSON.stringify(cfg.protocol === 'openai' ? { choices: [{ message: { content: 'ok' } }] } : { message: { content: 'ok' } }));
  }) as typeof fetch;
  await localCompletion({ config: cfg, purpose, messages: msgs, stream: false });
  return out!;
}

describe('Ollama : keep_alive et num_ctx', () => {
  it('keep_alive 30m à chaque appel, récit comme mémoire', async () => {
    expect(LOCAL_KEEP_ALIVE).toBe('30m');
    for (const p of ['narrative', 'memory'] as const) {
      const { url, body } = await capture(config, p);
      expect(url.endsWith('/api/chat')).toBe(true);
      expect(body.keep_alive).toBe('30m');
    }
  });
  it('num_ctx absent par défaut (valeur du serveur)', async () => {
    const { body } = await capture(config);
    expect('num_ctx' in body.options).toBe(false);
  });
  it('num_ctx renseigné : même valeur à chaque appel (récit et mémoire)', async () => {
    const c = { ...config, numCtx: 12288 };
    const a = await capture(c, 'narrative');
    const b = await capture(c, 'memory');
    const a2 = await capture(c, 'narrative');
    expect(a.body.options.num_ctx).toBe(12288);
    expect(b.body.options.num_ctx).toBe(12288);
    expect(a2.body.options.num_ctx).toBe(12288);
  });
  it('valeurs invalides ignorées', () => {
    expect(configuredNumCtx({ ...config, numCtx: 0 })).toBeUndefined();
    expect(configuredNumCtx({ ...config, numCtx: -5 })).toBeUndefined();
    expect(configuredNumCtx({ ...config, numCtx: 100 })).toBeUndefined();
    expect(configuredNumCtx({ ...config, numCtx: NaN as any })).toBeUndefined();
    expect(configuredNumCtx({ ...config, numCtx: 8192.4 })).toBe(8192);
    expect(configuredNumCtx({ ...config, numCtx: 9e9 })).toBe(1_048_576);
  });
});

describe('protocole OpenAI (Open WebUI, LM Studio, xAI)', () => {
  const owui = { ...config, protocol: 'openai' as const, url: 'http://192.168.1.45:3000/api', numCtx: 8192 };
  it('n’envoie ni keep_alive ni num_ctx (champs non standard)', async () => {
    const { url, body } = await capture(owui);
    expect(url).toBe('http://192.168.1.45:3000/api/v1/chat/completions');
    expect('keep_alive' in body).toBe(false);
    expect(JSON.stringify(body)).not.toContain('num_ctx');
  });
});

describe('localEndpoint', () => {
  it('adresse réellement appelée', () => {
    expect(localEndpoint(config)).toBe('http://localhost:11434/api/chat');
    expect(localEndpoint({ ...config, protocol: 'openai', url: 'http://localhost:1234/v1' })).toBe('http://localhost:1234/v1/chat/completions');
    expect(localEndpoint({ ...config, protocol: 'openai', url: 'http://192.168.1.45:3000/api' })).toBe('http://192.168.1.45:3000/api/v1/chat/completions');
  });
});
