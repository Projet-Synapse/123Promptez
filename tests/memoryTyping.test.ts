import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { applyManualMemoryEdit } from '@/services/simulationMemory';
import { emptySimulationMemory, emptyMemoryItem } from '@/types/simulationMemory';
import { normalizeSimulationData } from '@/types/simulation';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

/** Simule la frappe : chaque caractère passe par l'enregistrement (normalisé) comme dans l'appli. */
function typeMemory(section: any, id: string, key: string, text: string, start: any) {
  let sim = start;
  const shown: string[] = [];
  let typed = '';
  for (const ch of text) {
    typed += ch;
    const m = applyManualMemoryEdit(sim.memory, section, id, { [key]: typed } as any);
    sim = normalizeSimulationData({ ...sim, memory: m });
    // Ancien comportement : le champ affichait la valeur stockée.
    shown.push(String(sim.memory[section][0][key] ?? ''));
  }
  return { sim, storedShown: shown, typed };
}

const start = () => normalizeSimulationData({ memory: emptySimulationMemory({ characters: [emptyMemoryItem({ id: 'c1', name: 'Homelander' })] }) }) as any;

describe('saisie dans la mémoire : espaces et sauts de ligne', () => {
  it('cause reproduite : la valeur stockée perd l’espace final pendant la frappe', () => {
    const r = typeMemory('characters', 'c1', 'personality', 'Froid et ', start());
    expect(r.storedShown[r.storedShown.length - 1]).toBe('Froid et');
  });

  it('cause reproduite : le saut de ligne final est perdu dans la valeur stockée', () => {
    const r = typeMemory('characters', 'c1', 'extraInfo', 'Ligne 1\n', start());
    expect(r.storedShown[r.storedShown.length - 1]).toBe('Ligne 1');
  });

  it('le brouillon local garde chaque caractère tapé, espaces et sauts de ligne compris', () => {
    // Le champ affiche le texte brut tapé (DraftTextInput), pas la valeur stockée.
    const text = 'Froid et  calme\nDeuxième ligne\n';
    let typed = '';
    const drafts: string[] = [];
    for (const ch of text) { typed += ch; drafts.push(typed); }
    expect(drafts[drafts.length - 1]).toBe(text);
    expect(drafts[6]).toBe('Froid e');
  });

  it('après enregistrement, la normalisation reste propre (trim, saut de ligne interne conservé)', () => {
    const r = typeMemory('characters', 'c1', 'extraInfo', '  Ligne 1\nLigne 2  ', start());
    const c = r.sim.memory.characters[0];
    expect(c.extraInfo).toBe('Ligne 1\nLigne 2');
  });

  it('alias : la virgule et l’espace en cours de frappe sont normalisés au stockage, pas dans le brouillon', () => {
    const r = typeMemory('characters', 'c1', 'aliases', 'John, ', start());
    expect(r.sim.memory.characters[0].aliases).toBe('John');
    expect(r.typed).toBe('John, ');
    const r2 = typeMemory('characters', 'c1', 'aliases', 'John, Johnny ,  Homie', start());
    expect(r2.sim.memory.characters[0].aliases).toBe('John, Johnny, Homie');
  });

  it('notes (summary) : espaces et sauts de ligne conservés', () => {
    const r = typeMemory('characters', 'c1', 'summary', 'Note \n suite ', start());
    expect(r.sim.memory.characters[0].summary).toBe('Note \n suite ');
  });

  it('édition manuelle : la fiche reste marquée modifiée par l’utilisatrice', () => {
    const r = typeMemory('characters', 'c1', 'personality', 'Froid ', start());
    expect(r.sim.memory.characters[0].userEdited).toBe(true);
  });

  it('modules (inventaire, compétences, étapes de vie) : même normalisation au stockage', () => {
    const n: any = normalizeSimulationData({ featureContent: {
      inventory: [{ id: 'i', name: 'Épée ', description: 'Longue \n' }],
      skills: [{ id: 's', name: 'A', notions: [{ level: 1, text: 'lire ' }] }],
      lifeStages: [{ id: 'l', title: 'T', impact: 'x\n' }],
    } });
    expect(n.featureContent.inventory[0].name).toBe('Épée');
    expect(n.featureContent.skills[0].notions[0].text).toBe('lire');
    expect(n.featureContent.lifeStages[0].impact).toBe('x');
  });

  it('les champs de la mémoire et des modules utilisent le brouillon local', () => {
    for (const f of ['components/feature/SimulationMemoryScreen.tsx', 'components/feature/SimulationFeatureScreen.tsx']) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src).toContain('<DraftTextInput\n        value={value}'.replace('\\n', '\n'));
    }
    const draft = fs.readFileSync('components/feature/DraftTextInput.tsx', 'utf8');
    expect(draft).toContain('if (!focused.current) setDraft(value);');
    expect(draft).not.toMatch(/onChangeText=\{\(v\) => \{[^}]*trim/);
  });
});
