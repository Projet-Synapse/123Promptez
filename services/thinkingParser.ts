// thinkingParser — sépare le raisonnement interne (reasoning_content / reasoning /
// message.thinking / balises <think>…</think>) du texte final de la scène.
//
// Module PUR : testé par vitest (streaming chunk par chunk et réponse complète).

const OPEN_TAG = '<think>';
const CLOSE_TAG = '</think>';

function partialTagSuffixLen(str: string, tag: string): number {
  const lower = str.toLowerCase();
  const max = Math.min(lower.length, tag.length - 1);
  for (let len = max; len >= 1; len--) {
    if (tag.startsWith(lower.slice(lower.length - len))) return len;
  }
  return 0;
}

/** Extrait un fragment de raisonnement structuré depuis une charge JSON OpenAI ou Ollama. */
export function extractReasoningDelta(obj: any, protocol: 'openai' | 'ollama'): string {
  if (!obj || typeof obj !== 'object') return '';
  if (protocol === 'openai') {
    const choice = obj.choices?.[0];
    const delta = choice?.delta;
    const msg = choice?.message;
    const val = delta?.reasoning_content ?? delta?.reasoning ?? msg?.reasoning_content ?? msg?.reasoning;
    return typeof val === 'string' && val.length > 0 ? val : '';
  }
  const val = obj.message?.thinking;
  return typeof val === 'string' && val.length > 0 ? val : '';
}

export interface ThinkParseDelta {
  contentChanged: boolean;
  thinkingChanged: boolean;
}

export interface ThinkStreamParser {
  readonly content: string;
  readonly thinking: string;
  pushReasoning(chunk: string): ThinkParseDelta;
  pushContent(chunk: string): ThinkParseDelta;
  finish(): { content: string; thinking: string; contentChanged: boolean; thinkingChanged: boolean };
}

/**
 * Parseur incrémental pour flux LLM :
 * - accumule les fragments de raisonnement dédiés (`pushReasoning`),
 * - sépare les balises `<think>…</think>` (même découpées entre plusieurs chunks ou non fermées)
 *   du texte visible (`pushContent`).
 */
export function createThinkStreamParser(): ThinkStreamParser {
  let inThink = false;
  let pending = '';
  let content = '';
  let thinking = '';
  let leadingTrimPending = false;
  let needThinkingSep = false;

  const appendThinking = (frag: string): boolean => {
    if (!frag) return false;
    if (needThinkingSep && thinking.length > 0 && !thinking.endsWith('\n')) {
      thinking += '\n\n';
    }
    needThinkingSep = false;
    thinking += frag;
    return true;
  };

  const appendContent = (frag: string): boolean => {
    if (!frag) return false;
    let out = frag;
    if (leadingTrimPending) {
      out = out.replace(/^\s+/, '');
      if (!out) return false;
      leadingTrimPending = false;
    }
    content += out;
    return true;
  };

  return {
    get content() { return content; },
    get thinking() { return thinking; },

    pushReasoning(chunk: string): ThinkParseDelta {
      if (!chunk) return { contentChanged: false, thinkingChanged: false };
      return { contentChanged: false, thinkingChanged: appendThinking(chunk) };
    },

    pushContent(chunk: string): ThinkParseDelta {
      if (!chunk) return { contentChanged: false, thinkingChanged: false };
      let buf = pending + chunk;
      pending = '';
      let contentChanged = false;
      let thinkingChanged = false;

      while (buf.length > 0) {
        const lower = buf.toLowerCase();
        if (!inThink) {
          const openIdx = lower.indexOf(OPEN_TAG);
          if (openIdx >= 0) {
            if (openIdx > 0 && appendContent(buf.slice(0, openIdx))) contentChanged = true;
            buf = buf.slice(openIdx + OPEN_TAG.length);
            inThink = true;
            if (thinking.length > 0) needThinkingSep = true;
            continue;
          }
          const keep = partialTagSuffixLen(buf, OPEN_TAG);
          const emitLen = buf.length - keep;
          if (emitLen > 0 && appendContent(buf.slice(0, emitLen))) contentChanged = true;
          pending = keep > 0 ? buf.slice(emitLen) : '';
          break;
        } else {
          const closeIdx = lower.indexOf(CLOSE_TAG);
          if (closeIdx >= 0) {
            if (closeIdx > 0 && appendThinking(buf.slice(0, closeIdx))) thinkingChanged = true;
            buf = buf.slice(closeIdx + CLOSE_TAG.length);
            inThink = false;
            if (content.length === 0) leadingTrimPending = true;
            continue;
          }
          const keep = partialTagSuffixLen(buf, CLOSE_TAG);
          const emitLen = buf.length - keep;
          if (emitLen > 0 && appendThinking(buf.slice(0, emitLen))) thinkingChanged = true;
          pending = keep > 0 ? buf.slice(emitLen) : '';
          break;
        }
      }

      return { contentChanged, thinkingChanged };
    },

    finish() {
      let contentChanged = false;
      let thinkingChanged = false;
      if (pending) {
        if (inThink) {
          if (appendThinking(pending)) thinkingChanged = true;
        } else {
          if (appendContent(pending)) contentChanged = true;
        }
        pending = '';
      }
      const trimmedThinking = thinking.trim();
      if (trimmedThinking !== thinking) {
        thinking = trimmedThinking;
        thinkingChanged = true;
      }
      return { content, thinking, contentChanged, thinkingChanged };
    },
  };
}

/** Extraction directe (non-streaming) des balises `<think>…</think>` d’un texte complet. */
export function extractThinkingFromText(text: string): { content: string; thinking: string } {
  const parser = createThinkStreamParser();
  parser.pushContent(String(text ?? ''));
  const { content, thinking } = parser.finish();
  return { content, thinking };
}
