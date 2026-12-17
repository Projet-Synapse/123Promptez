// Clé nécessaire à l'IA choisie mais absente du coffre local (message de démarrage).
export function missingKeyKind(bot: { apiKey?: string; llmConfig: { model?: string; localAI?: { enabled?: boolean; protocol?: string; apiKey?: string } } }): 'local' | 'cloud' | null {
  const local = bot.llmConfig.localAI;
  if (local?.enabled) {
    if (local.protocol === 'openai' && !(local.apiKey ?? '').trim()) return 'local';
    return null;
  }
  const model = bot.llmConfig.model ?? '';
  if (model.startsWith('ollama:')) return null;
  // Claude : la clé projet du serveur suffit ; Gemini exige la clé personnelle.
  if (model.startsWith('gemini') && !(bot.apiKey ?? '').trim()) return 'cloud';
  return null;
}

