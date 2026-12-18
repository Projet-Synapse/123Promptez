import { describe, expect, it } from 'vitest';
import {
  LocalAIError,
  classifyLocalError,
  decideCloudFallback,
  isMixedContentBlocked,
  withCloudFallback,
} from '@/services/localFallback';

describe('classifyLocalError', () => {
  it('reconnaît les erreurs réseau du navigateur et de React Native', () => {
    expect(classifyLocalError(new TypeError('Failed to fetch'), false)).toBe('network');
    expect(classifyLocalError(new Error('NetworkError when attempting to fetch resource.'), false)).toBe('network');
    expect(classifyLocalError(new Error('Network request failed'), false)).toBe('network');
    expect(classifyLocalError(new TypeError('Load failed'), false)).toBe('network');
    expect(classifyLocalError(new Error('Blocked: mixed content'), false)).toBe('network');
    expect(classifyLocalError(new Error('CORS policy: No Access-Control-Allow-Origin'), false)).toBe('network');
  });
  it('délai dépassé (abandon interne, pas demandé par l’utilisatrice)', () => {
    const e = new Error('The operation was aborted'); e.name = 'AbortError';
    expect(classifyLocalError(e, false)).toBe('timeout');
  });
  it('arrêt demandé : jamais de repli', () => {
    expect(classifyLocalError(new TypeError('Failed to fetch'), true)).toBe('aborted');
  });
  it('HTTP et autres', () => {
    expect(classifyLocalError(new Error('IA locale HTTP 500 : boom'), false)).toBe('http');
    expect(classifyLocalError(new Error('Réponse locale vide'), false)).toBe('other');
    expect(classifyLocalError(new LocalAIError('network', 'x'), false)).toBe('network');
  });
});

describe('decideCloudFallback', () => {
  const net = new TypeError('Failed to fetch');
  it('repli sur erreur réseau quand il est activé avec une clé', () => {
    expect(decideCloudFallback(net, { userAborted: false, fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX' })).toEqual({ fallback: true, error: null });
  });
  it('repli aussi sur erreur HTTP ou réponse vide', () => {
    expect(decideCloudFallback(new Error('IA locale HTTP 502 : x'), { userAborted: false, fallbackEnabled: true, apiKey: 'k'.repeat(20) }).fallback).toBe(true);
    expect(decideCloudFallback(new Error('Réponse locale vide'), { userAborted: false, fallbackEnabled: true, apiKey: 'k'.repeat(20) }).fallback).toBe(true);
  });
  it('sans clé : pas de repli, mais une erreur qui explique pourquoi', () => {
    const d = decideCloudFallback(net, { userAborted: false, fallbackEnabled: true, apiKey: '' });
    expect(d.fallback).toBe(false);
    expect(d.error?.message).toContain('aucune clé Gemini');
    expect(d.error?.message).toContain('Failed to fetch');
  });
  it('repli désactivé : erreur réseau expliquée, pas de repli', () => {
    const d = decideCloudFallback(net, { userAborted: false, fallbackEnabled: false, apiKey: 'AIzaXXXXXXXXXXXX' });
    expect(d.fallback).toBe(false);
    expect(d.error?.message).toContain('contenu mixte');
  });
  it('arrêt demandé : on relance l’erreur d’origine', () => {
    expect(decideCloudFallback(net, { userAborted: true, fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX' })).toEqual({ fallback: false, error: null });
  });
});

describe('isMixedContentBlocked', () => {
  it('site HTTPS → serveur HTTP du réseau local : bloqué', () => {
    expect(isMixedContentBlocked('https:', 'http://192.168.1.45:3000/api')).toBe(true);
  });
  it('localhost, HTTPS, appli (pas https) : autorisé', () => {
    expect(isMixedContentBlocked('https:', 'http://localhost:11434')).toBe(false);
    expect(isMixedContentBlocked('https:', 'https://api.x.ai')).toBe(false);
    expect(isMixedContentBlocked('http:', 'http://192.168.1.45:3000')).toBe(false);
    expect(isMixedContentBlocked(undefined, 'http://192.168.1.45:3000')).toBe(false);
  });
});

describe('withCloudFallback', () => {
  it('« Failed to fetch » → appel cloud, avec notification', async () => {
    const reasons: string[] = [];
    const out = await withCloudFallback({
      local: async () => { throw new TypeError('Failed to fetch'); },
      cloud: async () => 'cloud',
      fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX',
      onFallback: (r) => reasons.push(r),
    });
    expect(out).toBe('cloud');
    expect(reasons[0]).toContain('injoignable');
  });
  it('succès local : pas d’appel cloud', async () => {
    let cloudCalled = false;
    const out = await withCloudFallback({ local: async () => 'local', cloud: async () => { cloudCalled = true; return 'cloud'; }, fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX' });
    expect(out).toBe('local');
    expect(cloudCalled).toBe(false);
  });
  it('arrêt demandé : pas de repli', async () => {
    const ctl = new AbortController(); ctl.abort();
    await expect(withCloudFallback({ local: async () => { throw new TypeError('Failed to fetch'); }, cloud: async () => 'cloud', fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX', signal: ctl.signal })).rejects.toThrow('Failed to fetch');
  });
});

describe('withCloudFallback — réponse locale déjà commencée', () => {
  it('flux coupé après un début de réponse : le texte reçu est gardé, pas de repli Gemini (qui repartirait de zéro)', async () => {
    let cloudCalled = false;
    const kept: string[] = [];
    const out = await withCloudFallback({
      local: async () => { throw new TypeError('network error'); },
      cloud: async () => { cloudCalled = true; return 'cloud'; },
      fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX',
      partialText: () => 'Homelander s’avance lentement vers toi.',
      onPartialKept: (r) => kept.push(r),
    });
    expect(out).toBe('Homelander s’avance lentement vers toi.');
    expect(cloudCalled).toBe(false);
    expect(kept.length).toBe(1);
  });
  it('flux coupé et repli désactivé : le texte reçu est gardé au lieu d’une erreur', async () => {
    const out = await withCloudFallback({
      local: async () => { throw new LocalAIError('timeout', 'IA locale : plus rien reçu'); },
      cloud: async () => 'cloud',
      fallbackEnabled: false,
      partialText: () => 'Début de réponse',
    });
    expect(out).toBe('Début de réponse');
  });
  it('aucun texte reçu : comportement inchangé (repli si activé, erreur sinon)', async () => {
    const out = await withCloudFallback({
      local: async () => { throw new TypeError('Failed to fetch'); },
      cloud: async () => 'cloud',
      fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX',
      partialText: () => '',
    });
    expect(out).toBe('cloud');
    await expect(withCloudFallback({
      local: async () => { throw new TypeError('Failed to fetch'); },
      cloud: async () => 'cloud',
      fallbackEnabled: false,
      partialText: () => '   ',
    })).rejects.toThrow();
  });
  it('arrêt demandé par la joueuse : le texte partiel n’est pas renvoyé ici (handleStop s’en charge)', async () => {
    const ctl = new AbortController(); ctl.abort();
    await expect(withCloudFallback({
      local: async () => { const e = new Error('Génération interrompue'); e.name = 'AbortError'; throw e; },
      cloud: async () => 'cloud',
      fallbackEnabled: true, apiKey: 'AIzaXXXXXXXXXXXX', signal: ctl.signal,
      partialText: () => 'Début',
    })).rejects.toThrow();
  });
});
