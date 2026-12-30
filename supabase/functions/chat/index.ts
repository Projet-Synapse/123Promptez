// Edge Function: /functions/chat — proxy streaming vers les fournisseurs IA.
//  - Claude (Anthropic) : clé projet ou clé personnelle du client (body.apiKey)
//  - Gemini (Google AI Studio) : clé PERSONNELLE du client obligatoire
//    (niveau gratuit « Essai sans frais ») — le proxy est indispensable car
//    l'endpoint streaming de Google ne renvoie PAS les en-têtes CORS.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const { messages, model, maxTokens, apiKey, temperature, thinking, jsonMode } = await req.json();
    const personal = typeof apiKey === 'string' && apiKey.trim().length >= 10 ? apiKey.trim() : null;
    const systemMessage = (messages ?? []).find((m: any) => m.role === 'system')?.content ?? '';
    const convo = (messages ?? []).filter((m: any) => m.role !== 'system');
    if (convo.length === 0) throw new Error('Aucun message');
    const modelFinal = model || 'claude-sonnet-5';
    const maxTokensFinal = Math.min(Math.max(Math.round(maxTokens ?? 4096), 1), 32000);

    // Relais commun : transforme le flux SSE amont en événements {delta} homogènes.
    const relay = (apiRes: Response, extract: (ev: any) => string | null): Response => {
      const enc = new TextEncoder();
      const stream = new ReadableStream({
        async start(ctrl) {
          const send = (o: any) => ctrl.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`));
          try {
            const reader = apiRes.body!.getReader();
            const dec = new TextDecoder();
            let buf = '';
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              // Google sépare ses événements par \r\n\r\n : normaliser en \n
              // sinon le découpage ne se fait jamais et tout est jeté.
              buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
              const parts = buf.split('\n\n');
              buf = parts.pop() ?? '';
              for (const part of parts) {
                for (const line of part.split('\n')) {
                  if (!line.startsWith('data: ')) continue;
                  try {
                    const ev = JSON.parse(line.slice(6));
                    const delta = extract(ev);
                    if (!delta) continue;
                    // Deux canaux : texte de la réponse ({delta}) et
                    // raisonnement étendu ({thinking}) — le client route
                    // chacun vers sa bulle.
                    if (typeof delta === 'object' && delta !== null && '__thinking' in delta) {
                      send({ thinking: (delta as any).__thinking });
                    } else {
                      send({ delta });
                    }
                  } catch { /* ignore */ }
                }
              }
            }
            send({ done: true });
          } catch (e: any) {
            send({ error: e.message ?? 'Stream failed' });
          } finally {
            ctrl.close();
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
      });
    };

    // ── Gemini (Google AI Studio) — clé personnelle requise ──
    if (modelFinal.startsWith('gemini')) {
      if (!personal) {
        throw new Error('Aucune clé Gemini — colle ta clé Google AI Studio (gratuite, aistudio.google.com) dans Paramètres ▸ Config IA ▸ Clé API');
      }
      // Compatibilité avec les anciennes versions installées de l'appli.
      const geminiModel = typeof modelFinal === 'string' && modelFinal === 'gemini-2.5-flash'
        ? 'gemini-helium'
        : modelFinal === 'gemini-2.5-flash-lite' ? 'gemini-3.5-flash-lite' : modelFinal;
      const modernGemini = !/^gemini-(1\.|2\.)/.test(geminiModel);
      // Raisonnement visible via includeThoughts, en mode Réfléchie.
      const supportsThinking = modernGemini || /2\.5-flash(?!.*lite)/.test(geminiModel);
      const gThinkingBudget = Math.min(12288, Math.max(1024, maxTokensFinal - 4096));
      const thinkingLevel = thinking === true ? 'high'
        : jsonMode === true ? 'low'
        : geminiModel === 'gemini-3.5-flash-lite' ? 'low' : 'medium';
      const contents = convo.map((m: any) => {
        const parts: any[] = [];
        if (Array.isArray(m.images)) {
          for (const img of m.images) {
            if (img && typeof img.base64 === 'string' && typeof img.mimeType === 'string') {
              parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
            }
          }
        }
        if (typeof m.content === 'string' && m.content.length > 0) {
          parts.push({ text: m.content });
        } else if (parts.length === 0) {
          parts.push({ text: '' });
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        };
      });
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': personal },
          body: JSON.stringify({
            contents,
            systemInstruction: {
              parts: [{
                // Gemini raisonne spontanément en anglais : on impose la langue
                // de l'utilisateur + une réflexion développée (sinon pensée
                // survolée en anglais ET réponse finale tassée).
                text: thinking === true && supportsThinking
                  ? `${systemMessage}\n\nIMPORTANT sur ton raisonnement interne : rédige-le dans la langue de l'utilisateur (le français par défaut), JAMAIS en anglais. Développe-le vraiment : analyse la demande, explore les pistes, vérifie tes conclusions — le raisonnement affiché doit être lisible et substantiel, pas un survol. Ta réponse FINALE reste complète et détaillée : le raisonnement ne la remplace pas, il la prépare.`
                  : systemMessage,
              }],
            },
            generationConfig: {
              maxOutputTokens: maxTokensFinal,
              ...(jsonMode === true ? { responseMimeType: 'application/json' } : {}),
              // Les modèles Gemini récents ont abandonné la température.
              ...(!modernGemini && typeof temperature === 'number' ? { temperature } : {}),
              ...(modernGemini
                ? { thinkingConfig: { thinkingLevel, ...(thinking === true ? { includeThoughts: true } : {}) } }
                : thinking === true && supportsThinking ? { thinkingConfig: { includeThoughts: true, thinkingBudget: gThinkingBudget } } : {}),
            },
          }),
        },
      );
      if (!gRes.ok || !gRes.body) {
        const t = await gRes.text().catch(() => '');
        let msg = t.slice(0, 300);
        try { msg = JSON.parse(t)?.error?.message ?? msg; } catch { /* brut */ }
        throw new Error(`Gemini ${gRes.status}: ${msg}`);
      }
      return relay(gRes, (ev) => {
        if (ev.error) throw new Error(ev.error.message ?? 'Erreur Gemini');
        const parts = ev.candidates?.[0]?.content?.parts ?? [];
        let text = '';
        let thought = '';
        for (const p of parts) {
          if (p.thought === true && typeof p.text === 'string') thought += p.text;
          else if (typeof p.text === 'string') text += p.text;
        }
        if (thought) return { __thinking: thought } as any;
        return text || null;
      });
    }

    // ── Claude (Anthropic) — clé personnelle si fournie, sinon clé projet ──
    const apiKeyFinal = personal ?? Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKeyFinal) {
      throw new Error('Aucune clé API — colle ta clé Anthropic dans Builder ▸ Paramètres ▸ Clé API');
    }

    // Raisonnement étendu (extended thinking) : activé à la demande du client
    // (mode « Réfléchie »). L'API exige budget_tokens >= 1024 et < max_tokens ;
    // on réserve au moins 4096 tokens pour la réponse elle-même (un budget de
    // réflexion généreux, sinon la pensée est survolée et la réponse tassée).
    // Les modèles raisonnent spontanément en anglais : on impose la langue de
    // l'utilisateur dans le system, sinon la pensée affichée est illisible.
    const wantThinking = thinking === true && modelFinal.startsWith('claude');
    const thinkingBudget = wantThinking
      ? Math.min(10000, Math.max(2048, maxTokensFinal - 4096))
      : undefined;
    const thinkingSystemNote = wantThinking
      ? `${systemMessage}\n\nIMPORTANT sur ton raisonnement interne : rédige-le dans la langue de l'utilisateur (le français par défaut), JAMAIS en anglais. Développe-le vraiment : analyse la demande, explore les pistes, vérifie tes conclusions — le raisonnement affiché doit être lisible et substantiel, pas un survol. Ta réponse FINALE reste complète et détaillée : le raisonnement ne la remplace pas, il la prépare.`
      : systemMessage;

    const ANTHROPIC_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
    const anthropicMessages = convo.map((m: any) => {
      if (m.role === 'user' && Array.isArray(m.images) && m.images.length > 0) {
        const blocks: any[] = [];
        for (const img of m.images) {
          if (img && typeof img.base64 === 'string' && typeof img.mimeType === 'string') {
            const mediaType = ANTHROPIC_IMAGE_TYPES.has(img.mimeType.toLowerCase()) ? img.mimeType.toLowerCase() : 'image/jpeg';
            blocks.push({
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: img.base64 },
            });
          }
        }
        if (typeof m.content === 'string' && m.content.length > 0) {
          blocks.push({ type: 'text', text: m.content });
        }
        return { role: 'user', content: blocks };
      }
      return { role: m.role, content: m.content };
    });

    const apiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKeyFinal,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelFinal,
        max_tokens: maxTokensFinal,
        system: thinkingSystemNote,
        messages: anthropicMessages,
        stream: true,
        ...(wantThinking ? { thinking: { type: 'enabled', budget_tokens: thinkingBudget } } : {}),
      }),
    });
    if (!apiRes.ok || !apiRes.body) {
      const t = await apiRes.text().catch(() => '');
      throw new Error(`Anthropic ${apiRes.status}: ${t.slice(0, 300)}`);
    }
    return relay(apiRes, (ev) => {
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'thinking_delta') {
        // Événement hétérogène : le client le route vers la bulle « Raisonnement ».
        if (typeof ev.delta.thinking === 'string' && ev.delta.thinking.length > 0) {
          return { __thinking: ev.delta.thinking } as any;
        }
        return null;
      }
      return ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' ? ev.delta.text : null;
    });
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e?.message ?? 'Erreur interne' }),
      { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  }
});
