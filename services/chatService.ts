import { normalizeGeminiModel } from '@/services/aiProvider';
import { Platform } from 'react-native';
import { localCompletion, LOCAL_FALLBACK_MODEL, isVisionUnsupportedError, VISION_UNSUPPORTED_MESSAGE, type ChatImagePayload } from '@/services/localAI';
import { withCloudFallback } from '@/services/localFallback';
// chatService — routes to Anthropic Claude via a Supabase Edge Function, with streaming support
import { BotConfig, KBSource, FAQItem } from '@/contexts/BotContext';
import { Workspace } from '@/contexts/WorkspaceContext';
import type { UserProfile } from '@/contexts/ProfileContext';
import { getSupabaseClient } from '@/template';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { buildCapabilitiesPrompt, buildWorkspaceContextPrompt } from '@/services/agentCapabilities';
import { isOllamaModel, ollamaModelName, streamOllamaChat } from '@/services/ollamaService';
import { sanitizeHistory } from '@/services/historyMarker';
import { defaultRules, type RuleRender } from '@/services/roleplayRules';
import { recordLastPrompt } from '@/services/lastPrompt';

export function buildSystemPrompt(
  bot: BotConfig,
  workspace: Workspace,
  profile: UserProfile | null,
  dueTasks: any[],
  langInjection?: string,
  opts?: { roleplay?: boolean; rules?: RuleRender },
): string {
  // Roleplay : le narrateur a ses propres mécanismes (mémoire de partie, dossiers
  // de connaissances, [CHOIX:…], objectifs). Les outils de l'assistant (fichiers,
  // questionnaire, bibliothèque du workspace, tâches) n'y servent pas et
  // brouilleraient la narration : ils ne sont pas envoyés.
  const roleplay = opts?.roleplay === true;
  const rules = opts?.rules ?? defaultRules;
  let prompt = workspace.systemPrompt || bot.llmConfig.systemPrompt;

  // Inject language instruction (chat) or roleplay data/rules (roleplay)
  if (langInjection && langInjection.trim()) {
    prompt = prompt.trim() ? langInjection + '\n\n' + prompt : langInjection;
  }

  prompt += '\n\n';

  // Inject user profile
  if (profile && (profile.name || profile.bio || profile.role || profile.aiMemory.length > 0)) {
    prompt += '## PROFIL UTILISATEUR\n\n';
    if (profile.name) prompt += `Nom: ${profile.name}\n`;
    if (profile.role) prompt += `Rôle: ${profile.role}\n`;
    if (profile.language && !roleplay) prompt += `Langue préférée: ${profile.language}\n`;
    if (profile.bio) prompt += `Biographie: ${profile.bio}\n`;
    if (profile.aiMemory.length > 0) {
      prompt += '\nMémoire personnalisée:\n';
      profile.aiMemory.forEach(mem => {
        prompt += `- [${mem.category.toUpperCase()}] ${mem.content}\n`;
      });
    }
    prompt += '\n';
  }

  // Capacités RÉELLES de l'agent — source de vérité unique (services/agentCapabilities.ts)
  if (!roleplay) prompt += buildCapabilitiesPrompt(workspace, bot, rules);

  // Inject due tasks
  if (!roleplay && dueTasks.length > 0) {
    prompt += '## TÂCHES À FAIRE\n\n';
    prompt += `${rules('chatDueTasksIntro')}\n\n`;
    dueTasks.forEach(task => {
      prompt += `### ${task.title} (${task.frequency})\n${task.promptInjection}\n\n`;
    });
  }

  // Inject active modes
  const activeModes = workspace.modes.filter(m => m.enabled);
  if (activeModes.length > 0) {
    prompt += '## MODES ACTIFS\n\n';
    activeModes.forEach(mode => {
      prompt += `### ${mode.label}\n${mode.promptInjection}\n\n`;
    });
  }

  // KB sources
  if (bot.kbSources.length > 0) {
    prompt += '## BASE DE CONNAISSANCES\n\n';
    bot.kbSources.forEach((src: KBSource) => {
      prompt += `### ${src.label} (${src.type})\n${src.content}\n\n`;
    });
  }

  // Contexte du workspace : inventaire + contenus de fichiers, check-list
  // des tâches actives, automatisations (source de vérité : agentCapabilities)
  if (!roleplay) prompt += buildWorkspaceContextPrompt(workspace, rules);

  // FAQ
  if (bot.faqItems.length > 0) {
    prompt += '## FAQ\n\n';
    bot.faqItems.forEach((faq: FAQItem) => {
      prompt += `Q: ${faq.question}\nR: ${faq.answer}\n\n`;
    });
  }

  // Custom agents (active ones)
  const activeAgents = (bot.customAgents ?? []).filter((a: any) => a.enabled);
  if (activeAgents.length > 0) {
    prompt += '\n## AGENTS IA ACTIFS\n';
    prompt += `${rules('chatAgentsIntro')}\n\n`;
    activeAgents.forEach((a: any) => {
      const complexityLabel = a.complexity === 1 ? 'Tâches simples' : a.complexity === 2 ? 'Tâches modérées' : 'Tâches complexes';
      prompt += `### Agent: ${a.name} (${a.role}) — ${complexityLabel}\n`;
      if (a.description) prompt += `Description: ${a.description}\n`;
      if (a.promptPrefix) prompt += `Instructions: ${a.promptPrefix}\n`;
      prompt += `Modèle: ${a.model}\n\n`;
    });
  }

  return prompt;
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  images?: ChatImagePayload[];
}

// Parse a single SSE data line and extract the text delta.
// The edge function emits `data: {"delta": "..."}` chunks, terminated by
// `data: [DONE]`. Les évènements `{"error": …}` sont remontés via onError,
// les évènements `{"toolEvent": …}` (outils exécutés côté serveur) via onTool.
function parseSSEChunk(
  raw: string,
  onError?: (message: string) => void,
  onTool?: (label: string) => void,
  onThinkingDelta?: (fragment: string) => void,
): string {
  const lines = raw.split('\n');
  let result = '';
  for (const line of lines) {
    if (!line.startsWith('data: ')) continue;
    const payload = line.slice(6).trim();
    if (payload === '[DONE]') continue;
    try {
      const json = JSON.parse(payload);
      if (json.error) {
        onError?.(String(json.error));
        continue;
      }
      if (json.toolEvent) {
        onTool?.(String(json.toolEvent));
        continue;
      }
      if (typeof json.thinking === 'string' && json.thinking.length > 0) {
        onThinkingDelta?.(json.thinking);
        continue;
      }
      result += json.delta ?? '';
    } catch {
      // Skip malformed lines
    }
  }
  return result;
}

export interface ChatToolExtras {
  /** Jeton GitHub de l'utilisateur — active les outils serveur de lecture de dépôts */
  githubToken?: string;
  /** Active les outils de lecture du stockage cloud */
  supabaseTools?: boolean;
  /** IDs des outils IA activés par l'utilisateur (gèrent les outils serveur disponibles) */
  enabledTools?: string[];
  /** Notifié quand la fonction Edge exécute un outil côté serveur */
  onToolEvent?: (label: string) => void;
  /** Active le raisonnement étendu (mode Réfléchie) — modèles Claude uniquement */
  thinking?: boolean;
  /** Appelé à chaque fragment de raisonnement reçu (avec le total accumulé) */
  onThinking?: (fullThinking: string) => void;
  /**
   * Tour de roleplay : `volatile` = état de la scène qui change à chaque tour
   * (horloge, besoins, mode…). Il est placé APRÈS l'historique, dans le dernier
   * message : tout ce qui précède reste identique d'un tour à l'autre et peut
   * être relu depuis le cache du moteur au lieu d'être retraité.
   */
  roleplay?: { volatile: string; maxTokens?: number; /** Blocs de règles (surcharges de la joueuse) */ rules?: RuleRender };
  /** Blocs « Règles de l'IA » pour le chat hors roleplay (surcharges de la joueuse) */
  rules?: RuleRender;
  /**
   * Appel isolé (relecture RP) : seuls `system` et le message utilisateur sont
   * envoyés — ni prompt du bot, ni profil, ni workspace, ni historique, ni
   * outils. N’écrase pas « Voir le prompt envoyé ».
   */
  isolated?: { system: string; maxTokens?: number };
  /** Images jointes au message courant (conversations normales uniquement, hors RP). */
  images?: ChatImagePayload[];
}

/** Fenêtre d'historique par paliers : son début ne bouge que tous les `step`
 *  messages (au lieu de glisser à chaque tour), pour que le début de la
 *  conversation envoyée reste identique d'un tour à l'autre. Avec 10/6, on
 *  garde 10 à 15 messages (12 en moyenne, comme l'ancienne fenêtre glissante). */
function stepWindow<T>(history: T[], min = 10, step = 6): T[] {
  if (history.length <= min) return history;
  const start = Math.floor((history.length - min) / step) * step;
  return history.slice(start);
}

export async function sendChatMessage(
  userMessage: string,
  history: ChatMessage[],
  bot: BotConfig,
  workspace: Workspace,
  onToken?: (token: string) => void,
  profile?: UserProfile | null,
  dueTasks?: any[],
  langInjection?: string,
  signal?: AbortSignal,
  extra?: ChatToolExtras,
): Promise<string> {
  // Jamais de marqueur « tronqués dans l'historique » envoyé au modèle : il le recopierait.
  // Copie nettoyée : les messages enregistrés ne sont pas modifiés.
  history = sanitizeHistory(history);
  const resolvedProfile = profile ?? null;
  const resolvedDueTasks = dueTasks ?? [];
  const roleplay = extra?.roleplay;

  const isolated = extra?.isolated;
  const systemPrompt = isolated ? isolated.system : buildSystemPrompt(bot, workspace, resolvedProfile, resolvedDueTasks, langInjection, { roleplay: !!roleplay, rules: roleplay?.rules ?? extra?.rules });
  let raw: ChatMessage[];
  if (isolated) {
    raw = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ];
  } else if (roleplay) {
    const kept = stepWindow(history);
    const dropped = history.length - kept.length;
    const tail = [
      roleplay.volatile.trim(),
      dropped > 0 ? (roleplay.rules ?? defaultRules)('historyWindow', { messages: kept.length }) : '',
    ].filter(Boolean).join('\n\n');
    raw = [
      { role: 'system', content: systemPrompt },
      ...kept,
      { role: 'user', content: tail ? `${userMessage}\n\n${tail}` : userMessage },
    ];
  } else {
    // Contexte limité aux 12 derniers messages : au-delà, on prévient le modèle
    // explicitement pour qu'il ne prétende pas se souvenir de l'ancien fil.
    const trimmedHistory = history.slice(-12);
    const overflowCount = history.length - trimmedHistory.length;
    raw = [
      { role: 'system', content: overflowCount > 0
        ? `${systemPrompt}\n\n${(extra?.rules ?? defaultRules)('chatTruncatedNote', { messages: overflowCount })}`
        : systemPrompt },
      ...trimmedHistory,
      { role: 'user', content: userMessage, ...(extra?.images?.length ? { images: extra.images } : {}) },
    ];
  }
  // L'API Anthropic EXIGE des rôles alternés : deux messages consécutifs du
  // même rôle (ex. résultats d'outils [RÉSULTATS D'OUTILS] suivis du vrai
  // message utilisateur) provoquent une erreur 400 — « réponse vide au 2e
  // message ». On fusionne les doublons consécutifs.
  // On ne conserve que { role, content } : jamais de champ annexe (thinking, etc.) dans l'historique envoyé.
  const messages: ChatMessage[] = [];
  for (const m of raw) {
    const prev = messages[messages.length - 1];
    if (prev && prev.role === m.role) {
      prev.content += `\n\n${m.content}`;
      if (m.images?.length) prev.images = [...(prev.images ?? []), ...m.images];
    } else {
      messages.push({ role: m.role, content: m.content, ...(m.images?.length ? { images: m.images } : {}) });
    }
  }
  // « Voir le prompt envoyé » (Règles de l'IA) : en mémoire seulement.
  if (!isolated) recordLastPrompt(messages, !!roleplay);

  // Respect strict de la température réglée par l'utilisatrice (sans plancher forcé ni pénalité de répétition forcée).
  const temperature = bot.llmConfig.temperature;

  const local = bot.llmConfig.localAI;
  if (local?.enabled) {
    // Repli cloud sur toute erreur locale (réseau, contenu mixte, CORS, délai,
    // HTTP, réponse vide) sauf arrêt demandé — chat normal ET roleplay.
    // Dernier texte reçu du serveur local : si le flux casse après un début de
    // réponse, on garde ce texte au lieu de relancer (repli Gemini) ou d'échouer.
    let localPartial = '';
    return withCloudFallback({
      local: () => localCompletion({ config: local, purpose: 'narrative', messages,
        temperature, maxTokens: isolated?.maxTokens ?? roleplay?.maxTokens ?? bot.llmConfig.maxTokens,
        stream: bot.llmConfig.streaming, android: Platform.OS === 'android', signal,
        onToken: (t) => { localPartial = t; onToken?.(t); },
        onThinking: extra?.onThinking }),
      partialText: () => localPartial,
      cloud: () => {
        onToken?.('');
        extra?.onThinking?.('');
        return sendChatMessage(userMessage, history, {
          ...bot, llmConfig: { ...bot.llmConfig, model: LOCAL_FALLBACK_MODEL,
            localAI: { ...local, enabled: false } },
        }, workspace, onToken, profile, dueTasks, langInjection, signal, extra);
      },
      fallbackEnabled: !!local.fallbackGemini,
      apiKey: bot.apiKey,
      signal,
      onFallback: () => extra?.onToolEvent?.('IA locale injoignable : repli Gemini'),
    });
  }

  // bot.llmConfig.model is already a real Claude model ID (see constants/config.ts
  // LLM_MODELS); fall back to Sonnet if it's ever unset or stale.
  const model = normalizeGeminiModel(bot.llmConfig.model) || 'claude-sonnet-5';

  // ── MODÈLE LOCAL (Ollama sur ce PC) : appel direct, sans Edge, sans quota.
  // Les outils serveur (GitHub, Supabase) n'existent pas sur ce chemin ; les
  // outils client [OUTIL:…] décrits dans le prompt restent disponibles.
  if (isOllamaModel(model)) {
    try {
      return await streamOllamaChat({
        model: ollamaModelName(model),
        messages,
        temperature,
        maxTokens: isolated?.maxTokens ?? roleplay?.maxTokens,
        truncationNote: (roleplay?.rules ?? extra?.rules ?? defaultRules)('localTruncatedNote'),
        thinking: extra?.thinking === true,
        onToken,
        onThinking: extra?.onThinking,
        signal,
      });
    } catch (error: any) {
      if (error?.name === 'AbortError' || signal?.aborted) {
        const err = new Error('Génération interrompue');
        (err as any).name = 'AbortError';
        throw err;
      }
      throw error;
    }
  }

  // ── GEMINI (gratuit) : passe par le proxy Supabase comme Claude. L'appel
  // direct depuis le navigateur est impossible : l'endpoint STREAMING de
  // Google ne renvoie pas les en-têtes CORS (l'endpoint non-streaming les
  // renvoie — d'où un test qui réussit mais un chat qui reste suspendu).
  // La clé personnelle Google AI Studio transite dans le body, l'Edge
  // l'utilise avec l'en-tête x-goog-api-key.
  if (model.startsWith('gemini')) {
    const geminiKey = String((bot as any).apiKey ?? '').trim();
    if (!geminiKey) {
      throw new Error('Aucune clé Gemini — colle ta clé Google AI Studio (gratuite, aistudio.google.com) dans Paramètres ▸ Config IA ▸ Clé API');
    }
  }

  try {
    // Use raw fetch for streaming support
    const supabase = getSupabaseClient();
    const { data: { session } } = await supabase.auth.getSession();
    const authHeader = session?.access_token ? `Bearer ${session.access_token}` : '';

    // Get the supabase URL for constructing the edge function URL
    const supabaseUrl = (supabase as any).supabaseUrl as string ?? '';
    const fnUrl = `${supabaseUrl}/functions/v1/chat`;

    const response = await fetch(fnUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader,
        'apikey': (supabase as any).supabaseKey as string ?? '',
      },
      body: JSON.stringify({
        messages,
        model,
        temperature,
        // Le « thinking » adaptatif (Sonnet/Opus) puise DANS max_tokens : avec
        // un budget faible, la réflexion consomme tout et la réponse arrive
        // vide. 16384 = plancher confortable (plafond Edge : 32000).
        maxTokens: Math.max(bot.llmConfig.maxTokens, 16384),
        topP: bot.llmConfig.topP,
        // Clé API PERSONNELLE (Builder ▸ Paramètres) : le serveur l'utilise en
        // priorité — paiement à l'usage indépendant des crédits du projet.
        apiKey: (bot as any).apiKey ?? null,
        // Outils serveur (source de vérité : agentCapabilities / connecteurs)
        githubToken: extra?.githubToken ?? null,
        enableSupabase: extra?.supabaseTools === true,
        enabledTools: extra?.enabledTools ?? [],
        // Raisonnement étendu (mode Réfléchie) — ignoré par les modèles non-Claude
        thinking: extra?.thinking === true,
      }),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      if (extra?.images?.length && isVisionUnsupportedError(response.status, errText)) {
        throw new Error(VISION_UNSUPPORTED_MESSAGE);
      }
      throw new Error(`Erreur IA: ${errText}`);
    }

    let fullText = '';
    let fullThinking = '';
    let streamError: string | null = null; // erreurs émises DANS le flux (HTTP 200)
    const onThinkingDelta = (frag: string) => {
      fullThinking += frag;
      extra?.onThinking?.(fullThinking);
    };
    const reader = response.body?.getReader();

    if (reader) {
      // Streaming path
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        if (signal?.aborted) {
          try { await reader.cancel(); } catch { /* ignore */ }
          throw new DOMException('Aborted', 'AbortError');
        }
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        // Process complete SSE events (split on double newlines)
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';
        for (const part of parts) {
          if (!part.trim()) continue;
          const chunk = parseSSEChunk(part, err => { streamError = err; }, label => extra?.onToolEvent?.(label), onThinkingDelta);
          if (chunk) {
            fullText += chunk;
            if (onToken) onToken(fullText);
          }
        }
      }
      // Process remaining buffer
      if (buffer.trim()) {
        const chunk = parseSSEChunk(buffer, err => { streamError = err; }, label => extra?.onToolEvent?.(label), onThinkingDelta);
        if (chunk) {
          fullText += chunk;
          if (onToken) onToken(fullText);
        }
      }
    } else {
      // Non-streaming fallback
      const text = await response.text();
      // Try to parse as SSE
      const chunk = parseSSEChunk(text, err => { streamError = err; }, label => extra?.onToolEvent?.(label), onThinkingDelta);
      if (chunk) {
        fullText = chunk;
      } else {
        // Try plain JSON
        try {
          const json = JSON.parse(text);
          fullText = json.delta ?? '';
          if (json.error) streamError = json.error;
        } catch {
          fullText = text;
        }
      }
      if (onToken && fullText) onToken(fullText);
    }

    // Le edge function signale ses erreurs DANS le flux (HTTP 200) :
    // une réponse vide + erreur = vraie erreur, pas une réponse à afficher.
    if (!fullText.trim() && streamError) {
      throw new Error(`Erreur IA: ${streamError}`);
    }

    return fullText;
  } catch (error: any) {
    if (error?.name === 'AbortError' || signal?.aborted) {
      const err = new Error('Génération interrompue');
      (err as any).name = 'AbortError';
      throw err;
    }
    console.error('[chatService] Error:', error.message);
    throw error;
  }
}
