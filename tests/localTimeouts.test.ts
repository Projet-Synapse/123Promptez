import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TIMEOUT_SEC,
  TimeoutWatchdog,
  formatDuration,
  resolveTimeouts,
  timeoutMessage,
} from '@/services/localTimeouts';
import { DEFAULT_LOCAL_AI, localCompletion } from '@/services/localAI';
import { LocalAIError, classifyLocalError, decideCloudFallback, describeLocalError } from '@/services/localFallback';

describe('resolveTimeouts', () => {
  it('défauts : premier mot 10 min, silence 2 min, total 30 min', () => {
    expect(resolveTimeouts()).toEqual({ firstMs: 600_000, idleMs: 120_000, totalMs: 1_800_000 });
    expect(DEFAULT_TIMEOUT_SEC).toEqual({ firstToken: 600, idle: 120, total: 1800 });
  });
  it('valeurs invalides → défauts ; bornées', () => {
    expect(resolveTimeouts({ firstTokenTimeoutSec: -3, idleTimeoutSec: NaN as any })).toEqual(resolveTimeouts());
    expect(resolveTimeouts({ idleTimeoutSec: 1 }).idleMs).toBe(15_000);
    expect(resolveTimeouts({ totalTimeoutSec: 99999 }).totalMs).toBe(7_200_000);
  });
  it('formatDuration', () => {
    expect(formatDuration(45_000)).toBe('45 s');
    expect(formatDuration(600_000)).toBe('10 min');
  });
});

describe('messages', () => {
  it('chaque délai explique quoi régler ; sans streaming, le message le dit', () => {
    expect(timeoutMessage('first', 600_000, true)).toContain('Attente du premier mot');
    expect(timeoutMessage('idle', 120_000, true)).toContain('Silence maximal');
    expect(timeoutMessage('total', 1_800_000, true)).toContain('Durée totale maximale');
    const m = timeoutMessage('total', 1_800_000, false);
    expect(m).toContain('Sans streaming');
    expect(m).toContain('rien n’arrive avant la fin');
  });
  it('le message n’est enrobé qu’une fois, repli désactivé comme sans clé', () => {
    const e = new LocalAIError('timeout', timeoutMessage('first', 600_000, true));
    expect(describeLocalError(e, 'timeout')).toBe(e.message);
    const d = decideCloudFallback(e, { userAborted: false, fallbackEnabled: false });
    expect(d.error?.message.startsWith(e.message)).toBe(true);
    expect((d.error?.message.match(/IA locale :/g) ?? []).length).toBe(1);
    const d2 = decideCloudFallback(e, { userAborted: false, fallbackEnabled: true, apiKey: '' });
    expect((d2.error?.message.match(/délai dépassé/g) ?? []).length).toBe(0);
    expect(d2.error?.message.startsWith(e.message)).toBe(true);
  });
  it('erreur réseau : pas de double « injoignable »', () => {
    const net = new LocalAIError('network', describeLocalError(new TypeError('Failed to fetch'), 'network'));
    const d = decideCloudFallback(net, { userAborted: false, fallbackEnabled: false });
    expect((d.error?.message.match(/injoignable/g) ?? []).length).toBe(1);
  });
});

describe('TimeoutWatchdog', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const t = { firstMs: 1000, idleMs: 200, totalMs: 5000 };

  it('streaming : le silence repart à chaque morceau, une réponse vivante n’est pas coupée', () => {
    const fired: string[] = [];
    const w = new TimeoutWatchdog(t, true, (k) => fired.push(k));
    w.start();
    vi.advanceTimersByTime(900);
    w.touch();
    for (let i = 0; i < 20; i++) { vi.advanceTimersByTime(150); w.touch(); }
    expect(fired).toEqual([]);
    w.stop();
  });
  it('streaming : premier mot trop long → « first » ; silence trop long → « idle »', () => {
    let fired: string[] = [];
    let w = new TimeoutWatchdog(t, true, (k) => fired.push(k));
    w.start(); vi.advanceTimersByTime(1001);
    expect(fired).toEqual(['first']);
    fired = [];
    w = new TimeoutWatchdog(t, true, (k) => fired.push(k));
    w.start(); vi.advanceTimersByTime(500); w.touch(); vi.advanceTimersByTime(201);
    expect(fired).toEqual(['idle']);
  });
  it('plafond total même si des morceaux arrivent', () => {
    const fired: string[] = [];
    const w = new TimeoutWatchdog(t, true, (k) => fired.push(k));
    w.start();
    for (let i = 0; i < 40; i++) { vi.advanceTimersByTime(150); w.touch(); }
    expect(fired).toEqual(['total']);
  });
  it('sans streaming : seul le plafond total s’applique', () => {
    const fired: string[] = [];
    const w = new TimeoutWatchdog(t, false, (k) => fired.push(k));
    w.start(); vi.advanceTimersByTime(4900);
    expect(fired).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(fired).toEqual(['total']);
  });
  it('un seul déclenchement', () => {
    const fired: string[] = [];
    const w = new TimeoutWatchdog(t, true, (k) => fired.push(k));
    w.start(); vi.advanceTimersByTime(10_000);
    expect(fired.length).toBe(1);
  });
});

describe('localCompletion avec délais', () => {
  const config = { ...DEFAULT_LOCAL_AI, enabled: true, narrativeModel: 'story', memoryModel: 'memory' };
  const msgs = [{ role: 'user', content: 'Bonjour' }];
  const realFetch = globalThis.fetch;
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); globalThis.fetch = realFetch; });

  /** fetch qui n'aboutit jamais, mais respecte l'arrêt demandé par le signal. */
  const hang = () => {
    globalThis.fetch = ((_u: any, init?: any) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => { const e = new Error('signal is aborted without reason'); e.name = 'AbortError'; rej(e); });
    })) as typeof fetch;
  };

  it('aucun mot : erreur « premier mot » explicite, sans « signal is aborted »', async () => {
    hang();
    const p = localCompletion({ config: { ...config, firstTokenTimeoutSec: 60, totalTimeoutSec: 600 }, purpose: 'narrative', messages: msgs });
    const out = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(61_000);
    const e = await out;
    expect(e).toBeInstanceOf(LocalAIError);
    expect(e.kind).toBe('timeout');
    expect(e.message).toContain('aucun mot reçu après 60 s');
    expect(e.message).not.toContain('signal is aborted');
    expect((e.message.match(/IA locale :/g) ?? []).length).toBe(1);
  });

  it('sans streaming : le plafond total s’applique et le message explique', async () => {
    hang();
    const p = localCompletion({ config: { ...config, totalTimeoutSec: 120 }, purpose: 'narrative', messages: msgs, stream: false });
    const out = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(121_000);
    const e = await out;
    expect(e.kind).toBe('timeout');
    expect(e.message).toContain('Sans streaming');
  });

  it('streaming lent mais vivant : jamais coupé, même au-delà de l’ancien délai de 5 min', async () => {
    const enc = new TextEncoder();
    let n = 0;
    let timer: any;
    const rs = new ReadableStream({
      start(c) {
        timer = setInterval(() => {
          n++;
          c.enqueue(enc.encode(JSON.stringify({ message: { content: 'mot ' } }) + '\n'));
          if (n === 40) { clearInterval(timer); c.enqueue(enc.encode(JSON.stringify({ message: { content: 'fin' }, done: true }) + '\n')); c.close(); }
        }, 10_000);
      },
    });
    globalThis.fetch = (async () => new Response(rs)) as typeof fetch;
    const p = localCompletion({ config: { ...config, idleTimeoutSec: 30 }, purpose: 'narrative', messages: msgs });
    const out = p.then((v) => v, (e) => e);
    await vi.advanceTimersByTimeAsync(41 * 10_000);
    const v = await out;
    expect(typeof v).toBe('string');
    expect(v.endsWith('fin')).toBe(true);
    expect(n * 10).toBeGreaterThan(300); // 400 s de génération > 5 min
  });

  it('flux qui se fige : « silence maximal »', async () => {
    const enc = new TextEncoder();
    let ctrl: ReadableStreamDefaultController<Uint8Array>;
    const rs = new ReadableStream<Uint8Array>({ start(c) { ctrl = c; c.enqueue(enc.encode(JSON.stringify({ message: { content: 'début' } }) + '\n')); } });
    globalThis.fetch = ((_u: any, init?: any) => new Promise((res) => {
      // Comme un vrai fetch : l'arrêt du signal fait échouer la lecture du flux.
      init?.signal?.addEventListener('abort', () => { const e = new Error('signal is aborted without reason'); e.name = 'AbortError'; ctrl.error(e); });
      res(new Response(rs));
    })) as typeof fetch;
    const out = localCompletion({ config: { ...config, idleTimeoutSec: 30 }, purpose: 'narrative', messages: msgs }).then((v) => v, (e) => e);
    await vi.advanceTimersByTimeAsync(31_000);
    const e = await out;
    expect(classifyLocalError(e, false)).toBe('timeout');
    expect(e).toBeInstanceOf(LocalAIError);
    expect(e.message).toContain('plus rien reçu depuis 30 s');
  });

  it('arrêt demandé par la joueuse : pas traité comme un délai', async () => {
    hang();
    const ac = new AbortController();
    const out = localCompletion({ config, purpose: 'narrative', messages: msgs, signal: ac.signal }).then((v) => v, (e) => e);
    ac.abort();
    await vi.advanceTimersByTimeAsync(10);
    const e = await out;
    expect(e).not.toBeInstanceOf(LocalAIError);
  });

  it('Android : sans module de streaming natif, requête complète (stream:false)', async () => {
    let sent: any;
    globalThis.fetch = (async (_u: any, init?: any) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ message: { content: 'ok' } })); }) as typeof fetch;
    const v = await localCompletion({ config, purpose: 'narrative', messages: msgs, android: true });
    expect(v).toBe('ok');
    expect(sent.stream).toBe(false);
  });

  it('OpenAI / Open WebUI : réponse JSON complète malgré stream:true', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Bonjour complet' } }] }))) as typeof fetch;
    const v = await localCompletion({ config: { ...config, protocol: 'openai', url: 'http://192.168.1.45:3000/api' }, purpose: 'narrative', messages: msgs });
    expect(v).toBe('Bonjour complet');
  });
});
