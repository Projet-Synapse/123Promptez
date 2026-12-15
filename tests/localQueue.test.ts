import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCAL_AI } from '@/services/localAI';
import { LocalAIError, withCloudFallback } from '@/services/localFallback';
import { LocalQueueCancelled, beginNarration, memoryModelWarning, runBackground, serverKey } from '@/services/localQueue';

const cfg = { ...DEFAULT_LOCAL_AI, enabled: true, url: 'http://192.168.1.45:3000/api', protocol: 'openai' as const };
const tick = () => new Promise(r => setTimeout(r, 0));
const never = (signal: AbortSignal) => new Promise<string>((_, rej) => signal.addEventListener('abort', () => rej(new DOMException('x', 'AbortError'))));

describe('serverKey', () => {
  it('normalise l’URL, vide si désactivé / invalide / cloud xAI', () => {
    expect(serverKey(cfg)).toBe(serverKey({ ...cfg, url: 'HTTP://192.168.1.45:3000/api/' }));
    expect(serverKey({ ...cfg, enabled: false })).toBe('');
    expect(serverKey({ ...cfg, url: 'pas une url' })).toBe('');
    expect(serverKey({ ...cfg, url: 'https://api.x.ai' })).toBe('');
    expect(serverKey(undefined)).toBe('');
  });
});

describe('file d’attente récit / mémoire', () => {
  it('une passe de fond démarre aussitôt quand aucun récit ne tourne', async () => {
    await expect(runBackground('srv-a', async () => 'ok')).resolves.toBe('ok');
  });
  it('la passe de fond ATTEND la fin du récit (jamais en même temps)', async () => {
    const end = beginNarration('srv-b');
    let started = false;
    const p = runBackground('srv-b', async () => { started = true; return 'mem'; });
    await tick(); await tick();
    expect(started).toBe(false);
    end();
    await expect(p).resolves.toBe('mem');
    expect(started).toBe(true);
  });
  it('récits imbriqués (relance, outils) : la passe attend le dernier', async () => {
    const a = beginNarration('srv-c');
    const b = beginNarration('srv-c');
    let started = false;
    const p = runBackground('srv-c', async () => { started = true; return 1; });
    a(); a(); await tick();
    expect(started).toBe(false);
    b(); await p;
    expect(started).toBe(true);
  });
  it('un récit qui démarre ANNULE la passe en cours (LocalQueueCancelled), sans repli Gemini', async () => {
    let cloud = false;
    const p = runBackground('srv-d', (signal) => withCloudFallback({
      local: () => never(signal), cloud: async () => { cloud = true; return 'cloud'; },
      fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXXXXXX', signal,
    }));
    await tick();
    const end = beginNarration('srv-d');
    await expect(p).rejects.toBeInstanceOf(LocalQueueCancelled);
    expect(cloud).toBe(false);
    end();
  });
  it('arrêt demandé par l’utilisatrice : l’erreur d’origine, pas LocalQueueCancelled', async () => {
    const ctl = new AbortController();
    const p = runBackground('srv-e', (signal) => never(signal), ctl.signal);
    await tick(); ctl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    await expect(p).rejects.not.toBeInstanceOf(LocalQueueCancelled);
  });
  it('arrêt pendant l’attente en file', async () => {
    const end = beginNarration('srv-f');
    const ctl = new AbortController();
    let started = false;
    const p = runBackground('srv-f', async () => { started = true; }, ctl.signal);
    await tick(); ctl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    end(); await tick();
    expect(started).toBe(false);
  });
  it('serveurs différents : files indépendantes ; sans clé : pas de file', async () => {
    const end = beginNarration('srv-g');
    await expect(runBackground('srv-h', async () => 'libre')).resolves.toBe('libre');
    await expect(runBackground('', async () => 'cloud')).resolves.toBe('cloud');
    expect(beginNarration('')).toBeTypeOf('function');
    end();
  });
  it('la fin d’un récit est idempotente', async () => {
    const end = beginNarration('srv-i');
    const other = beginNarration('srv-i');
    end(); end(); end();
    let started = false;
    const p = runBackground('srv-i', async () => { started = true; });
    await tick();
    expect(started).toBe(false);
    other(); await p;
    expect(started).toBe(true);
  });
  it('une erreur d’une passe qui n’a pas été annulée reste inchangée', async () => {
    await expect(runBackground('srv-j', async () => { throw new LocalAIError('http', 'IA locale HTTP 500 : x'); })).rejects.toThrow('HTTP 500');
  });
});

describe('avertissement modèles différents', () => {
  const base = { ...cfg, narrativeModel: 'murphy', memoryModel: 'murphy' };
  it('aucun si identiques ou vides ou cloud', () => {
    expect(memoryModelWarning(base)).toBeNull();
    expect(memoryModelWarning({ ...base, memoryModel: '' })).toBeNull();
    expect(memoryModelWarning({ ...base, memoryModel: ' murphy ' })).toBeNull();
    expect(memoryModelWarning({ ...base, memoryModel: 'autre', url: 'https://api.x.ai' })).toBeNull();
  });
  it('affiché si différents', () => {
    const w = memoryModelWarning({ ...base, memoryModel: 'petit-modele' });
    expect(w).toContain('petit-modele');
    expect(w).toContain('murphy');
    expect(w).toContain('même modèle');
  });
});
