import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { extractSecrets, stripSecrets, applySecrets, secretWriteAction } from '@/services/secretStore';
import { missingKeyKind } from '@/services/missingKey';
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-secure-store', () => ({}));

const localBot = (key?: string) => ({ apiKey: '', llmConfig: { model: 'claude-sonnet-5', localAI: { enabled: true, protocol: 'openai', url: 'https://ia.example', ...(key ? { apiKey: key } : {}) } } });

describe('coffre des secrets : pas d’effacement involontaire', () => {
  it('démarrage : clé dans le coffre, pas encore en mémoire, modification sans rapport → on garde', () => {
    expect(secretWriteAction('', 'sk-local', '')).toBe('keep');
  });
  it('profil synchronisé sans secret appliqué sur une config vide → on garde', () => {
    const cloud = stripSecrets(localBot('sk-local'));
    expect(extractSecrets(cloud).xaiKey).toBeUndefined();
    expect(secretWriteAction(extractSecrets(cloud).xaiKey ?? '', 'sk-local', '')).toBe('keep');
  });
  it('effacement volontaire par l’utilisatrice → suppression', () => {
    expect(secretWriteAction('', 'sk-local', 'sk-local')).toBe('remove');
  });
  it('nouvelle clé → écriture', () => {
    expect(secretWriteAction('sk-new', 'sk-local', 'sk-local')).toBe('write');
    expect(secretWriteAction('sk-new', '', '')).toBe('write');
  });
  it('le profil cloud ne remplace jamais une clé locale par du vide', () => {
    const cloud = stripSecrets(localBot('sk-local')) as any;
    const merged = applySecrets({ ...cloud }, { xaiKey: 'sk-local' }) as any;
    expect(merged.llmConfig.localAI.apiKey).toBe('sk-local');
  });
});

describe('desktop : la clé IA locale est acceptée par le coffre Electron', () => {
  it('SECRET_NAMES contient xaiKey', () => {
    const src = fs.readFileSync('electron/main.js', 'utf8');
    const m = /const SECRET_NAMES = new Set\(\[([^\]]*)\]\)/.exec(src);
    expect(m?.[1]).toContain("'xaiKey'");
  });
});

describe('message clé absente', () => {
  it('IA locale OpenAI sans clé', () => {
    expect(missingKeyKind(localBot() as any)).toBe('local');
    expect(missingKeyKind(localBot('k') as any)).toBeNull();
  });
  it('Gemini sans clé perso', () => {
    expect(missingKeyKind({ apiKey: '', llmConfig: { model: 'gemini-2.5-flash' } })).toBe('cloud');
    expect(missingKeyKind({ apiKey: 'g', llmConfig: { model: 'gemini-2.5-flash' } })).toBeNull();
  });
  it('Claude sans clé perso ou Ollama : pas de message', () => {
    expect(missingKeyKind({ apiKey: '', llmConfig: { model: 'claude-sonnet-5' } })).toBeNull();
    expect(missingKeyKind({ apiKey: '', llmConfig: { model: 'ollama:qwen' } })).toBeNull();
  });
});
