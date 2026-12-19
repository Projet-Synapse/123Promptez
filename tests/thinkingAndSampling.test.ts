import { afterEach, describe, expect, it, vi } from 'vitest';
import { createThinkStreamParser, extractReasoningDelta, extractThinkingFromText } from '@/services/thinkingParser';
import { DEFAULT_LOCAL_AI, localCompletion } from '@/services/localAI';
import { streamOllamaChat } from '@/services/ollamaService';
import { sendChatMessage } from '@/services/chatService';

vi.mock('@/services/agentCapabilities', () => ({ buildCapabilitiesPrompt: () => '', buildWorkspaceContextPrompt: () => '' }));
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function sseResponse(lines: string[]): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(ctrl) {
      for (const line of lines) ctrl.enqueue(enc.encode(line + '\n'));
      ctrl.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function makeBot(overrides: Partial<any> = {}): any {
  return {
    id: 'bot-1',
    name: 'TestBot',
    description: '',
    avatarColor: '#9B59B6',
    apiKey: '',
    kbSources: [],
    faqItems: [],
    agentTools: [],
    connectedApps: [],
    customAgents: [],
    llmConfig: {
      model: 'claude-sonnet-5',
      temperature: 0.6,
      maxTokens: 4096,
      topP: 1,
      systemPrompt: 'Tu es un narrateur.',
      streaming: false,
      localAI: {
        ...DEFAULT_LOCAL_AI,
        enabled: true,
        protocol: 'openai',
        url: 'http://192.168.1.45:3000/api',
        narrativeModel: 'murphy',
        memoryModel: 'murphy',
      },
      ...overrides,
    },
  };
}

const dummyWorkspace: any = {
  id: 'ws-1',
  name: 'RP',
  systemPrompt: 'Monde test.',
  kbSources: [],
  faqItems: [],
  modes: [],
  conversations: [],
};

describe('thinkingParser — balises <think>…</think>', () => {
  it('sépare un bloc <think> complet du texte de la scène', () => {
    const res = extractThinkingFromText('<think>Plan de scène</think>\n\nLe couloir est sombre.');
    expect(res.thinking).toBe('Plan de scène');
    expect(res.content).toBe('Le couloir est sombre.');
  });

  it('gère les balises <think> et </think> découpées entre plusieurs chunks en streaming', () => {
    const parser = createThinkStreamParser();
    const chunks = ['<th', 'ink>Je vérifie ', 'le décor.</th', 'ink>\n\n', 'Une porte ', 'grince.'];
    const contentSteps: string[] = [];
    const thinkingSteps: string[] = [];
    for (const c of chunks) {
      const r = parser.pushContent(c);
      if (r.thinkingChanged) thinkingSteps.push(parser.thinking);
      if (r.contentChanged) contentSteps.push(parser.content);
    }
    const done = parser.finish();
    expect(done.thinking).toBe('Je vérifie le décor.');
    expect(done.content).toBe('Une porte grince.');
    expect(thinkingSteps.length).toBeGreaterThan(0);
    expect(contentSteps.every((s) => !s.includes('<think') && !s.includes('</think'))).toBe(true);
  });

  it('garde un bloc <think> non fermé dans thinking sans fuiter dans content', () => {
    const parser = createThinkStreamParser();
    parser.pushContent('<think>Réflexion interrompue avant la fin');
    const done = parser.finish();
    expect(done.thinking).toBe('Réflexion interrompue avant la fin');
    expect(done.content).toBe('');
  });

  it('préserve les chevrons normaux (<<<char:…>>>, a < b, < final) et gère plusieurs blocs', () => {
    const parser = createThinkStreamParser();
    parser.pushContent('<THINK>Étape 1</THINK>\n<<<char:Homelander>>>\n« a < b »<think>Étape 2</think> <');
    const done = parser.finish();
    expect(done.thinking).toBe('Étape 1\n\nÉtape 2');
    expect(done.content).toBe('<<<char:Homelander>>>\n« a < b » <');
  });

  it('extrait reasoning_content / reasoning (OpenAI) et message.thinking (Ollama)', () => {
    expect(extractReasoningDelta({ choices: [{ delta: { reasoning_content: 'abc' } }] }, 'openai')).toBe('abc');
    expect(extractReasoningDelta({ choices: [{ delta: { reasoning: 'def' } }] }, 'openai')).toBe('def');
    expect(extractReasoningDelta({ choices: [{ message: { reasoning_content: 'ghi' } }] }, 'openai')).toBe('ghi');
    expect(extractReasoningDelta({ choices: [{ message: { reasoning: 'jkl' } }] }, 'openai')).toBe('jkl');
    expect(extractReasoningDelta({ message: { thinking: 'mno' } }, 'ollama')).toBe('mno');
  });
});

describe('localCompletion — thinking et paramètres', () => {
  const openaiCfg = { ...DEFAULT_LOCAL_AI, enabled: true, protocol: 'openai' as const, url: 'http://192.168.1.45:3000/api', narrativeModel: 'murphy', memoryModel: 'murphy' };
  const ollamaCfg = { ...DEFAULT_LOCAL_AI, enabled: true, protocol: 'ollama' as const, narrativeModel: 'qwen3', memoryModel: 'qwen3' };

  it('Ollama : ne force pas think:false pour purpose=narrative, mais le garde pour purpose=memory', async () => {
    const bodies: any[] = [];
    globalThis.fetch = (async (_url: any, init?: any) => {
      bodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ message: { content: '{"ok":true}' } }));
    }) as typeof fetch;

    await localCompletion({ config: ollamaCfg, purpose: 'narrative', messages: [{ role: 'user', content: 'Hi' }], stream: false });
    await localCompletion({ config: ollamaCfg, purpose: 'memory', messages: [{ role: 'user', content: 'Hi' }], stream: false, json: true });

    expect('think' in bodies[0]).toBe(false);
    expect(bodies[1].think).toBe(false);
  });

  it('OpenAI stream : extrait delta.reasoning_content et garde content propre', async () => {
    globalThis.fetch = (async () => sseResponse([
      'data: ' + JSON.stringify({ choices: [{ delta: { reasoning_content: 'Analyse ' } }] }),
      'data: ' + JSON.stringify({ choices: [{ delta: { reasoning_content: 'du décor.' } }] }),
      'data: ' + JSON.stringify({ choices: [{ delta: { content: 'Il avance.' } }] }),
      'data: [DONE]',
    ])) as typeof fetch;

    const thoughts: string[] = [];
    const tokens: string[] = [];
    const out = await localCompletion({
      config: openaiCfg,
      purpose: 'narrative',
      messages: [{ role: 'user', content: 'Suite' }],
      stream: true,
      onThinking: (t) => thoughts.push(t),
      onToken: (t) => tokens.push(t),
    });

    expect(out).toBe('Il avance.');
    expect(thoughts[thoughts.length - 1]).toBe('Analyse du décor.');
    expect(tokens[tokens.length - 1]).toBe('Il avance.');
  });

  it('OpenAI stream : extrait delta.reasoning et balises <think> découpées dans delta.content', async () => {
    globalThis.fetch = (async () => sseResponse([
      'data: ' + JSON.stringify({ choices: [{ delta: { reasoning: 'Piste A.' } }] }),
      'data: ' + JSON.stringify({ choices: [{ delta: { content: '<th' } }] }),
      'data: ' + JSON.stringify({ choices: [{ delta: { content: 'ink>Piste B.</th' } }] }),
      'data: ' + JSON.stringify({ choices: [{ delta: { content: 'ink>\n\nLe silence retombe.' } }] }),
      'data: [DONE]',
    ])) as typeof fetch;

    let lastThought = '';
    const out = await localCompletion({
      config: openaiCfg,
      purpose: 'narrative',
      messages: [{ role: 'user', content: 'Suite' }],
      stream: true,
      onThinking: (t) => { lastThought = t; },
    });

    expect(out).toBe('Le silence retombe.');
    expect(lastThought).toBe('Piste A.\n\nPiste B.');
  });

  it('OpenAI non-stream : extrait message.reasoning_content et message.reasoning', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      choices: [{ message: { reasoning_content: 'Réflexion structurée', content: 'Réponse propre.' } }],
    }))) as typeof fetch;

    let lastThought = '';
    const out = await localCompletion({
      config: openaiCfg,
      purpose: 'narrative',
      messages: [{ role: 'user', content: 'Suite' }],
      stream: false,
      onThinking: (t) => { lastThought = t; },
    });

    expect(out).toBe('Réponse propre.');
    expect(lastThought).toBe('Réflexion structurée');
  });

  it('OpenAI stream : fallback JSON complet (Open WebUI non-stream) extrait message.reasoning', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      choices: [{ message: { reasoning: 'Plan interne', content: 'Scène finale.' } }],
    }))) as typeof fetch;

    let lastThought = '';
    const out = await localCompletion({
      config: openaiCfg,
      purpose: 'narrative',
      messages: [{ role: 'user', content: 'Suite' }],
      stream: true,
      onThinking: (t) => { lastThought = t; },
    });

    expect(out).toBe('Scène finale.');
    expect(lastThought).toBe('Plan interne');
  });

  it('Ollama stream : extrait message.thinking et sépare <think> dans message.content', async () => {
    globalThis.fetch = (async () => sseResponse([
      JSON.stringify({ message: { thinking: 'Pensée Ollama.' } }),
      JSON.stringify({ message: { content: 'Texte visible.' } }),
    ])) as typeof fetch;

    let lastThought = '';
    const out = await localCompletion({
      config: ollamaCfg,
      purpose: 'narrative',
      messages: [{ role: 'user', content: 'Suite' }],
      stream: true,
      onThinking: (t) => { lastThought = t; },
    });

    expect(out).toBe('Texte visible.');
    expect(lastThought).toBe('Pensée Ollama.');
  });

  it('streamOllamaChat : sépare <think>…</think> dans message.content', async () => {
    globalThis.fetch = (async () => sseResponse([
      JSON.stringify({ message: { content: '<think>Raisonnement ' } }),
      JSON.stringify({ message: { content: 'local</think>\n\nScène Ollama.' } }),
    ])) as typeof fetch;

    let lastThought = '';
    const out = await streamOllamaChat({
      model: 'qwen3',
      messages: [{ role: 'user', content: 'Suite' }],
      onThinking: (t) => { lastThought = t; },
    });

    expect(out).toBe('Scène Ollama.');
    expect(lastThought).toBe('Raisonnement local');
  });

  it('erreur explicite si le modèle s’arrête dans <think> sans réponse finale', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      choices: [{ message: { content: '<think>Je réfléchis encore...' } }],
    }))) as typeof fetch;

    await expect(localCompletion({
      config: openaiCfg,
      purpose: 'narrative',
      messages: [{ role: 'user', content: 'Suite' }],
      stream: false,
    })).rejects.toThrow(/réflexion/i);
  });
});

describe('sendChatMessage en roleplay — paramètres propres et historique sans réflexion', () => {
  it('respecte la température configurée et n’envoie aucune frequency_penalty / repeat_penalty (OpenAI)', async () => {
    let capturedBody: any;
    globalThis.fetch = (async (_url: any, init?: any) => {
      capturedBody = JSON.parse(init.body);
      return new Response(JSON.stringify({
        choices: [{ message: { reasoning_content: 'Plan secret', content: 'La pièce est calme.' } }],
      }));
    }) as typeof fetch;

    let receivedThinking = '';
    const historyWithThinking: any[] = [
      { id: 'm1', role: 'user', content: 'J’ouvre la porte.', timestamp: new Date() },
      { id: 'm2', role: 'assistant', content: 'Il ne bouge pas.', thinking: 'ANCIENNE RÉFLEXION PRIVÉE', timestamp: new Date() },
    ];

    const reply = await sendChatMessage(
      'Je retiens mon souffle.',
      historyWithThinking,
      makeBot({ temperature: 0.6 }),
      dummyWorkspace,
      undefined,
      null,
      [],
      '',
      undefined,
      {
        roleplay: { volatile: '' },
        onThinking: (t) => { receivedThinking = t; },
      },
    );

    expect(reply).toBe('La pièce est calme.');
    expect(receivedThinking).toBe('Plan secret');
    expect(capturedBody.temperature).toBe(0.6);
    expect('frequency_penalty' in capturedBody).toBe(false);
    expect('repeat_penalty' in capturedBody).toBe(false);

    // L'historique envoyé au tour suivant ne contient JAMAIS le champ thinking ni son texte.
    const serialized = JSON.stringify(capturedBody.messages);
    expect(serialized).not.toContain('ANCIENNE RÉFLEXION PRIVÉE');
    for (const m of capturedBody.messages) {
      expect(Object.keys(m).sort()).toEqual(['content', 'role']);
    }
  });

  it('respecte la température et n’envoie pas repeat_penalty sur Ollama (localAI et ollamaService)', async () => {
    const bodies: any[] = [];
    globalThis.fetch = (async (_url: any, init?: any) => {
      bodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ message: { content: 'Réponse Ollama.' } }));
    }) as typeof fetch;

    // 1) localAI protocole Ollama
    await sendChatMessage(
      'Tour 1',
      [],
      makeBot({
        temperature: 0.55,
        localAI: { ...DEFAULT_LOCAL_AI, enabled: true, protocol: 'ollama', narrativeModel: 'qwen3', memoryModel: 'qwen3' },
      }),
      dummyWorkspace,
      undefined,
      null,
      [],
      '',
      undefined,
      { roleplay: { volatile: '' } },
    );

    // 2) ollamaService (ollama:qwen3)
    await sendChatMessage(
      'Tour 2',
      [],
      makeBot({
        model: 'ollama:qwen3',
        temperature: 0.65,
        localAI: { ...DEFAULT_LOCAL_AI, enabled: false },
      }),
      dummyWorkspace,
      undefined,
      null,
      [],
      '',
      undefined,
      { roleplay: { volatile: '' } },
    );

    expect(bodies[0].options.temperature).toBe(0.55);
    expect('repeat_penalty' in bodies[0].options).toBe(false);
    expect('think' in bodies[0]).toBe(false);

    expect(bodies[1].options.temperature).toBe(0.65);
    expect('repeat_penalty' in bodies[1].options).toBe(false);
  });
});
