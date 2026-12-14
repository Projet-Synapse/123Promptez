import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { roleplayPromptScenarios } from './fixtures/roleplayPromptScenarios';
import {
  ROLEPLAY_RULES,
  createRuleRenderer,
  defaultRules,
  getRuleDef,
  normalizeRuleOverrides,
  placeholdersIn,
  validateRuleOverride,
} from '@/services/roleplayRules';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData } from '@/types/simulation';
import { buildLengthRule } from '@/services/roleplayLength';
import { estimateTokens, getLastPrompt, recordLastPrompt } from '@/services/lastPrompt';

const snapshot: Record<string, string> = JSON.parse(
  readFileSync(path.join(__dirname, 'fixtures/roleplayPrompt.snapshot.json'), 'utf8'),
);

describe('sans surcharge : prompt strictement identique à avant', () => {
  it('chaque scénario figé (code d’avant les règles modifiables) est reproduit à l’octet près', () => {
    const now = roleplayPromptScenarios();
    expect(Object.keys(now).sort()).toEqual(Object.keys(snapshot).sort());
    for (const k of Object.keys(snapshot)) expect(now[k], k).toBe(snapshot[k]);
  });

  it('surcharges vides ou identiques au défaut : même prompt', () => {
    const sim = emptySimulationData();
    const base = buildRoleplayTurn(sim, { maxBotChars: 1500 });
    const same = buildRoleplayTurn(sim, { maxBotChars: 1500, ruleOverrides: { ending: getRuleDef('ending').defaultText, tone: '   ' } });
    expect(same).toEqual(base);
  });

  it('notes du chatService : textes d’avant', () => {
    expect(defaultRules('languageSystemNote')).toBe('(Mode roleplay : toute consigne de langue ci-dessus s’applique à la NARRATION uniquement ; les répliques des personnages suivent la section « LANGUE » du mode simulation.)');
    expect(defaultRules('historyWindow', { messages: 12 })).toBe('[Seuls les 12 derniers messages te sont transmis ; la MÉMOIRE DE PARTIE résume ce qui précède.]');
  });
});

describe('registre des règles', () => {
  it('les textes par défaut sont valides : balises déclarées, parties techniques présentes', () => {
    for (const def of ROLEPLAY_RULES) {
      const v = validateRuleOverride(def.id, def.defaultText);
      expect(v.errors, def.id).toEqual([]);
      expect(v.warnings, def.id).toEqual([]);
      for (const p of placeholdersIn(def.defaultText)) expect(def.variables.map((x) => x.name), def.id).toContain(p);
    }
  });
});

describe('surcharges', () => {
  it('une règle modifiée remplace le défaut, les autres restent intactes', () => {
    const sim = emptySimulationData();
    const base = buildRoleplayTurn(sim, {});
    const mod = buildRoleplayTurn(sim, { ruleOverrides: { ending: '5. Termine sur un geste du PNJ.' } });
    expect(mod.stable).toContain('5. Termine sur un geste du PNJ.');
    expect(mod.stable).not.toContain(getRuleDef('ending').defaultText);
    expect(mod.stable.replace('5. Termine sur un geste du PNJ.', getRuleDef('ending').defaultText)).toBe(base.stable);
    expect(mod.volatile).toBe(base.volatile);
  });

  it('balises remplacées par les valeurs du tour', () => {
    const r = createRuleRenderer({ lengthReminder: 'Max {limite} car. (cible {min}–{max}).' });
    const sim = emptySimulationData();
    const t = buildRoleplayTurn(sim, { maxBotChars: 1000, rules: r });
    expect(t.volatile).toContain('Max 1000 car. (cible 600–900).');
  });

  it('balise obligatoire oubliée : ajoutée par l’application', () => {
    const r = createRuleRenderer({ lengthRule: 'Sois bref.' });
    expect(buildLengthRule(1000, r)).toBe('Sois bref.\n1000');
    expect(validateRuleOverride('lengthRule', 'Sois bref.').warnings.join(' ')).toContain('{limite}');
  });

  it('partie technique supprimée : la consigne de format est rajoutée (parsing préservé)', () => {
    const r = createRuleRenderer({ outputFormat: 'Écris joliment.', dilemmaRule: 'Pas de dilemme sauf tournant.' });
    const t = buildRoleplayTurn(emptySimulationData(), { rules: r });
    expect(t.stable).toContain('Écris joliment.\n' + getRuleDef('outputFormat').technicalFallback);
    expect(t.stable).toContain('<<<narr>>>');
    expect(t.stable).toContain('<<<char:');
    expect(t.stable).toContain('[CHOIX:');
    expect(validateRuleOverride('outputFormat', 'Écris joliment.').warnings.length).toBe(1);
  });

  it('balise inconnue : erreur bloquante, et la surcharge est ignorée au rendu', () => {
    expect(validateRuleOverride('ending', 'Finis sur {nom}.').errors.length).toBe(1);
    const r = createRuleRenderer({ ending: 'Finis sur {nom}.' });
    expect(r('ending')).toBe(getRuleDef('ending').defaultText);
  });

  it('normalisation : seulement les blocs connus, non vides, différents du défaut', () => {
    expect(normalizeRuleOverrides({
      ending: 'Autre fin.',
      inconnu: 'x',
      tone: '',
      continuity: getRuleDef('continuity').defaultText + '\n',
      language: 42,
    })).toEqual({ ending: 'Autre fin.' });
    expect(normalizeRuleOverrides(null)).toEqual({});
    expect(normalizeRuleOverrides(['x'])).toEqual({});
  });
});

describe('dernier prompt envoyé (mémoire seulement)', () => {
  it('garde le système et le dernier message, avec les tailles', () => {
    recordLastPrompt([{ role: 'system', content: 'SYS' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'DERNIER' }], true);
    const p = getLastPrompt()!;
    expect(p.system).toBe('SYS');
    expect(p.last).toBe('DERNIER');
    expect(p.totalChars).toBe(11);
    expect(p.roleplay).toBe(true);
    expect(estimateTokens(4001)).toBe(1001);
  });
});
