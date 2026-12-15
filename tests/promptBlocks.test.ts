import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fullSim, promptBlocksScenarios } from './fixtures/promptBlocksScenarios';
import { ROLEPLAY_RULES, createRuleRenderer, getRuleDef } from '@/services/roleplayRules';
import { buildSimulationPromptInjection } from '@/types/simulation';
import { buildMemoryExtractSystem, buildMemoryRetrySystem, MEMORY_JSON_SCHEMA } from '@/services/memoryPrompts';
import { buildCapabilitiesPrompt } from '@/services/agentCapabilities';
import { buildTasksInjection } from '@/services/chatPrompts';
import { NARRATION_STYLES } from '@/types/simulationNarrationStyles';
import { LANG_SYSTEM_INJECTION } from '@/contexts/LanguageContext';

const snapshot: Record<string, string> = JSON.parse(
  readFileSync(path.join(__dirname, 'fixtures/promptBlocks.snapshot.json'), 'utf8'),
);

describe('blocs rendus modifiables : sans surcharge, identiques au code d’avant', () => {
  it('chaque bloc figé est reproduit à l’octet près', () => {
    const now = promptBlocksScenarios();
    expect(Object.keys(now).sort()).toEqual(Object.keys(snapshot).sort());
    for (const k of Object.keys(snapshot)) expect(now[k], k).toBe(snapshot[k]);
  });

  it('chaque style de narration a son bloc, avec le texte du style', () => {
    for (const s of NARRATION_STYLES) {
      const id = ('style' + s.id[0].toUpperCase() + s.id.slice(1)) as any;
      expect(getRuleDef(id).defaultText).toBe(s.prompt);
    }
  });
});

describe('surcharges des nouveaux blocs', () => {
  it('style, mémoire de partie et modules : la surcharge remplace le défaut', () => {
    const rules = createRuleRenderer({ styleIntrigue: 'Style perso.', memoryHeader: '### MÉMOIRE (perso)', featuresHeader: '### MODULES (perso)', inventoryRule: 'Inventaire perso.' });
    const p = buildSimulationPromptInjection(fullSim('intrigue'), { rules });
    expect(p).toContain('Style perso.');
    expect(p).not.toContain(getRuleDef('styleIntrigue').defaultText);
    expect(p).toContain('### MÉMOIRE (perso)');
    expect(p).toContain('### MODULES (perso)');
    expect(p).toContain('Inventaire perso.');
    expect(p).not.toContain(getRuleDef('inventoryRule').defaultText);
  });

  it('mémoire automatique : les consignes changent, le schéma JSON reste', () => {
    const rules = createRuleRenderer({ memoryExtractRules: 'Règles perso.', memoryExtractIntro: 'Extracteur perso, réponds en JSON.' });
    const sys = buildMemoryExtractSystem(rules);
    expect(sys).toContain('Règles perso.');
    expect(sys).toContain(MEMORY_JSON_SCHEMA);
    expect(sys.startsWith('Extracteur perso, réponds en JSON.')).toBe(true);
    // intro sans « JSON » : la consigne technique est ajoutée
    const sys2 = buildMemoryExtractSystem(createRuleRenderer({ memoryExtractIntro: 'Extracteur perso.' }));
    expect(sys2).toContain(getRuleDef('memoryExtractIntro').technicalFallback!);
    expect(buildMemoryRetrySystem(createRuleRenderer({ memoryRetryNote: 'Relance perso.' }))).toContain(getRuleDef('memoryRetryNote').technicalFallback!);
  });

  it('chat : protocole d’outils surchargé sans marqueur → format technique rajouté', () => {
    const ws: any = { database: { rootFiles: [{ name: 'a.md', type: 'markdown', content: 'x', updatedAt: '2026-01-01' }], folders: [] }, tasks: [], automations: [] };
    const bot: any = { agentTools: [{ id: 'file_read', enabled: true }], connectedApps: [] };
    const out = buildCapabilitiesPrompt(ws, bot, createRuleRenderer({ chatToolsProtocol: 'Utilise les outils.' }));
    expect(out).toContain('Utilise les outils.');
    expect(out).toContain(getRuleDef('chatToolsProtocol').technicalFallback!);
  });

  it('chat : le marqueur [x:…] de la check-list reste fourni par l’application', () => {
    const t = buildTasksInjection([{ id: 'abc', title: 'T' }], createRuleRenderer({ chatTasksMarkerRule: 'Coche avec le marqueur.' }));
    expect(t).toContain('[x:abc]');
    expect(t).toContain('Coche avec le marqueur.');
  });

  it('consignes de langue du chat : défauts = textes d’avant', () => {
    expect(LANG_SYSTEM_INJECTION.fr).toBe('IMPORTANT: Réponds TOUJOURS en français, quelle que soit la langue de la question.');
  });

  it('chaque bloc a un groupe et un emplacement affichables', () => {
    for (const r of ROLEPLAY_RULES) {
      expect(r.title, r.id).toBeTruthy();
      expect(r.description, r.id).toBeTruthy();
    }
  });
});
