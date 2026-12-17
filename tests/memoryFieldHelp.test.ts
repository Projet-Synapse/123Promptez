import { describe, expect, it } from 'vitest';
import {
  MEMORY_ACCORD_FICHE_FIELDS, MEMORY_CHARACTER_FICHE_FIELDS, MEMORY_EVENT_FICHE_FIELDS, MEMORY_FIELD_HELP,
  MEMORY_OBJECT_FICHE_FIELDS, MEMORY_PERSONA_FICHE_FIELDS, MEMORY_RELATION_FICHE_FIELDS,
} from '@/types/simulationMemory';

const lists = [MEMORY_CHARACTER_FICHE_FIELDS, MEMORY_EVENT_FICHE_FIELDS, MEMORY_OBJECT_FICHE_FIELDS, MEMORY_RELATION_FICHE_FIELDS, MEMORY_ACCORD_FICHE_FIELDS, MEMORY_PERSONA_FICHE_FIELDS];

describe('textes d’aide de la mémoire', () => {
  it('chaque champ texte a une aide (le curseur d’attachement a la sienne à part)', () => {
    for (const l of lists) for (const f of l as any[]) {
      if (f.key === 'attachmentLevel') continue;
      expect(f.placeholder, f.key).toBeTruthy();
    }
    expect(MEMORY_FIELD_HELP.attachment).toBeTruthy();
  });
  it('génériques : ni exemple, ni réplique, ni nom propre ; courts', () => {
    const all = [...lists.flatMap((l) => (l as any[]).map((f) => f.placeholder ?? '')), ...Object.values(MEMORY_FIELD_HELP)];
    for (const t of all) {
      expect(t).not.toMatch(/\bex\.|par exemple|«|»|"|Homelander|Vought/i);
      expect(t.length).toBeLessThanOrEqual(160);
    }
  });
  it('les champs « Traits clés » et « N’est pas » ont disparu de la fiche', () => {
    const keys = MEMORY_CHARACTER_FICHE_FIELDS.map((f) => f.key as string);
    expect(keys).not.toContain('coreTraits');
    expect(keys).not.toContain('notThis');
    expect(keys).not.toContain('sampleLines');
  });
});
