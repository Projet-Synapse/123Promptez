/** Direct local transport: never forwards LAN URLs to Supabase. */
import { LocalAIError, classifyLocalError, describeLocalError, isMixedContentBlocked } from '@/services/localFallback';
import { TimeoutWatchdog, resolveTimeouts, timeoutMessage, type LocalTimeoutConfig, type TimeoutKind } from '@/services/localTimeouts';
import { createThinkStreamParser, extractReasoningDelta } from '@/services/thinkingParser';
export interface LocalAIConfig extends LocalTimeoutConfig {
  enabled: boolean;
  url: string;
  protocol: 'ollama' | 'openai';
  narrativeModel: string;
  memoryModel: string;
  /** Explicit opt-in: history may leave the PC and go to Google. */
  fallbackGemini: boolean;
  /** Bearer key for hosted OpenAI-compatible APIs (xAI). Kept in the device vault, never synced. */
  apiKey?: string;
  /** Taille de contexte Ollama (num_ctx). Vide = valeur du serveur ; si renseignée, envoyée à chaque appel. */
  numCtx?: number;
}
export const XAI_URL = 'https://api.x.ai';
function headers(c: LocalAIConfig): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (c.protocol === 'openai' && c.apiKey?.trim()) h.Authorization = `Bearer ${c.apiKey.trim()}`;
  return h;
}
export const DEFAULT_LOCAL_AI: LocalAIConfig = {
  enabled: false, url: 'http://localhost:11434', protocol: 'ollama',
  narrativeModel: '', memoryModel: '', fallbackGemini: false,
};
export const LOCAL_FALLBACK_MODEL = 'gemini-2.5-flash-lite';
export function localBaseUrl(config: LocalAIConfig): string {
  const u = new URL(config.url.trim());
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) {
    throw new Error('URL HTTP(S) requise, sans identifiants, paramètres ni fragment.');
  }
  return u.toString().replace(/\/$/, '').replace(/\/v1$/, '');
}

export interface ChatImagePayload {
  mimeType: string;
  base64: string;
  dataUrl: string;
}

export interface LocalChatMessage {
  role: string;
  content: string;
  images?: ChatImagePayload[];
}

export const VISION_UNSUPPORTED_MESSAGE =
  'Ce modèle (ou ce serveur) ne prend pas en charge les images. Retire l’image jointe ou choisis un modèle compatible vision.';

export function isVisionUnsupportedError(status: number, text: string): boolean {
  if (status !== 400 && status !== 404 && status !== 415 && status !== 422 && status !== 500) return false;
  return /vision|image_url|does not support image|doesn't support image|not.*multimodal|multimodal.*not|unsupported.*image|unknown field.*images|images.*not supported|invalid.*image|cannot.*image|expected.*string.*content|content.*must be a string/i.test(
    text,
  );
}

export function formatLocalMessages(messages: LocalChatMessage[], protocol: 'ollama' | 'openai'): unknown[] {
  return messages.map((m) => {
    if (m.role === 'user' && m.images && m.images.length > 0) {
      if (protocol === 'openai') {
        const parts: unknown[] = [];
        if (m.content) parts.push({ type: 'text', text: m.content });
        for (const img of m.images) {
          parts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
        }
        return { role: 'user', content: parts };
      }
      return { role: 'user', content: m.content, images: m.images.map((img) => img.base64) };
    }
    return { role: m.role, content: m.content };
  });
}

async function checked(res: Response, hadImages = false): Promise<Response> {
  if (!res.ok) {
    const raw = await res.text();
    if (hadImages && isVisionUnsupportedError(res.status, raw)) {
      throw new Error(VISION_UNSUPPORTED_MESSAGE);
    }
    throw new Error(`IA locale HTTP ${res.status} : ${raw.slice(0, 240)}`);
  }
  return res;
}

export async function listLocalModels(config: LocalAIConfig): Promise<string[]> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const base = localBaseUrl(config);
    const res = await checked(await fetch(`${base}${config.protocol === 'openai' ? '/v1/models' : '/api/tags'}`, { headers: headers(config), signal: ctl.signal }));
    const data = await res.json();
    const items = config.protocol === 'openai' ? data.data : data.models;
    if (!Array.isArray(items)) throw new Error('Liste de modèles non reconnue.');
    return items.map((x: any) => String(config.protocol === 'openai' ? x.id ?? '' : x.name ?? x.model ?? '')).filter(Boolean);
  } finally { clearTimeout(timer); }
}

/**
 * Fetch avec lecture en continu sur Android : le fetch de React Native ne
 * donne pas de flux (response.body), celui d'Expo (expo/fetch) si. Si le module
 * est absent, on retombe sur le fetch normal et sur une réponse complète
 * (sans streaming).
 */
function nativeStreamingFetch(): typeof fetch | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('expo/fetch') as { fetch?: typeof fetch };
    return typeof m?.fetch === 'function' ? m.fetch : null;
  } catch {
    return null;
  }
}

/** Adresse réellement appelée pour le récit / la mémoire (affichée dans les réglages). */
export function localEndpoint(config: LocalAIConfig): string {
  const base = localBaseUrl(config);
  return base + (config.protocol === 'openai' ? '/v1/chat/completions' : '/api/chat');
}

/** Ollama : le modèle reste en mémoire 30 min après le dernier appel (pas de rechargement entre deux tours). */
export const LOCAL_KEEP_ALIVE = '30m';

/** num_ctx réglé par la joueuse (entier positif), sinon undefined = valeur du serveur. */
export function configuredNumCtx(config: LocalAIConfig): number | undefined {
  const n = Number(config.numCtx);
  return Number.isFinite(n) && n >= 512 ? Math.min(1_048_576, Math.round(n)) : undefined;
}

/** Platform supplied by caller: Android streams through expo/fetch when available. */
export async function localCompletion(opts: {
  config: LocalAIConfig;
  purpose: 'narrative' | 'memory';
  messages: LocalChatMessage[];
  temperature?: number;
  /** Pénalité de répétition (1 = aucune). Ollama : repeat_penalty ; protocole OpenAI : frequency_penalty équivalent. */
  repeatPenalty?: number;
  maxTokens?: number;
  json?: boolean;
  stream?: boolean;
  android?: boolean;
  signal?: AbortSignal;
  onToken?: (full: string) => void;
  onThinking?: (fullThinking: string) => void;
}): Promise<string> {
  const c = opts.config;
  const model = opts.purpose === 'memory' ? c.memoryModel : c.narrativeModel;
  if (!model.trim()) throw new Error(`Choisis un modèle local pour ${opts.purpose === 'memory' ? 'la mémoire' : 'le récit'}.`);
  const androidFetch = opts.android ? nativeStreamingFetch() : null;
  const doFetch: typeof fetch = androidFetch ?? fetch;
  const stream = opts.stream !== false && (!opts.android || !!androidFetch);
  const ctl = new AbortController();
  const abort = () => ctl.abort();
  if (opts.signal?.aborted) abort();
  opts.signal?.addEventListener('abort', abort, { once: true });
  // Trois délais (voir services/localTimeouts.ts) : premier mot, silence, total.
  // Charger un modèle ou traiter un long prompt peut prendre des minutes ; mais
  // une génération vivante n'est jamais coupée (le silence repart à chaque morceau).
  const limits = resolveTimeouts(c);
  let fired: TimeoutKind | null = null;
  const watchdog = new TimeoutWatchdog(limits, stream, (kind) => { fired = kind; ctl.abort(); });
  const timeoutError = (): LocalAIError | null => {
    if (!fired || opts.signal?.aborted) return null;
    const ms = fired === 'first' ? limits.firstMs : fired === 'idle' ? limits.idleMs : limits.totalMs;
    return new LocalAIError('timeout', timeoutMessage(fired, ms, stream));
  };
  watchdog.start();
  try {
    const base = localBaseUrl(c);
    const openai = c.protocol === 'openai';
    const hadImages = opts.messages.some((m) => (m.images?.length ?? 0) > 0);
    const wireMessages = formatLocalMessages(opts.messages, c.protocol);
    const numCtx = configuredNumCtx(c);
    const body = openai ? {
      model, messages: wireMessages, stream,
      temperature: opts.temperature ?? 0.2, max_tokens: opts.maxTokens ?? 4096,
      ...(typeof opts.repeatPenalty === 'number' ? { frequency_penalty: Math.min(1, Math.max(0, (opts.repeatPenalty - 1) * 2)) } : {}),
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    } : {
      model, messages: wireMessages, stream,
      ...(opts.purpose === 'memory' ? { think: false } : {}),
      keep_alive: LOCAL_KEEP_ALIVE,
      options: {
        temperature: opts.temperature ?? 0.2, num_predict: opts.maxTokens ?? 4096,
        // num_ctx : seulement si la joueuse l'a réglé (sinon valeur du serveur) ; même valeur à chaque appel.
        ...(numCtx ? { num_ctx: numCtx } : {}),
        ...(typeof opts.repeatPenalty === 'number' ? { repeat_penalty: opts.repeatPenalty } : {}),
      },
      ...(opts.json ? { format: 'json' } : {}),
    };
    // Site HTTPS → serveur HTTP du réseau local : bloqué par le navigateur (contenu
    // mixte). Inutile d'attendre : erreur réseau explicite, le repli cloud peut partir.
    const pageProtocol = typeof window !== 'undefined' && typeof (window as any).location?.protocol === 'string' && !(window as any).electronApp
      ? (window as any).location.protocol as string : undefined;
    if (isMixedContentBlocked(pageProtocol, base)) {
      throw new LocalAIError('network', 'IA locale bloquée par le navigateur (contenu mixte : site HTTPS → serveur HTTP ' + base + '). Utilise l’appli desktop/mobile, une adresse HTTPS, ou le repli cloud.');
    }
    let res: Response;
    try {
      res = await checked(await doFetch(localEndpoint(c), {
        method: 'POST', headers: headers(c),
        body: JSON.stringify(body), signal: ctl.signal,
      }), hadImages);
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      const te = timeoutError();
      if (te) throw te;
      const kind = classifyLocalError(e, false);
      if (kind === 'network' || kind === 'timeout') throw new LocalAIError(kind, describeLocalError(e, kind));
      throw e;
    }
    const parser = createThinkStreamParser();
    const emit = (r: { contentChanged: boolean; thinkingChanged: boolean }) => {
      if (r.thinkingChanged) opts.onThinking?.(parser.thinking);
      if (r.contentChanged) opts.onToken?.(parser.content);
    };
    // Lignes qui ne sont pas du flux (ex. Open WebUI dont « Stream Chat Response »
    // est désactivé renvoie un JSON complet malgré stream:true).
    let rawOther = '';
    const event = (s: string) => {
      const line = s.trim();
      if (!line || line.startsWith(':') || line === 'data: [DONE]') return;
      if (openai && !line.startsWith('data:')) { rawOther += s + '\n'; return; }
      const j = JSON.parse(openai ? line.slice(5).trim() : line);
      if (j.error) {
        const errText = typeof j.error === 'string' ? j.error : j.error.message ?? 'Erreur locale';
        if (hadImages && isVisionUnsupportedError(400, errText)) throw new Error(VISION_UNSUPPORTED_MESSAGE);
        throw new Error(errText);
      }
      const reasoning = extractReasoningDelta(j, openai ? 'openai' : 'ollama');
      if (reasoning) emit(parser.pushReasoning(reasoning));
      const delta = openai ? j.choices?.[0]?.delta?.content : j.message?.content;
      if (typeof delta === 'string' && delta) emit(parser.pushContent(delta));
    };
    if (stream) {
      const reader = res.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder();
        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            watchdog.touch();
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
            for (const line of lines) event(line);
          }
          buffer += decoder.decode();
          if (buffer.trim()) event(buffer);
        } finally { reader.releaseLock(); }
      } else {
        // Non-ReadableStream environments can still receive buffered NDJSON/SSE.
        for (const line of (await res.text()).split('\n')) event(line);
      }
      if (!parser.content && !parser.thinking && rawOther.trim()) {
        try {
          const j = JSON.parse(rawOther);
          const reasoning = extractReasoningDelta(j, 'openai');
          if (reasoning) emit(parser.pushReasoning(reasoning));
          const text = j.choices?.[0]?.message?.content;
          if (typeof text === 'string' && text) emit(parser.pushContent(text));
        } catch { /* réponse illisible : « réponse vide » plus bas */ }
      }
    } else {
      const j = await res.json();
      if (j.error) throw new Error(typeof j.error === 'string' ? j.error : j.error.message ?? 'Erreur locale');
      const reasoning = extractReasoningDelta(j, openai ? 'openai' : 'ollama');
      if (reasoning) emit(parser.pushReasoning(reasoning));
      const text = openai ? j.choices?.[0]?.message?.content ?? '' : j.message?.content ?? '';
      if (typeof text === 'string' && text) emit(parser.pushContent(text));
    }
    const finished = parser.finish();
    emit(finished);
    if (!finished.content.trim()) {
      if (finished.thinking.trim()) {
        throw new Error('Réponse locale vide : le modèle s’est arrêté pendant sa réflexion (augmente le plafond de tokens).');
      }
      throw new Error('Réponse locale vide (modèle chargé et compatible chat ?).');
    }
    return finished.content;
  } catch (e) {
    // Lecture du flux interrompue par un de nos délais (et non par la joueuse) :
    // message explicite, une seule fois.
    const te = timeoutError();
    if (te && !(e instanceof LocalAIError)) throw te;
    throw e;
  } finally {
    watchdog.stop();
    opts.signal?.removeEventListener('abort', abort);
  }
}
