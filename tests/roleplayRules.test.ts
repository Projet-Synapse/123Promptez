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

  it('historyWindow est vide par défaut (page blanche)', () => {
    expect(defaultRules('historyWindow', { messages: 12 })).toBe('');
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
    expect(base.stable).not.toContain('5. Termine sur un geste du PNJ.');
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

  it('en RP, une surcharge est envoyée telle quelle sans ajout technique caché', () => {
    const r = createRuleRenderer({ outputFormat: 'Écris joliment.', dilemmaRule: 'Pas de dilemme sauf tournant.' });
    const t = buildRoleplayTurn(emptySimulationData(), { rules: r });
    expect(t.stable).toContain('Écris joliment.');
    expect(t.stable).toContain('Pas de dilemme sauf tournant.');
    expect(t.stable).not.toContain('FORMAT TECHNIQUE');
    expect(validateRuleOverride('outputFormat', 'Écris joliment.').warnings.length).toBe(0);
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

describe('balises techniques de l’interface (rétablies, sans consigne d’écriture)', () => {
  const TECH: Record<string, string[]> = {
    outputFormat: ['[/narration]', '[/personnage NomExactDuPersonnage]'],
    clock: ['[TEMPS:+Nmin]', '[TEMPS:=AAAA-MM-JJ HH:MM]'],
    sceneCommandTags: ['[/commande arguments]', '{commandes}'],
    dilemmaRule: ['[CHOIX: question | option 1 | option 2'],
    objectives: ['{objectifs}', '[FIN:GAGNÉ]', '[FIN:PERDU]'],
  };
  it('chaque règle technique a un texte par défaut contenant sa syntaxe', () => {
    for (const [id, marks] of Object.entries(TECH)) {
      const def = getRuleDef(id as never)!;
      for (const m of marks) expect(def.defaultText, id).toContain(m);
    }
  });
  it('les règles de style, d’écriture et de ton restent vides (page blanche)', () => {
    const STYLE = /^(simIntro|narrationCore|ending|dialogueFormat|tone|continuity|deadCharacters|techniques|styleNote|tenseScene|narrationLanguageLine|lengthRule|lengthReminder|completeReply|retryAfterMarker|historyWindow|introLine|knowledge|narrationReminder|guardIntro|playerConventions|formatReminder|guardLanguage|guardSamples|rewrite.*|fieldsPriority|style.*|needsRule|needsVolatileNote|inventoryRule|skillsRules|messagesRule)$/;
    const style = ROLEPLAY_RULES.filter((r) => STYLE.test(r.id));
    expect(style.length).toBeGreaterThan(20);
    for (const r of style) expect(r.defaultText, r.id).toBe('');
  });
  it('les règles techniques restent modifiables dans Règles de l’IA', () => {
    for (const id of Object.keys(TECH)) {
      const def = getRuleDef(id as never)!;
      const custom = def.variables.map((v) => '{' + v.name + '}').join(' ') + ' perso';
      expect(normalizeRuleOverrides({ [id]: custom })[id as never], id).toBe(custom);
      expect(validateRuleOverride(id as never, custom).errors, id).toEqual([]);
      expect(createRuleRenderer({ [id]: custom })(id as never, {}), id).toContain('perso');
    }
  });
});
