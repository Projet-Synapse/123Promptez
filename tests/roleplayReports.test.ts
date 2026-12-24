import { describe, it, expect } from 'vitest';
import {
  REPORT_KINDS, REPORTS_MAX, REMINDER_MAX_CHARS,
  normalizeRoleplayReports, normalizeReportKinds, addRoleplayReport, removeRoleplayReport,
  buildExamineUser, buildExamineSystem, cleanExamineOutput, formatReportText,
  buildRegenerationBlock, buildReportsReminder, previousTurnsBefore, type RoleplayReport,
} from '@/services/roleplayReports';
import { createRuleRenderer, getRuleDef, normalizeRuleOverrides, RULE_GROUPS } from '@/services/roleplayRules';
import { normalizeRoleplaySettings, DEFAULT_ROLEPLAY_SETTINGS } from '@/contexts/ProfileContext';
import { isStoryMarker } from '@/services/regeneration';

const base = (i: number, over: Partial<RoleplayReport> = {}): RoleplayReport => ({
  id: 'r' + i,
  at: '2026-12-24T20:00:00.000Z',
  conversationId: 'c1',
  conversationTitle: 'Partie ' + i,
  messageId: 'm' + i,
  kinds: ['hallucination'],
  detail: '',
  faultyText: 'Réponse fautive ' + i,
  previousTurns: [{ role: 'user', content: 'Tour précédent ' + i }],
  analysis: 'Analyse ' + i,
  status: 'examined',
  ...over,
});

describe('types de faute', () => {
  it('propose les six types validés', () => {
    expect(REPORT_KINDS.map((k) => k.label)).toEqual(['Hallucination', 'Contradiction', 'Enjeu déformé', 'Stagnation', 'Consigne ignorée', 'Forme négligée']);
  });
  it('ignore les types inconnus et les doublons', () => {
    expect(normalizeReportKinds(['form', 'x', 'form', 'stake'])).toEqual(['form', 'stake']);
  });
});

describe('profil : les rapports survivent au rechargement', () => {
  it('défaut : aucun rapport', () => {
    expect(DEFAULT_ROLEPLAY_SETTINGS.reports).toEqual([]);
    expect(normalizeRoleplaySettings(undefined).reports).toEqual([]);
  });
  it('un profil enregistré garde ses rapports', () => {
    const saved = JSON.parse(JSON.stringify({ ...DEFAULT_ROLEPLAY_SETTINGS, reports: [base(1), base(2, { status: 'raw', analysis: '' })] }));
    const r = normalizeRoleplaySettings(saved).reports;
    expect(r.map((x) => x.id)).toEqual(['r1', 'r2']);
    expect(r[0].faultyText).toBe('Réponse fautive 1');
    expect(r[1].status).toBe('raw');
  });
  it('entrées invalides ignorées, nombre borné', () => {
    const many = Array.from({ length: REPORTS_MAX + 5 }, (_, i) => base(i));
    expect(normalizeRoleplayReports([null, 3, {}, ...many]).length).toBe(REPORTS_MAX);
    expect(normalizeRoleplayReports('nope')).toEqual([]);
  });
  it('ajout et suppression', () => {
    const list = addRoleplayReport([base(1)], base(2));
    expect(list.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(removeRoleplayReport(list, 'r1').map((r) => r.id)).toEqual(['r2']);
  });
});

describe('examen par l’IA', () => {
  it('le message d’examen contient signalement, tours précédents et réponse fautive', () => {
    const u = buildExamineUser({ kinds: ['contradiction', 'stagnation'], detail: 'le lieu a changé', previousTurns: [{ role: 'user', content: 'J’ouvre la porte.' }], faultyText: 'Texte fautif' });
    expect(u).toContain('Contradiction, Stagnation');
    expect(u).toContain('le lieu a changé');
    expect(u).toContain('J’ouvre la porte.');
    expect(u).toContain('<<<RÉPONSE_SIGNALÉE>>>\nTexte fautif\n<<<FIN_RÉPONSE_SIGNALÉE>>>');
  });
  it('la consigne système est le bloc éditable', () => {
    expect(buildExamineSystem('Consigne perso.', { personaName: 'Lina' })).toBe('Consigne perso.\n\nPersonnage de la joueuse : Lina');
  });
  it('nettoie l’analyse ; vide si rien d’exploitable', () => {
    expect(cleanExamineOutput('~~~BLOC~~~\nRapport.\n~~~BLOC~~~'.replace(/~~~BLOC~~~/g, '\u0060\u0060\u0060'))).toBe('Rapport.');
    expect(cleanExamineOutput('')).toBe('');
    expect(cleanExamineOutput(null)).toBe('');
  });
  it('les tours précédents excluent indicateurs et marqueurs', () => {
    const msgs = [
      { id: 'a', role: 'user', content: 'Salut' },
      { id: 'b', role: 'assistant', content: 'Réponse 1' },
      { id: 'c', role: 'assistant', content: '⟦TEMPS⟧Jour 2' },
      { id: 'd', role: 'user', content: 'Suite' },
      { id: 'e', role: 'assistant', content: 'Fautive' },
    ];
    expect(previousTurnsBefore(msgs, 'e', isStoryMarker).map((t) => t.content)).toEqual(['Salut', 'Réponse 1', 'Suite']);
  });
});

describe('régénération et rappel', () => {
  it('le bloc de régénération suit la consigne éditable et contient le rapport', () => {
    const rules = createRuleRenderer({ reportRegenerate: 'Consigne de régénération perso.' });
    const b = buildRegenerationBlock(base(1, { detail: 'détail' }), rules);
    expect(b.startsWith('Consigne de régénération perso.')).toBe(true);
    expect(b).toContain('Détail donné par la joueuse : détail');
    expect(b).toContain('Réponse fautive 1');
    expect(b).toContain('Analyse 1');
  });
  it('signalement brut : le bloc s’appuie sur les types cochés', () => {
    const b = buildRegenerationBlock(base(1, { status: 'raw', analysis: '' }));
    expect(b).toContain('examen automatique n’a pas abouti');
    expect(b).not.toContain('Analyse du rapport');
  });
  it('aucun rappel sans rapport ; rappel des 3 derniers, du plus récent au plus ancien', () => {
    expect(buildReportsReminder([])).toBe('');
    const r = buildReportsReminder([base(1), base(2), base(3), base(4)]);
    expect(r).not.toContain('Analyse 1');
    expect(r.indexOf('Analyse 4')).toBeLessThan(r.indexOf('Analyse 3'));
    expect(r.indexOf('Analyse 3')).toBeLessThan(r.indexOf('Analyse 2'));
  });
  it('rappel borné en taille', () => {
    const big = [1, 2, 3].map((i) => base(i, { analysis: 'x'.repeat(5000) }));
    expect(buildReportsReminder(big).length).toBeLessThanOrEqual(REMINDER_MAX_CHARS);
  });
  it('en-tête modifié par la joueuse : sa version est utilisée', () => {
    expect(buildReportsReminder([base(1)], createRuleRenderer({ reportReminder: 'Rappel perso :\n{rapports}' }))).toMatch(/^Rappel perso :/);
  });
  it('texte lisible du rapport', () => {
    const t = formatReportText(base(1, { kinds: ['form'], detail: 'd' }));
    expect(t).toContain('Types de faute : Forme négligée');
    expect(t).toContain('Réponse fautive 1');
  });
});

describe('Règles de l’IA : blocs des signalements modifiables', () => {
  it('trois blocs dans la rubrique « Signalements des réponses »', () => {
    expect(RULE_GROUPS.some((g) => g.id === 'signalements')).toBe(true);
    for (const id of ['reportExamine', 'reportRegenerate', 'reportReminder'] as const) {
      expect(getRuleDef(id).group).toBe('signalements');
      expect(getRuleDef(id).defaultText.trim().length).toBeGreaterThan(0);
      const custom = id === 'reportReminder' ? 'Rappel perso : {rapports}' : 'Texte perso';
      expect(normalizeRuleOverrides({ [id]: custom })[id]).toBe(custom);
    }
  });
});
