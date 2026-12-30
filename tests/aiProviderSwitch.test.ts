import fs from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOCAL_AI } from '@/services/localAI';
import { sendChatMessage } from '@/services/chatService';
import { completeOnce } from '@/services/simulationMemory';
import { normalizeGeminiModel, switchAIProvider } from '@/services/aiProvider';
import { stripSecrets, applySecrets } from '@/services/secretStore';
import { LLM_MODELS } from '@/constants/config';

const mocks = vi.hoisted(() => ({
  supabase: {
    supabaseUrl: 'https://example.supabase.co',
    supabaseKey: 'public-test-key',
    auth: { getSession: async () => ({ data: { session: { access_token: 'session-test' } } }) },
  },
}));
vi.mock('@/services/agentCapabilities', () => ({ buildCapabilitiesPrompt: () => '', buildWorkspaceContextPrompt: () => '' }));
vi.mock('@/template', () => ({ getSupabaseClient: () => mocks.supabase }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));
vi.mock('expo-secure-store', () => ({}));

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const local = {
  ...DEFAULT_LOCAL_AI, enabled: true, protocol: 'openai' as const,
  url: 'http://192.168.1.45:3000/api', narrativeModel: 'murphy', memoryModel: 'murphy',
  apiKey: 'local-test-key', fallbackGemini: false,
};
const geminiKey = 'AIza-test-key-only';

function bot(llmConfig: any): any {
  return {
    id: 'bot', name: 'Test', description: '', apiKey: geminiKey,
    kbSources: [], faqItems: [], agentTools: [], connectedApps: [], customAgents: [],
    llmConfig,
  };
}
const initial = { model: 'claude-sonnet-5', temperature: 0.6, maxTokens: 4096, topP: 1, systemPrompt: '', streaming: false, localAI: local };
const workspace: any = { id: 'ws', name: 'RP', systemPrompt: '', kbSources: [], faqItems: [], modes: [], conversations: [] };

function loadEdge() {
  let handler: (req: Request) => Promise<Response>;
  const source = fs.readFileSync('supabase/functions/chat/index.ts', 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }).outputText;
  const fn = new Function('Deno', 'fetch', js);
  fn({ serve: (h: any) => { handler = h; }, env: { get: () => undefined } }, (url: any, init: any) => globalThis.fetch(url, init));
  return handler!;
}

function server() {
  const edge = loadEdge();
  const calls: { url: string; body: any; headers: any }[] = [];
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url);
    calls.push({ url: u, body: JSON.parse(init.body), headers: init.headers });
    if (u.startsWith('https://example.supabase.co/functions/v1/chat')) {
      return edge(new Request(u, { method: 'POST', body: init.body }));
    }
    if (u.startsWith('https://generativelanguage.googleapis.com/')) {
      return new Response('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Réponse Gemini' }] } }] }) + '\r\n\r\n', { status: 200 });
    }
    if (u.startsWith('http://192.168.1.45:3000/')) {
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Réponse Murphy' } }] }));
    }
    throw new Error('Appel inattendu : ' + u);
  }) as typeof fetch;
  return { edge, calls };
}

describe('bascule IA locale / Gemini', () => {
  it('choisit Gemini même si le modèle cloud enregistré est Claude, puis rétablit Murphy', () => {
    const before = structuredClone(initial);
    const gemini = { ...initial, ...switchAIProvider(initial, 'gemini') };
    expect(gemini.model).toBe('gemini-helium');
    expect(gemini.localAI).toEqual({ ...local, enabled: false });
    const back = { ...gemini, ...switchAIProvider(gemini, 'local') };
    expect(back.localAI).toEqual(local);
    expect(back.model).toBe('gemini-helium');
    expect(initial).toEqual(before);

    const synced = stripSecrets(bot(gemini));
    expect(JSON.stringify(synced)).not.toContain(geminiKey);
    expect(JSON.stringify(synced)).not.toContain(local.apiKey);
    const restored: any = applySecrets(synced, { apiKey: geminiKey, xaiKey: local.apiKey });
    expect(restored.apiKey).toBe(geminiKey);
    expect(restored.llmConfig.localAI.apiKey).toBe(local.apiKey);
  });

  it('conserve le modèle Lite choisi et remplace les anciens identifiants Gemini', () => {
    expect(switchAIProvider({ model: 'gemini-3.5-flash-lite' }, 'gemini')).toEqual({ model: 'gemini-3.5-flash-lite' });
    expect(switchAIProvider({ model: 'gemini-2.5-flash' }, 'gemini')).toEqual({ model: 'gemini-helium' });
    expect(normalizeGeminiModel('claude-sonnet-5')).toBe('claude-sonnet-5');
    expect(switchAIProvider({ model: 'claude-sonnet-5' }, 'local')).toEqual({});
    expect(LLM_MODELS.filter(m => m.provider === 'Google').map(m => m.id)).toEqual(['gemini-helium', 'gemini-3.5-flash-lite']);
  });

  it('envoie le chat et la mémoire au bon fournisseur, avec la clé séparée', async () => {
    const { calls } = server();
    const gemini = { ...initial, ...switchAIProvider(initial, 'gemini') };
    const history: any[] = [
      { role: 'user', content: 'Bonjour' },
      { role: 'assistant', content: 'Salut' },
    ];

    const g = await sendChatMessage('Suite', history, bot(gemini), workspace, undefined, null, [], '');
    expect(g).toBe('Réponse Gemini');
    expect(calls.map(c => c.url)).toEqual([
      'https://example.supabase.co/functions/v1/chat',
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:streamGenerateContent?alt=sse',
    ]);
    expect(calls[1].headers['x-goog-api-key']).toBe(geminiKey);
    expect(calls[1].body.contents.map((c: any) => c.role)).toEqual(['user', 'model', 'user']);
    expect(calls[1].body.generationConfig).toEqual({ maxOutputTokens: 16384, thinkingConfig: { thinkingLevel: 'medium' } });

    calls.length = 0;
    await completeOnce({ model: gemini.model, apiKey: geminiKey, system: 'Mémoire', user: 'Texte', jsonMode: true, localAI: gemini.localAI });
    expect(calls[1].body.generationConfig).toEqual({
      maxOutputTokens: 4096, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' },
    });

    calls.length = 0;
    const back = { ...gemini, ...switchAIProvider(gemini, 'local') };
    const m = await sendChatMessage('Suite', history, bot(back), workspace, undefined, null, [], '');
    expect(m).toBe('Réponse Murphy');
    await completeOnce({ model: back.model, apiKey: geminiKey, system: 'Mémoire', user: 'Texte', localAI: back.localAI });
    expect(calls).toHaveLength(2);
    for (const c of calls) {
      expect(c.url.startsWith('http://192.168.1.45:3000/')).toBe(true);
      expect(c.headers.Authorization).toBe('Bearer ' + local.apiKey);
      expect(JSON.stringify(c)).not.toContain(geminiKey);
    }
  });

  it('adapte les requêtes des anciennes versions installées et le mode Réfléchie', async () => {
    const { edge, calls } = server();
    for (const [model, expected] of [
      ['gemini-2.5-flash', 'gemini-helium'],
      ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'],
      ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite'],
    ]) {
      calls.length = 0;
      const res = await edge(new Request('https://example.supabase.co', {
        method: 'POST',
        body: JSON.stringify({ model, apiKey: geminiKey, temperature: 0.7, thinking: true, messages: [{ role: 'user', content: 'Bonjour' }] }),
      }));
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('Réponse Gemini');
      expect(calls[0].url).toContain('/models/' + expected + ':');
      expect(calls[0].body.generationConfig.temperature).toBeUndefined();
      expect(calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'high', includeThoughts: true });
    }
  });

  it('refuse Gemini sans clé personnelle avant tout appel', async () => {
    const { edge, calls } = server();
    const res = await edge(new Request('https://example.supabase.co', {
      method: 'POST', body: JSON.stringify({ model: 'gemini-helium', messages: [{ role: 'user', content: 'Bonjour' }] }),
    }));
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('Paramètres ▸ Config IA');
    const gemini = { ...initial, ...switchAIProvider(initial, 'gemini') };
    await expect(sendChatMessage('Bonjour', [], { ...bot(gemini), apiKey: '' }, workspace, undefined, null, [], '')).rejects.toThrow('Aucune clé Gemini');
    expect(calls).toHaveLength(0);
  });
});
