import { describe, expect, it } from 'vitest';
import { normalizeSimulationData } from '@/types/simulation';
import { checkNarrationLanguage, detectForeignLanguage } from '@/services/narrationLanguageCheck';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { narrationLanguageName } from '@/services/roleplayNarration';

const EN = 'He turns slowly toward the window, and the light of the room falls on his face as he waits for an answer that does not come.';
const FR = 'Il se tourne lentement vers la fenêtre, et la lumière de la pièce tombe sur son visage tandis qu’il attend une réponse qui ne vient pas.';

describe('langue de la narration (champ du roleplay)', () => {
  it('parties existantes : français, sans perte', () => {
    const s = normalizeSimulationData({ world: { title: 'T', introduction: 'Intro', rules: 'R' } });
    expect(s.world.narrationLanguage).toBe('fr');
    expect(s.world.introduction).toBe('Intro');
    expect(normalizeSimulationData({ world: { narrationLanguage: 'klingon' } }).world.narrationLanguage).toBe('fr');
  });
  it('choix conservé ; injecté dans le prompt seulement si la joueuse active le bloc', () => {
    const s = normalizeSimulationData({ world: { title: 'T', narrationLanguage: 'es' } });
    expect(normalizeSimulationData(JSON.parse(JSON.stringify(s))).world.narrationLanguage).toBe('es');
    const blank = buildRoleplayTurn(s, { narrationLanguage: s.world.narrationLanguage });
    expect(blank.volatile).not.toContain('espagnol');
    const custom = buildRoleplayTurn(s, {
      narrationLanguage: s.world.narrationLanguage,
      ruleOverrides: { narrationLanguageLine: 'Narration en {langue}.' },
    });
    expect(custom.volatile).toContain('espagnol');
  });
});

describe('vérification de la langue de la narration', () => {
  it('paragraphe anglais dans une narration en français : détecté', () => {
    expect(detectForeignLanguage(EN, 'fr')).toBe('en');
    const r = checkNarrationLanguage({}, '<<<char:Homelander>>>\n« You know what? »\n<<<narr>>>\n' + EN, 'fr');
    expect(r?.language).toBe('en');
  });
  it('narration française, même avec des répliques anglaises : rien', () => {
    expect(detectForeignLanguage(FR, 'fr')).toBeNull();
    expect(detectForeignLanguage(FR + ' « I am the best, and you know that the world is mine. »', 'fr')).toBeNull();
    expect(checkNarrationLanguage({}, '<<<char:H>>>\n« ' + EN + ' »\n<<<narr>>>\n' + FR, 'fr')).toBeNull();
  });
  it('court ou ambigu : rien ; langue cible non latine : pas de vérification', () => {
    expect(detectForeignLanguage('He waits.', 'fr')).toBeNull();
    expect(detectForeignLanguage(EN, 'ja')).toBeNull();
    expect(detectForeignLanguage(FR, 'en')).toBe('fr');
  });
  it('nom de langue', () => {
    expect(narrationLanguageName('en')).toBe('anglais');
  });
});
