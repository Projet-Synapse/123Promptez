import { describe, it, expect } from 'vitest';
import {
  buildProofreadSystem,
  buildProofreadUser,
  chooseProofreadResult,
  cleanProofreadOutput,
  technicalMarkers,
} from '@/services/roleplayProofread';
import { ROLEPLAY_RULES, createRuleRenderer, getRuleDef, normalizeRuleOverrides } from '@/services/roleplayRules';
import { DEFAULT_ROLEPLAY_SETTINGS, normalizeRoleplaySettings } from '@/contexts/ProfileContext';
import { emptySimulationData } from '@/types/simulation';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';

const scene = [
  '[/narration]',
  'Le hall est silencieux. Les néons grésillent au-dessus des corps alignés contre le comptoir.',
  '',
  '[/personnage Homelander]',
  '"Seven." He counts them slowly, one finger raised. "Seven of them."',
  '',
  '[/narration]',
  'Son regard glisse vers les traces au sol, puis se détourne. Sa main monte vers sa bouche, puis retombe.',
].join('\n');

const prep = [
  "Je relis l'état de la scène. On est dans la première partie — celle où Kyani est encore dans le bâtiment.",
  '',
  'Je pars du message de bienvenue comme point de départ.',
  '',
  "Parier : la scène doit s'installer dans le silence après la violence. Je pose le décor, l'ambiance, et la tension.",
  '',
].join('\n');

describe('garde-fous de la relecture', () => {
  it('accepte une version relue qui retire la préparation et garde la scène', () => {
    const d = chooseProofreadResult(prep + scene, scene);
    expect(d.use).toBe('proofread');
    expect(d.text).toBe(scene);
  });

  it('accepte une simple correction d’orthographe', () => {
    const draft = scene.replace('silencieux', 'silencieu');
    const d = chooseProofreadResult(draft, scene);
    expect(d.use).toBe('proofread');
  });

  it('garde le brouillon si la relecture échoue ou est vide', () => {
    expect(chooseProofreadResult(scene, null)).toMatchObject({ use: 'draft', text: scene });
    expect(chooseProofreadResult(scene, '   ')).toMatchObject({ use: 'draft', text: scene });
    expect(chooseProofreadResult(scene, '<think>hmm</think>')).toMatchObject({ use: 'draft', text: scene });
  });

  it('garde le brouillon si la relecture est beaucoup plus courte ou plus longue', () => {
    expect(chooseProofreadResult(scene, '[/narration]\nLe hall est silencieux.')).toMatchObject({ use: 'draft' });
    expect(chooseProofreadResult(scene, scene + '\n' + scene + ' Encore un paragraphe ajouté qui rallonge beaucoup le texte de la scène.')).toMatchObject({ use: 'draft' });
  });

  it('garde le brouillon si un marqueur technique est perdu, modifié, ajouté ou déplacé', () => {
    expect(chooseProofreadResult(scene, scene.replace('[/personnage Homelander]\n', ''))).toMatchObject({ use: 'draft', reason: 'marqueurs techniques modifiés ou perdus' });
    expect(chooseProofreadResult(scene, scene.replace('[/personnage Homelander]', '[/personnage Homlander]'))).toMatchObject({ use: 'draft' });
    const withEnd = scene + '\n[CHOIX: Tu avances ? | Oui | Non]\n[FIN:PERDU]';
    expect(chooseProofreadResult(withEnd, scene)).toMatchObject({ use: 'draft' });
    expect(chooseProofreadResult(withEnd, withEnd.replace('[FIN:PERDU]', '[FIN:GAGNÉ]'))).toMatchObject({ use: 'draft' });
    expect(chooseProofreadResult(withEnd, withEnd.replace('silencieux', 'calme'))).toMatchObject({ use: 'proofread' });
    const timed = '[TEMPS:+10min]\n' + scene + '\n[/deplacer hall]';
    expect(chooseProofreadResult(timed, timed)).toMatchObject({ use: 'proofread' });
    expect(chooseProofreadResult(timed, scene + '\n[/deplacer hall]')).toMatchObject({ use: 'draft' });
    expect(chooseProofreadResult(timed, '[TEMPS:+10min]\n' + scene)).toMatchObject({ use: 'draft' });
  });

  it('liste les marqueurs techniques dans l’ordre', () => {
    expect(technicalMarkers('[TEMPS:+1h]\n[/narration] x <<<char:Bob>>> [CHOIX: a | b] [FIN:GAGNÉ] [/inventaire clé]'))
      .toEqual(['[TEMPS:+1h]', '[/narration]', '<<<char:Bob>>>', '[CHOIX: a | b]', '[FIN:GAGNÉ]', '[/inventaire clé]']);
  });
});

describe('nettoyage de la réponse de relecture', () => {
  it('retire raisonnement balisé, délimiteurs, bloc de code et étiquette', () => {
    expect(cleanProofreadOutput('<think>je relis</think>' + scene)).toBe(scene);
    expect(cleanProofreadOutput('<<<BROUILLON>>>\n' + scene + '\n<<<FIN_BROUILLON>>>')).toBe(scene);
    expect(cleanProofreadOutput('```markdown\n' + scene + '\n```')).toBe(scene);
    expect(cleanProofreadOutput('Version corrigée :\n\n' + scene)).toBe(scene);
  });

  it('prépare la consigne et le brouillon', () => {
    const sys = buildProofreadSystem('Consigne.', { narrationLanguage: 'français', personaName: 'Kyani' });
    expect(sys).toBe('Consigne.\n\nLangue de la narration : français\nPersonnage de la joueuse : Kyani');
    expect(buildProofreadUser(' abc ')).toBe('<<<BROUILLON>>>\nabc\n<<<FIN_BROUILLON>>>');
  });
});

describe('consigne de relecture éditable', () => {
  it('est un bloc « Règles de l’IA » avec un texte par défaut non vide', () => {
    const def = getRuleDef('proofread');
    expect(def.placement).toBe('proofread');
    expect(def.defaultText.length).toBeGreaterThan(100);
    expect(ROLEPLAY_RULES.filter((r) => r.id === 'proofread')).toHaveLength(1);
  });

  it('la surcharge de la joueuse remplace le texte par défaut', () => {
    const ov = normalizeRuleOverrides({ proofread: 'Relis et corrige seulement les fautes.' });
    expect(createRuleRenderer(ov)('proofread')).toBe('Relis et corrige seulement les fautes.');
    expect(createRuleRenderer({})('proofread')).toBe(getRuleDef('proofread').defaultText);
  });

  it('n’entre pas dans le prompt de réponse du roleplay', () => {
    const turn = buildRoleplayTurn(emptySimulationData(), {});
    const marker = 'Tu relis un brouillon de réponse de roleplay';
    expect(turn.stable).not.toContain(marker);
    expect(turn.volatile).not.toContain(marker);
  });
});

describe('réglage de la relecture', () => {
  it('est activé par défaut et respecte le choix de la joueuse', () => {
    expect(DEFAULT_ROLEPLAY_SETTINGS.proofread).toBe(true);
    expect(normalizeRoleplaySettings({}).proofread).toBe(true);
    expect(normalizeRoleplaySettings({ proofread: false }).proofread).toBe(false);
    expect(normalizeRoleplaySettings({ proofread: 'non' }).proofread).toBe(true);
  });
});
