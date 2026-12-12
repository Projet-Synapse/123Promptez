import { describe, expect, it } from 'vitest';
import {
  cleanModelReply, containsHistoryMarker, NO_MARKER_RULE, sanitizeHistory, stripHistoryMarkers,
} from '@/services/historyMarker';
import { cutAtSentenceEnd } from '@/services/sentenceCut';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData } from '@/types/simulation';

const MURPHY =
  'Le son a été minuscule. Un froissement de tissu. Un souffle retenu. Mais dans ce silence de tombeau, minuscule est *enorm';

describe('stripHistoryMarkers / containsHistoryMarker', () => {
  it('reconnaît les variantes du marqueur', () => {
    for (const m of [
      "[... 1638 car. tronques dans l'historique]",
      '[… 2034 car. tronqués dans l’historique]',
      '[...2034 caractères tronqués dans l\'historique]',
      '[... 12 chars tronquées de l\'historique]',
    ]) {
      expect(containsHistoryMarker(`texte ${m}`)).toBe(true);
      expect(stripHistoryMarkers(`texte ${m}`)).toBe('texte');
    }
  });
  it('retire un marqueur en cours d’écriture pendant le flux', () => {
    expect(stripHistoryMarkers('Il se tait. [... 16')).toBe('Il se tait.');
    expect(stripHistoryMarkers('Il se tait. [... 1638 car. tronq')).toBe('Il se tait.');
  });
  it('ne touche pas au texte normal ni aux crochets légitimes', () => {
    const t = 'Il lit [[Homelander]] et [x] puis [...] et « [… suite] ».';
    expect(containsHistoryMarker(t)).toBe(false);
    expect(stripHistoryMarkers(t)).toBe(t);
    expect(stripHistoryMarkers('Total : 3 car. et 5 [tronqué]')).toBe('Total : 3 car. et 5 [tronqué]');
  });
  it('garde les retours à la ligne du reste du message', () => {
    expect(stripHistoryMarkers("A.\n\nB. [... 40 car. tronques dans l'historique]")).toBe('A.\n\nB.');
  });
});

describe('cleanModelReply', () => {
  it('cas Murphy : revient à la dernière phrase complète, sans mot coupé ni italique ouvert', () => {
    const r = cleanModelReply(`${MURPHY}\n[... 1638 car. tronques dans l'historique]`);
    expect(r.hadMarker).toBe(true);
    expect(r.text).toBe('Le son a été minuscule. Un froissement de tissu. Un souffle retenu.');
    expect(r.text).not.toContain('enorm');
  });
  it('réponse sans marqueur : inchangée', () => {
    const r = cleanModelReply('Elle sourit. *Un instant.*');
    expect(r).toEqual({ text: 'Elle sourit. *Un instant.*', hadMarker: false });
  });
  it('marqueur dans un bloc personnage : le bloc reste fermé', () => {
    const t = "<<<narr>>>\nLa porte claque.\n<<<char:Homelander>>>\nSa voix est douce. Trop douce. *Douce comme du mi [... 2034 car. tronques dans l'historique]";
    const r = cleanModelReply(t);
    expect(r.hadMarker).toBe(true);
    expect(r.text.endsWith('Trop douce.')).toBe(true);
    expect(r.text).not.toMatch(/tronqu/);
  });
});

describe('sanitizeHistory', () => {
  it('nettoie l’historique envoyé au modèle sans muter l’original', () => {
    const original = [
      { role: 'user', content: 'Salut' },
      { role: 'assistant', content: `${MURPHY} [... 1638 car. tronques dans l'historique]` },
      { role: 'assistant', content: "[... 5 car. tronques dans l'historique]" },
    ];
    const snapshot = JSON.stringify(original);
    const clean = sanitizeHistory(original);
    expect(clean).toHaveLength(2);
    expect(clean[1].content).toBe(MURPHY);
    expect(clean.some((m) => /tronqu/.test(m.content))).toBe(false);
    expect(JSON.stringify(original)).toBe(snapshot);
  });
});

describe('consigne anti-imitation', () => {
  it('est rappelée en fin de prompt de roleplay', () => {
    const { volatile } = buildRoleplayTurn(emptySimulationData(), {});
    expect(volatile).toContain(NO_MARKER_RULE);
  });
});

describe('cutAtSentenceEnd', () => {
  it('texte propre et court : inchangé', () => {
    expect(cutAtSentenceEnd('Bonjour. Ça va ?')).toEqual({ text: 'Bonjour. Ça va ?', cut: false });
  });
  it('ferme l’italique et les guillemets laissés ouverts', () => {
    expect(cutAtSentenceEnd('*Il sourit. Puis il').text).toBe('*Il sourit.*');
    expect(cutAtSentenceEnd('« Viens. Ne dis rien. Et').text).toBe('« Viens. Ne dis rien.»');
  });
  it('respecte max sans couper un mot et ajoute au plus un « … »', () => {
    const t = 'Première phrase complète. Deuxième phrase complète. Troisième phrase complète.';
    const r = cutAtSentenceEnd(t, { max: 60, ellipsis: true });
    expect(r.cut).toBe(true);
    expect(r.text).toBe('Première phrase complète. Deuxième phrase complète.…');
    expect(r.text.length).toBeLessThanOrEqual(61);
    expect(cutAtSentenceEnd(t, { max: 60 }).text).toBe('Première phrase complète. Deuxième phrase complète.');
  });
  it('sans fin de phrase : s’arrête au dernier espace', () => {
    expect(cutAtSentenceEnd('un deux trois quatre cinq six', { max: 16 }).text).toBe('un deux trois');
  });
  it('retire un en-tête de bloc resté seul', () => {
    expect(cutAtSentenceEnd('<<<narr>>>\nIl part.\n<<<char:Anna>>>\nElle att').text).toBe('<<<narr>>>\nIl part.');
  });
});
