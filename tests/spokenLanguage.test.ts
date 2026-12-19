import { describe, expect, it, vi } from 'vitest';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { buildCharacterGuardBlock, selectPresentCharacters } from '@/services/roleplayNarration';
import { getRuleDef, createRuleRenderer, ROLEPLAY_RULES, validateRuleOverride, normalizeRuleOverrides } from '@/services/roleplayRules';
import { stripLanguageDirectives } from '@/services/languagePrompt';
import { applyManualMemoryEdit } from '@/services/simulationMemory';
import { buildSystemPrompt } from '@/services/chatService';
import { emptySimulationData, emptyPersona, normalizeSimulationData } from '@/types/simulation';
import {
  MEMORY_CHARACTER_FICHE_FIELDS, emptyMemoryItem, emptySimulationMemory, mergeMemoryItems, normalizeSimulationMemory,
} from '@/types/simulationMemory';

vi.mock('@/services/agentCapabilities', () => ({ buildCapabilitiesPrompt: () => '', buildWorkspaceContextPrompt: () => '' }));
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const homelander = emptyMemoryItem({ name: 'Homelander', personality: 'jeune, naïf', spokenLanguage: 'anglais américain' });
const stillwell = emptyMemoryItem({ name: 'Madelyn Stillwell', personality: 'maternelle' });

describe('fiche personnage : langue parlée', () => {
  it('champ facultatif présent dans la fiche, vide par défaut', () => {
    const f = MEMORY_CHARACTER_FICHE_FIELDS.find((x) => x.key === 'spokenLanguage');
    expect(f?.label).toContain('Langue parlée');
    expect(f?.placeholder).toContain('déduit');
    expect(emptyMemoryItem({ name: 'X' }).spokenLanguage).toBeUndefined();
  });
  it('anciennes fiches (sans le champ) : chargées sans erreur, aller-retour JSON inchangé', () => {
    const legacy = { characters: [{ id: 'a', name: 'Vieux', key: 'vieux', summary: 's', userEdited: true, age: '30', updatedAt: 'x' }] };
    const mem = normalizeSimulationMemory(JSON.parse(JSON.stringify(legacy)));
    expect(mem.characters[0].name).toBe('Vieux');
    expect(mem.characters[0].spokenLanguage).toBeUndefined();
    expect(normalizeSimulationMemory(JSON.parse(JSON.stringify(mem))).characters[0]).toEqual(mem.characters[0]);
  });
  it('enregistrée, synchronisée (JSON) et relue', () => {
    const mem = emptySimulationMemory({ characters: [homelander] });
    const back = normalizeSimulationMemory(JSON.parse(JSON.stringify(mem)));
    expect(back.characters[0].spokenLanguage).toBe('anglais américain');
  });
  it('saisie manuelle : définie, modifiée, effacée', () => {
    let mem = emptySimulationMemory({ characters: [stillwell] });
    mem = applyManualMemoryEdit(mem, 'characters', stillwell.id, { spokenLanguage: ' anglais ' });
    expect(mem.characters[0].spokenLanguage).toBe('anglais');
    mem = applyManualMemoryEdit(mem, 'characters', stillwell.id, { spokenLanguage: '' });
    expect(mem.characters[0].spokenLanguage).toBeUndefined();
  });
  it('la mise à jour automatique de la mémoire ne l’écrase pas', () => {
    for (const userEdited of [true, false]) {
      const prev = { ...homelander, userEdited };
      const merged = mergeMemoryItems([prev], [emptyMemoryItem({ name: 'Homelander', summary: 'nouveau fait' })]);
      expect(merged[0].spokenLanguage, String(userEdited)).toBe('anglais américain');
    }
  });
});

describe('fiche condensée de fin de prompt', () => {
  it('vide par défaut (page blanche) et active si la joueuse surcharge guardIntro/guardLanguage', () => {
    expect(buildCharacterGuardBlock([homelander, stillwell], ['Homelander entre dans la pièce.'])).toBe('');
    const rules = createRuleRenderer({ guardIntro: 'Personnages :', guardLanguage: 'Langue parlée : {langue_parlee}.' });
    const block = buildCharacterGuardBlock([homelander, stillwell], ['Homelander entre dans la pièce.'], rules);
    expect(block).toContain('- Homelander');
    expect(block).toContain('Langue parlée : anglais américain.');
    expect(block.match(/Langue parlée/g)?.length).toBe(1);
    expect(buildCharacterGuardBlock([stillwell], ['Madelyn Stillwell sourit.'], rules)).not.toContain('Langue parlée');
  });
  it('un personnage avec SEULEMENT une langue apparaît quand même si le bloc est activé', () => {
    const only = emptyMemoryItem({ name: 'Kimiko', spokenLanguage: 'japonais' });
    const rules = createRuleRenderer({ guardIntro: 'Personnages :', guardLanguage: 'Langue parlée : {langue_parlee}.' });
    expect(buildCharacterGuardBlock([only], ['Kimiko est là.'], rules)).toContain('Langue parlée : japonais.');
    expect(selectPresentCharacters([only], []).map((c) => c.name)).toEqual(['Kimiko']);
  });
  it('texte de la fiche borné', () => {
    const long = emptyMemoryItem({ name: 'Bavard', spokenLanguage: 'x'.repeat(300) });
    const rules = createRuleRenderer({ guardIntro: 'Personnages :', guardLanguage: 'Langue parlée : {langue_parlee}.' });
    const line = buildCharacterGuardBlock([long], ['Bavard parle.'], rules).split('\n').find((l) => l.includes('Langue parlée'))!;
    expect(line.length).toBeLessThan(120);
  });
  it('la phrase est une règle modifiable (Règles de l’IA)', () => {
    expect(ROLEPLAY_RULES.some((r) => r.id === 'guardLanguage')).toBe(true);
    expect(validateRuleOverride('guardLanguage', 'Il parle : {langue_parlee}.').errors).toEqual([]);
    const rules = createRuleRenderer({ guardIntro: 'Personnages :', guardLanguage: 'Parle : {langue_parlee}.' });
    expect(buildCharacterGuardBlock([homelander], ['Homelander'], rules)).toContain('Parle : anglais américain.');
  });
});

describe('persona : langue parlée', () => {
  it('facultative, conservée à la normalisation, anciens personas inchangés', () => {
    const sim = emptySimulationData();
    sim.personas = [emptyPersona({ id: 'p1', name: 'Moi', spokenLanguage: ' français ' }), emptyPersona({ id: 'p2', name: 'Ancien' })];
    const back = normalizeSimulationData(JSON.parse(JSON.stringify(sim)));
    expect(back.personas[0].spokenLanguage).toBe('français');
    expect(back.personas[1].spokenLanguage).toBeUndefined();
    expect('spokenLanguage' in emptyPersona({ name: 'x' })).toBe(false);
  });
  it('apparaît dans le bloc persona du prompt seulement si renseignée', () => {
    const sim = emptySimulationData();
    sim.personas = [emptyPersona({ id: 'p1', name: 'Moi', identity: 'étudiante', spokenLanguage: 'français' })];
    sim.activePersonaId = 'p1';
    expect(buildRoleplayTurn(sim, {}).stable).toContain('Langue parlée : français');
    sim.personas = [emptyPersona({ id: 'p1', name: 'Moi', identity: 'étudiante' })];
    expect(buildRoleplayTurn(sim, {}).stable).not.toContain('Langue parlée : ');
  });
});

describe('une seule ligne de langue', () => {
  const line = getRuleDef('narrationLanguageLine').defaultText;
  it('vide par défaut (page blanche)', () => {
    expect(line).toBe('');
  });
  it('n’est pas injectée par défaut, mais respecte la surcharge si définie', () => {
    const t = buildRoleplayTurn(emptySimulationData(), { narrationLanguage: 'es' });
    expect(t.stable).not.toContain('### LANGUE');
    expect(t.volatile).not.toContain('Langue : la narration');
    const custom = buildRoleplayTurn(emptySimulationData(), { narrationLanguage: 'es', ruleOverrides: { narrationLanguageLine: 'Narration en {langue}.' } });
    expect(custom.volatile).toContain('Narration en espagnol.');
  });
  it('aucune ligne d’exemple, aucun nom de personnage ni de langue en dur', () => {
    expect(line).not.toMatch(/Homelander|américain|anglais|japonais|« [^»]*[.!?] »|exemple|ex\./i);
  });
  it('modifiable via les surcharges', () => {
    const t = buildRoleplayTurn(emptySimulationData(), { ruleOverrides: { narrationLanguageLine: 'Langues : {langue}.' } });
    expect(t.volatile).toContain('Langues : français.');
  });
  it('surcharges des anciens blocs supprimés : ignorées sans erreur', () => {
    const base = buildRoleplayTurn(emptySimulationData(), {});
    const old = buildRoleplayTurn(emptySimulationData(), { ruleOverrides: { language: 'Ancienne règle', languageReminder: 'Ancien rappel', languageSystemNote: 'Ancienne note' } });
    expect(old).toEqual(base);
    expect(normalizeRuleOverrides({ language: 'Ancienne règle', languageReminder: 'x' })).toEqual({});
  });
});

describe('prompt général neutralisé en roleplay', () => {
  it('retire seulement les phrases qui imposent une langue', () => {
    const generic = 'Tu es un assistant utile et précis. Réponds toujours en français. Sois concis.\nIMPORTANT: Always respond in English, whatever the question.\nTu cites tes sources.';
    const out = stripLanguageDirectives(generic);
    expect(out).toContain('Tu es un assistant utile et précis.');
    expect(out).toContain('Sois concis.');
    expect(out).toContain('Tu cites tes sources.');
    expect(out).not.toMatch(/en français|in English/i);
  });
  it('variantes : « réponds dans la langue de l’utilisateur », « écris en anglais », « toujours en français »', () => {
    for (const s of ['Réponds dans la langue de l’utilisateur.', 'Tu écris en anglais.', 'Parle toujours en français.', 'Respond in French.', 'Réponds en français, sauf si on te parle dans une autre langue.']) {
      expect(stripLanguageDirectives('A. ' + s + ' B.'), s).not.toMatch(/langue|anglais|français|French/);
    }
  });
  it('sans consigne de langue : texte identique', () => {
    const t = 'Tu es un narrateur. Décris la scène avec soin !\nNe sois pas bavard ?';
    expect(stripLanguageDirectives(t)).toBe(t);
    expect(stripLanguageDirectives('')).toBe('');
  });
  const bot: any = { kbSources: [], faqItems: [], llmConfig: { systemPrompt: 'Tu es un assistant. Réponds toujours en français, quelle que soit la langue de la question. Sois clair.' } };
  const ws: any = { systemPrompt: '', modes: [] };
  it('buildSystemPrompt : le prompt système de la joueuse est transmis tel quel en roleplay comme en chat', () => {
    const rp = buildSystemPrompt(bot, ws, null, [], 'RÈGLES RP', { roleplay: true });
    expect(rp).toContain('Réponds toujours en français');
    expect(rp).toContain('Sois clair.');
    expect(rp).not.toContain('Mode roleplay');
    expect(rp.startsWith('RÈGLES RP')).toBe(true);
    const chat = buildSystemPrompt(bot, ws, null, [], undefined, {});
    expect(chat).toContain('Réponds toujours en français');
    expect(bot.llmConfig.systemPrompt).toContain('Réponds toujours en français');
  });
  it('prompt général qui n’était QUE une consigne de langue : rien d’ajouté', () => {
    const only: any = { kbSources: [], faqItems: [], llmConfig: { systemPrompt: 'Réponds toujours en français.' } };
    const rp = buildSystemPrompt(only, ws, null, [], 'RÈGLES RP', { roleplay: true });
    expect(rp).not.toContain('Mode roleplay');
  });
  it('« Langue préférée » du profil non injectée en roleplay', () => {
    const profile: any = { name: 'M', bio: '', role: '', language: 'français', aiMemory: [] };
    expect(buildSystemPrompt(bot, ws, profile, [], '', { roleplay: true })).not.toContain('Langue préférée');
    expect(buildSystemPrompt(bot, ws, profile, [], '', {})).toContain('Langue préférée: français');
  });
});
