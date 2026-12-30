import type { LocalAIConfig } from '@/services/localAI';

export const DEFAULT_GEMINI_MODEL = 'gemini-helium';
export const GEMINI_LITE_MODEL = 'gemini-3.5-flash-lite';

/** Anciens identifiants enregistrés : correspondances appliquées sans changer le fournisseur actif. */
export function normalizeGeminiModel(model: string): string;
export function normalizeGeminiModel(model: string | undefined): string | undefined;
export function normalizeGeminiModel(model: string | undefined): string | undefined {
  if (model === 'gemini-2.5-flash') return DEFAULT_GEMINI_MODEL;
  if (model === 'gemini-2.5-flash-lite') return GEMINI_LITE_MODEL;
  return model;
}

type ProviderConfig = { model: string; localAI?: LocalAIConfig };

/** Bascule explicite : les deux configurations et leurs clés sont conservées. */
export function switchAIProvider(config: ProviderConfig, target: 'local' | 'gemini'): Partial<ProviderConfig> {
  if (target === 'local') {
    if (!config.localAI) return {};
    return { localAI: { ...config.localAI, enabled: true } };
  }
  const model = (config.model ?? '').startsWith('gemini')
    ? normalizeGeminiModel(config.model)
    : DEFAULT_GEMINI_MODEL;
  return {
    model,
    ...(config.localAI ? { localAI: { ...config.localAI, enabled: false } } : {}),
  };
}
