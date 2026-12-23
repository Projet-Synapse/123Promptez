// Réinitialisation d'un roleplay : repart d'une partie vierge.
//
// Effacé (mémoire de la partie, issue de la conversation) :
//  - mémoire structurée : persona appris, personnages, liens, lieux, factions, journal legacy
//    (la génération repartira de zéro ; l'intervalle de MAJ auto choisi est conservé) ;
//  - fin de partie (gagné / perdu), choix des dilemmes, journal des changements de scène,
//    scène suivie (lieu / présents / sortis) ;
//  - contenu tenu par la mémoire automatique dans les modules : inventaire, compétences,
//    étapes de vie, messages reçus, numéros connus, numéros donnés en attente, besoins.
//
// Conservé (fiches écrites par la joueuse et réglages) : monde (titre, intro, bienvenue,
// contexte, règles, scène en cours, horloge, difficulté, dossiers…), personas, fiches des personnages,
// notes, modules activés, album, contacts, numéro du persona, thème, arrière-plan,
// style de narration, points de sauvegarde.
import type { SimulationData } from '@/types/simulation';
import { emptySimulationMemory } from '@/types/simulationMemory';
import { emptyFeatureContent } from '@/types/simulationFeatureContent';

export function resetSimulationForNewGame(sim: SimulationData): SimulationData {
  const fc = emptyFeatureContent(sim.featureContent);
  return {
    ...sim,
    setupComplete: false,
    memory: emptySimulationMemory({ updateEveryN: sim.memory?.updateEveryN }),
    ending: undefined,
    dilemmaChoices: [],
    sceneLog: [],
    liveScene: undefined,
    featureContent: emptyFeatureContent({
      album: fc.album,
      contacts: fc.contacts,
      personaNumber: fc.personaNumber,
    }),
  };
}
