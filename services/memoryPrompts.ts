// memoryPrompts — prompts de la mémoire automatique (passe d'extraction JSON).
//
// Les consignes viennent des blocs « Règles de l'IA » (modifiables) ; seul le
// schéma JSON reste dans le code : l'application lit cette structure champ par
// champ (parsing), la modifier casserait la mémoire automatique.
import { defaultRules, type RuleRender } from '@/services/roleplayRules';

/** Schéma JSON attendu — technique, non modifiable. */
export const MEMORY_JSON_SCHEMA = `{
  "persona": [{"name":"string","summary":"string"}],
  "characters": [{"name":"string","aliases":"autres noms, séparés par des virgules?","summary":"string","characterCategory":"principal|secondaires|enjeux|anecdotiques","age":"nombre en chiffres seulement, ex. 24?","physique":"string?","personality":"string?","extraInfo":"string?","nationality":"string?","status":"vivant|mort?","resurrection":false}],
  "links": [{"name":"string","summary":"string?","linkSubsection":"objets|rapports|evenements|accords","owner":"string?","origin":"string?","interlocutors":"string?","dynamics":"string?","attitude":"string?","attachmentLevel":"string?","participants":"string?","time":"string?","location":"string?","proposedBy":"string?","completed":false}],
  "places": [{"name":"string","summary":"string","kind":"pays|villes|zones|lieux"}],
  "factions": [{"name":"string","summary":"string","kind":"populations|institutions|teams|lignees","members":["nom de personnage"]}],
  "inventory": [{"name":"string","quantity":1,"description":"string?","carriedByPersona":true}],
  "contactMessages": [{"from":"string","content":"string","influence":"string?"}],
  "inventoryRemoved": [{"name":"string","reason":"perdu|donné|consommé|volé|autre"}],
  "discoveredNumbers": [{"name":"string","number":"xxx-xxx","source":"chat|paper"}],
  "personaNumberGivenTo": ["string"],
  "skillXp": [{"name":"string","xp":10,"description":"string?","notion":"string?"}],
  "needDeltas": {"hunger":0,"energy":0,"hygiene":0,"social":0,"fun":0,"mood":0},
  "lifeStages": [{"title":"string","description":"string","when":"string?","impact":"string"}],
  "unknownMessages": [{"senderName":"string?","number":"xxx-xxx?","content":"string","suspicious":false}]
}`;

/** Prompt système de la passe d'extraction. */
export function buildMemoryExtractSystem(rules: RuleRender = defaultRules): string {
  return `${rules('memoryExtractIntro')}\n${MEMORY_JSON_SCHEMA}\n${rules('memoryExtractRules')}`;
}

/** Relance stricte quand la première réponse n'était pas un JSON lisible. */
export function buildMemoryRetrySystem(rules: RuleRender = defaultRules): string {
  return `${buildMemoryExtractSystem(rules)}\n\n${rules('memoryRetryNote')}`;
}
