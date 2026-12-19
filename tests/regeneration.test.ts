import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { planRegeneration, isStaleGenerationLock, CONTINUE_INSTRUCTION, TIME_MARKER } from '@/services/regeneration';
import { SYSTEM_INDICATOR_PREFIX, lineWithRegenRef, makeSystemIndicator } from '@/services/systemIndicators';
import { TIME_MARKER_PREFIX } from '@/types/simulationClock';

const m = (id: string, role: string, content: string) => ({ id, role, content });

describe('Régénérer — plan de régénération', () => {
  it('réponse après un message de la joueuse : renvoie ce message avec l’historique qui précède', () => {
    const msgs = [m('u1', 'user', 'Bonjour'), m('a1', 'assistant', 'Salut'), m('u2', 'user', 'Je fuis'), m('a2', 'assistant', 'Il te voit')];
    const p = planRegeneration(msgs, 'a2');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.mode).toBe('reply');
    expect(p.prompt).toBe('Je fuis');
    expect(p.history.map((x) => x.id)).toEqual(['u1', 'a1']);
    expect(p.targetId).toBe('a2');
    expect(p.removedIds).toEqual(['a2']);
  });

  it('indicateurs système et marqueurs de temps ignorés autour de la réponse', () => {
    const msgs = [
      m('u1', 'user', 'Je fuis'),
      m('t1', 'assistant', TIME_MARKER_PREFIX + 'Lundi'),
      m('a1', 'assistant', 'Il te voit'),
      m('s1', 'assistant', makeSystemIndicator(['Mémoire mise à jour'])),
    ];
    const p = planRegeneration(msgs, 'a1');
    expect(p.ok && p.mode).toBe('reply');
    if (!p.ok) return;
    expect(p.prompt).toBe('Je fuis');
    expect(p.removedIds).toEqual(['a1', 's1']);
  });

  it('bouton Régénérer d’un indicateur : vise la réponse qui précède l’indicateur', () => {
    const msgs = [m('u1', 'user', 'Je fuis'), m('a1', 'assistant', 'Il te voit'), m('s1', 'assistant', makeSystemIndicator([lineWithRegenRef('Langue', 'a1')]))];
    const fromIndicator = planRegeneration(msgs, 's1');
    expect(fromIndicator.ok && fromIndicator.targetId).toBe('a1');
  });

  it('réponse sans message de la joueuse juste avant (Continuer) : relance la suite au lieu de ne rien faire', () => {
    const msgs = [m('u1', 'user', 'Je fuis'), m('a1', 'assistant', 'Il te voit'), m('a2', 'assistant', 'Suite')];
    const p = planRegeneration(msgs, 'a2');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.mode).toBe('continue');
    expect(p.prompt).toBe(CONTINUE_INSTRUCTION);
    // la réponse a1 reste dans l'historique envoyé (avant : elle disparaissait du contexte)
    expect(p.history.map((x) => x.id)).toEqual(['u1', 'a1']);
    expect(p.removedIds).toEqual(['a2']);
  });

  it('toute première réponse de la conversation : régénérable', () => {
    const p = planRegeneration([m('a1', 'assistant', 'Début')], 'a1');
    expect(p.ok && p.mode).toBe('continue');
    if (p.ok) expect(p.history).toEqual([]);
  });

  it('message introuvable ou message de la joueuse : refus explicite', () => {
    expect(planRegeneration([m('u1', 'user', 'x')], 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    expect(planRegeneration([m('u1', 'user', 'x')], 'u1')).toEqual({ ok: false, reason: 'not-a-reply' });
  });

  it('les constantes suivent les préfixes de l’application', () => {
    expect(TIME_MARKER).toBe(TIME_MARKER_PREFIX);
    expect(makeSystemIndicator(['x']).startsWith(SYSTEM_INDICATOR_PREFIX)).toBe(true);
  });
});

describe('Régénérer — verrou anti-double-envoi', () => {
  it('verrou périmé (pris sans génération active) détecté', () => {
    expect(isStaleGenerationLock({ busy: true, loading: false, hasController: false })).toBe(true);
  });
  it('génération réellement en cours : verrou respecté', () => {
    expect(isStaleGenerationLock({ busy: true, loading: true, hasController: true })).toBe(false);
    expect(isStaleGenerationLock({ busy: true, loading: false, hasController: true })).toBe(false);
    expect(isStaleGenerationLock({ busy: false, loading: false, hasController: false })).toBe(false);
  });
});

describe('Régénérer — branchement dans l’écran de chat (non-régression)', () => {
  const src = readFileSync(path.resolve(__dirname, '../app/(tabs)/chat.tsx'), 'utf8');
  const fn = src.slice(src.indexOf('const handleRegenerate = async'), src.indexOf('// Éditer un message utilisateur'));
  it('utilise le plan (plus de retour silencieux faute de message de la joueuse)', () => {
    expect(fn).toContain('planRegeneration(msgs, assistantMsgId)');
    expect(fn).not.toMatch(/if \(userIdx < 0\) return;/);
    expect(fn).toContain('truncateMessagesAfter(activeWorkspace.id, activeConversation.id, plan.targetId)');
    expect(fn).toContain('await runGeneration(plan.prompt, history)');
  });
  it('génération en cours : un message au lieu de ne rien faire', () => {
    expect(fn).toContain('isStaleGenerationLock(');
    expect(fn).toMatch(/if \(isLoading \|\| generationBusyRef\.current\) \{\s*showToast/);
  });
  it('flux arrêté puis terminé : aucune bulle fantôme', () => {
    expect(src).toMatch(/await callModel\(\);\s*\/\/[^\n]*\n[^\n]*\n\s*if \(controller\.signal\.aborted\) throw/);
  });
  it('les deux boutons Régénérer (bulle et indicateur) passent par handleRegenerate', () => {
    expect(src).toContain('onIndicatorRegenerate={isSimulation ? (id: string) => void handleRegenerate(id) : undefined}');
    expect(src).toContain('? () => handleRegenerate(msg.id)');
  });
});
