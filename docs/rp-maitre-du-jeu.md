# Simulation : l'appli devient maître du jeu

Document de conception à valider avant tout code. Objectif : des RP qui ne
dérivent pas, ne se répètent pas, où le PNJ ne lit pas dans les pensées, et où
l'on peut réellement gagner ou perdre.

Principe : **le modèle raconte, l'appli arbitre.** Tout ce qui doit être juste
(ce que le PNJ sait, les dés, les jauges, la fin) est calculé par l'appli et
transmis au modèle comme un fait, pas comme une suggestion.

## Ce qui existe déjà (et sur quoi on s'appuie)

- `services/roleplayPrompt.ts` sépare déjà le prompt en `stable` (règles, monde,
  persona, PNJ) et `volatile` (état du monde recalculé à chaque tour, placé
  après l'historique). C'est l'endroit naturel pour tout ce qui suit.
- `types/simulationEnding.ts` : marqueurs `[FIN:GAGNÉ]` / `[FIN:PERDU]`, mais
  c'est le modèle qui décide. À remplacer par une décision de l'appli.
- `types/simulationDilemma.ts` : cartes `[CHOIX: …]`, réutilisables pour les
  décisions de fin de tour.
- `SimulationCharacter` n'a que `description` et `traits` : pas d'état intérieur.
- Les liens relationnels de la mémoire (`types/simulationMemory.ts`) ont déjà
  attitude et niveau d'attachement, en texte : on les transformera en jauges.

## Lot 1 : règles de narration et fidélité au personnage

Ne dépend ni du modèle ni de nouvelles données. Petite PR.

1. **Règles fixes du narrateur** ajoutées au bloc stable : ne jamais reformuler
   le message de la joueuse ; ne jamais décider des pensées, gestes ou paroles
   de son persona ; faire agir ou parler au moins un PNJ à chaque tour ; finir
   sur une ouverture (menace, question, choix).
2. **Garde-fou « pas la version connue »** : nouveau champ facultatif par PNJ,
   *Ce que ce personnage n'est PAS* (ex. « pas le Homelander adulte de la
   série : ni sadique ni calculateur, il se croit le héros »), plus 1 ou 2
   *répliques modèles*.
3. **Fiche condensée réinjectée à chaque tour** dans `volatile` : 5 à 8 traits
   clés par PNJ présent (âge, contradictions, peur, désir), pour que la fiche
   ne s'efface pas quand l'historique grossit.
4. **Pas de saut de temps** (`[TEMPS:+…]`) quand la scène est tendue
   (risque d'être repérée au-dessus d'un seuil, voir lot 3).

## Lot 2 : anti-répétition et anti-clichés

1. **Liste noire de clichés**, modifiable dans Réglages (pré-remplie :
   « comme un prédateur », « tu ne peux pas me fuir pour toujours », etc.).
2. **Détecteur de répétition** côté appli : compare la réponse aux 3 précédentes
   (n-grammes de 6 mots) et à la liste noire. Si ça bloque, une seule
   régénération avec la consigne « évite : … ». Jamais plus d'une, pour ne pas
   doubler le temps d'attente sur un modèle local.
3. **Réglages RP par défaut** : température un peu plus haute et pénalité de
   répétition quand le moteur la supporte (Ollama `repeat_penalty`, OpenRouter
   `frequency_penalty`). Remarque : `llmConfig` n'a pas encore ce champ.

## Lot 3 : l'appli décide de ce que le PNJ perçoit

1. **Trois types de contenu dans le message de la joueuse** : paroles, actions,
   pensées. Convention simple : pensées entre `((double parenthèse))` ou via un
   bouton dédié dans la zone de saisie. Les pensées sont affichées en gris.
2. **Filtre de perception** avant l'envoi : les pensées sont retirées de
   l'historique transmis au modèle (remplacées par rien). Il est impossible que
   le PNJ y réponde, puisqu'il ne les reçoit pas.
3. **Jet de discrétion** pour les actions risquées (se cacher, bouger, fuir,
   mentir) : l'appli tire un dé, applique des modificateurs (super-sens du PNJ,
   bruit, distance) et injecte le résultat dans `volatile` :
   « Homelander N'A PAS repéré Kyani. Il a entendu un bruit vers la porte. »
   Le modèle doit raconter ce résultat, réussite comme échec.
4. Détection des actions risquées : d'abord par mots-clés + bouton « action
   risquée » ; plus tard par un petit appel de classement si le modèle est
   rapide.

## Lot 4 : jauges, état intérieur et vraies fins

1. **État intérieur par PNJ**, caché par défaut (visible dans la fiche) :
   humeur, ce qu'il veut maintenant, deux pulsions contraires
   (ex. « être aimé » contre « peur d'être démasqué »). Le modèle propose une
   mise à jour en fin de réponse (marqueur invisible), l'appli la borne et
   l'enregistre.
2. **Jauges relationnelles** par PNJ et par persona (0 à 100) : intérêt,
   confiance, attachement. Elles bougent selon les actions et les jets, et
   peuvent tomber à zéro : le PNJ se désintéresse, part, ne revient pas.
   L'appli injecte « Il est indifférent à Kyani » et le modèle doit s'y tenir.
3. **Jauge de risque** (être repérée) pour les scénarios de fuite/horreur.
4. **Fins décidées par l'appli** : conditions écrites dans les objectifs et
   traduites en règles simples (risque à 100 = PERDU ; sortie atteinte sans
   repérage = GAGNÉ ; relation à 0 = le PNJ quitte l'histoire). À la fin, la
   partie est verrouillée : on peut recommencer ou revenir à une sauvegarde,
   pas continuer comme si de rien n'était. `[FIN:…]` du modèle devient une
   simple proposition que l'appli confirme ou ignore.

## Lot 5 (facultatif) : courte réflexion cachée

Avant d'écrire, une étape cachée de 3 lignes (« que ressent-il, que veut-il,
qu'est-ce qui serait surprenant mais cohérent ? »). Coûteux sur un modèle local
sans carte graphique : désactivé par défaut, conseillé avec une API.

## Ordre proposé

Lot 1, puis 2, puis 3, puis 4. Chaque lot est une PR testable seule. Les lots
1 et 2 améliorent tous les modèles ; les lots 3 et 4 donnent les enjeux réels.

## Questions à trancher

- Convention pour les pensées : `((…))`, un bouton, ou les deux ?
- Une partie terminée : verrouillée définitivement, ou « rejouer depuis la
  dernière sauvegarde » autorisé ?
- Les jauges : visibles par la joueuse (façon jeu) ou cachées (façon roman) ?
