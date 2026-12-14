import { describe, expect, it } from 'vitest';
import {
  WRITING_GUIDES_BUDGET,
  buildWritingGuidesBlock,
  condenseGuide,
  makeWritingGuide,
  normalizeWritingGuides,
  writingGuidesUsage,
} from '@/services/writingGuides';
import { buildRoleplayTurn } from '@/services/roleplayPrompt';
import { emptySimulationData } from '@/types/simulation';
import { normalizeRoleplaySettings } from '@/contexts/ProfileContext';

// Guide synthétique (même forme qu'un guide Obsidian : frontmatter, emojis, cadres, sommaire, renvois).
const GUIDE = [
  '---',
  'tags:',
  '  - GUIDES',
  '---',
  '### ╔═══════╗',
  '### 📜 **_Guide du rythme_**',
  '### ╚═══════╝',
  '═════════════',
  '✎👋 _À chaque fois que tu auras lu ce fichier, dis-moi : « bien lu »._',
  '🖇️ **_Redirections:_**',
  '-> [[👋✒️ Guide des types]]',
  '**⌈ＳＯＭＭＡＩＲＥ⌋**',
  '**Chap 1 • 🗞️ PRÉSENTATION**',
  '#### ═════════════',
  '#### **Chap 1 •** 🗞️ **_Principes_**',
  '#### ═════════════',
  '✎ Description: Les règles à respecter.',
  '##### 1• 〰️ Alternance',
  'Alterner une réplique courte, une longue, puis un silence.',
  '###### - _Points de suspension:_',
  'Non-dit et suspense',
].join('\n');

describe('condensation d’un guide', () => {
  const out = condenseGuide(GUIDE);

  it('garde les titres et les règles', () => {
    expect(out).toContain('Alternance : Alterner une réplique courte, une longue, puis un silence.');
    expect(out).toContain('Points de suspension : Non-dit et suspense');
  });

  it('retire frontmatter, emojis, ornements, sommaire, renvois et consignes de lecture', () => {
    expect(out).not.toMatch(/tags|GUIDES|SOMMAIRE|Redirections|bien lu|dis-moi|═|╔|⌈|\[\[/);
    expect(out).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(out).not.toContain('**');
  });

  it('respecte le budget, en sacrifiant d’abord les descriptions puis la fin', () => {
    const long = GUIDE + '\n' + Array.from({ length: 80 }, (_, i) => '##### Règle ' + i + '\nUne règle assez longue pour remplir le budget. Avec une deuxième phrase.').join('\n');
    const c = condenseGuide(long, 1200);
    expect(c.length).toBeLessThanOrEqual(1200);
    expect(c).toContain('Règle 0 : Une règle assez longue pour remplir le budget.');
    expect(c).not.toContain('Avec une deuxième phrase');
    expect(c.trimEnd().endsWith('(guide tronqué : budget atteint)')).toBe(true);
  });
});

describe('guides dans le prompt', () => {
  it('bloc stable borné par le budget global, guides désactivés exclus', () => {
    const a = makeWritingGuide('rythme.mdx', GUIDE);
    expect(a.name).toBe('rythme');
    const b = { ...makeWritingGuide('autre', 'x'.repeat(10) + '\n##### T\n' + 'mot '.repeat(2000)), enabled: true };
    const off = { ...makeWritingGuide('éteint', '##### Off\nNe doit pas apparaître.'), enabled: false };
    const block = buildWritingGuidesBlock([a, b, off]);
    expect(block).toContain('GUIDES D’ÉCRITURE DE LA JOUEUSE');
    expect(block).toContain('#### rythme');
    expect(block).not.toContain('Ne doit pas apparaître');
    expect(block.length).toBeLessThan(WRITING_GUIDES_BUDGET + 400);
    expect(writingGuidesUsage([a, b, off]).budget).toBe(WRITING_GUIDES_BUDGET);
  });

  it('va dans le bloc stable (cache), pas dans le volatile', () => {
    const g = makeWritingGuide('rythme', GUIDE);
    const { stable, volatile } = buildRoleplayTurn(emptySimulationData(), { writingGuides: [g] });
    expect(stable).toContain('#### rythme');
    expect(volatile).not.toContain('GUIDES D’ÉCRITURE');
    expect(buildRoleplayTurn(emptySimulationData(), {}).stable).not.toContain('GUIDES D’ÉCRITURE');
  });

  it('réglages : absents → aucun guide ; relus sans perte', () => {
    expect(normalizeRoleplaySettings(undefined).writingGuides).toEqual([]);
    const g = makeWritingGuide('rythme', GUIDE);
    const back = normalizeRoleplaySettings(JSON.parse(JSON.stringify({ writingGuides: [g] })));
    expect(back.writingGuides[0]).toMatchObject({ name: 'rythme', condensed: g.condensed, enabled: true });
    expect(normalizeWritingGuides([{ name: 'vide', condensed: '  ' }])).toEqual([]);
  });
});
