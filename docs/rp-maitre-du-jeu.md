# Simulation : l'appli devient maître du jeu

Document de conception. Les trois choix ouverts ont été tranchés (voir
« Décisions »). Objectif : des RP qui ne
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
  attitude et niveau d'attachement (−10…+10), en texte et affichés dans la
  Mémoire : les nouvelles jauges (lot 4) sont un état séparé et caché, voir
  plus bas.
- `types/simulationSaves.ts` et `SimulationSavesScreen` : points de sauvegarde
  existants (instantané de `SimulationData` + position dans le fil,
  `nearestSaveAtOrBefore`). Le lot 4 s'appuie dessus pour la reprise d'une
  partie perdue.
- Les fiches de personnages vivent dans `memory.characters`
  (`SimulationMemoryItem` : âge, physique, personnalité, infos, emplacement).
  Les champs ajoutés au lot 1 y vont ; `SimulationData.characters` est l'ancien
  format, toujours lu par le prompt.

## Lot 1 : règles de narration et fidélité au personnage

Ne dépend ni du modèle ni de nouvelles tables. Petite PR. Doit fonctionner
aussi bien avec un petit modèle Ollama sur processeur qu'avec une API (xAI).

1. **Règles fixes du narrateur** ajoutées au bloc stable : ne jamais reformuler
   le message de la joueuse ; ne jamais décider des pensées, gestes ou paroles
   de son persona (ni écrire une réplique pour lui) ; faire agir ou parler au
   moins un PNJ à chaque tour ; ne pas répéter une phrase déjà écrite aux tours
   précédents ; finir sur une ouverture (menace, question, choix). Format :
   actions en italique (`*…*`), répliques précédées du nom, en alternance
   courte, dans le format de blocs existant (`<<<narr>>>` / `<<<char:Nom>>>`).
   Un **court exemple de bonne réponse**, générique, accompagne les règles :
   un petit modèle imite mieux qu'il n'obéit.
2. **Garde-fou « version propre à cette fiche »** : champs facultatifs sur la
   fiche d'un personnage : *Ce que ce personnage n'est PAS* (ex. « pas le
   Homelander adulte de la série : ni sadique ni calculateur, il se croit le
   héros »), *Traits clés* (résumé court) et 1 ou 2 *répliques modèles* dans le
   ton voulu.
3. **Fiche condensée réinjectée à chaque tour** dans `volatile`, juste avant la
   réponse : pour chaque PNJ présent (cité dans les derniers messages, 3 au
   maximum) les traits clés (5 à 8 : âge, contradictions, peur, désir), le
   « n'est PAS » et les répliques modèles. Sans *Traits clés* saisis, l'appli
   en tire un extrait court de la fiche. La fiche complète reste dans le bloc
   stable ; seul le résumé est répété, pour qu'il ne s'efface pas quand
   l'historique grossit.
4. **Pas de saut de temps pendant une scène tendue.** Règle dans le prompt et
   application côté appli : si la scène est tendue, le marqueur `[TEMPS:+…]`
   est ignoré (retiré, horloge inchangée) et le modèle est prévenu de ne pas en
   écrire. Tant que la jauge de risque n'existe pas (lot 4), « scène tendue »
   est estimé par une liste de mots-clés dans les derniers messages (se cacher,
   fuir, danger, sang, cri…). Au lot 4, la jauge de risque remplace cette
   heuristique.

**Livré (lot 1).** `services/roleplayNarration.ts` (règles, exemple, fiche
condensée, scène tendue) ; champs de fiche *Traits clés*, *Ce que ce personnage
n'est PAS* et *Répliques modèles* dans Mémoire › Personnages ; tests dans
`tests/` (`pnpm test`, lancé par la CI). Limites connues : la règle « ne répète
aucune phrase » n'est qu'une consigne (le détecteur côté appli arrive au
lot 2) ; la détection de scène tendue est une heuristique par mots-clés.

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

**Livré (lot 2).** `services/roleplayRepetition.ts` ; Réglages › Roleplay :
interrupteur *Anti-répétition* et *Liste noire de clichés* (une expression par
ligne, `*` = 0 à 3 mots, appliquée à toutes les parties). Détection : suite de
6 mots identiques (avec au moins 2 mots porteurs de sens) ou phrase de 6 mots et
plus à 75 % identique à une des 3 réponses précédentes, ou cliché de la liste.
Une seule réécriture (« évite : … »), la meilleure des deux versions est gardée.
En roleplay, température plancher de 0,85 et `repeat_penalty` 1,15 sur Ollama
(équivalent `frequency_penalty` sur un serveur local OpenAI-compatible) ; le
moteur xAI/Claude passe par l'Edge Function, qui ne transmet pas de pénalité.

## Retours de jeu après la 1.7.18 : ton de la scène

Constat (partie « Laser Baby », modèle local Murphy) : la scène établit un
Homelander en état de choc après la mort de l’otage, mais la réponse le joue
« calme mais tendu », qui traque la joueuse et lui laisse une « dernière
chance ». C’était la réplique de l’**exemple de bonne réponse** du lot 1, à
peine traduite, poussée par la règle 5 (« termine sur une menace qui
approche »). Un petit modèle recopie un exemple au lieu d’appliquer une règle.

**Principe (Marianne) : les instructions apprennent au modèle COMMENT écrire
(techniques, outils, principes), jamais QUOI dire.** Aucun exemple de scène, de
réplique ou de situation dans le prompt ; un test le garantit.

**Livré (ton de la scène).** Dans `services/roleplayNarration.ts` :
- l’exemple est supprimé ; à la place, des **techniques d’écriture des
  dialogues** condensées : voix propre à chaque personnage, imperfection,
  ponctuation expressive, rythme (courte / longue / silence), typographie
  (italique, gras, crochets, parenthèses, chevauchements, coupures, mots
  collés ou espacés, sons du corps), types de communication, registre qui
  évolue avec l’émotion, « montre, ne dis pas » ;
- règle 5 : une ouverture quelconque (question, geste, silence, pensée,
  décision en suspens) ;
- règle 7 (ton) : la tension n’est pas obligatoire ; ni les styles de
  narration ni la règle de temps continu ne valent contre la fiche ou l’état
  établi de la scène. La règle 8 (continuité) garde un état fort tant que rien
  ne l’a changé. La règle « scène tendue » devient « temps continu » (elle ne
  porte que sur l’horloge) ;
- **langue** : narration dans la langue de l’appli ; chaque personnage parle la langue
  de sa fiche (champ facultatif « Langue parlée »), sinon celle déduite de son origine
  connue dans son univers, sans jamais traduire ses répliques
  (section LANGUE en tête du prompt + rappel en fin). En roleplay, la consigne
  de langue du prompt générique ne vaut que pour la narration ;
- liste noire : équivalents anglais, ajoutés une fois aux listes enregistrées
  (`bannedDefaultsVersion`).

**Livré (rappel de scène).** `SimulationWorld.currentScene` (« Scène en
cours / état des personnages », Roleplay ▸ Éditer) et
`buildSceneRecallBlock` : en fin du bloc volatile, juste avant le rappel de
narration et la fiche condensée, la situation en cours et le principe « un
personnage n’agit que sur ce qu’il sait ou perçoit ». Sans scène saisie, les 8
premiers messages reçoivent la fin de l’introduction (900 caractères au plus) ;
au-delà, rien (pas de rappel périmé). Ordre du volatile : état du monde,
injections du tour, longueur, marqueur, langue, **rappel de scène**, **rappel
de narration + fiche condensée**, temps continu. Le champ est tenu à la main ;
sa mise à jour automatique relève de l’état intérieur du lot 4.

**Livré (dilemmes durables).** Constat : un choix n’était qu’un message
« ➤ Choix : … » dans un historique tronqué (10 à 15 messages), et la carte
(question, options) était retirée du texte envoyé. Désormais :
- `SimulationData.dilemmaChoices` : `{ question, choice, turn, options, at }`,
  enregistré au clic (`recordDilemmaChoice` : un nouveau choix efface ceux d’une
  branche abandonnée), dans l’état donc dans les sauvegardes. Migration : absent
  → liste vide ; les choix des anciennes parties sont retrouvés dans les
  messages (`deriveDilemmaChoices`) ;
- à chaque tour, `effectiveDilemmaChoices` recoupe l’état avec les messages
  (source de vérité de la branche affichée) et le bloc volatile « CHOIX DÉJÀ
  FAITS ET LEURS CONSÉQUENCES » rappelle les 5 derniers, une ligne chacun, plus
  le choix du tour en cours. Il se place après le rappel de scène, avant la
  fiche condensée ;
- la carte reste dans l’historique envoyé :
  `⟦Dilemme posé : … — Options : … / …⟧` ;
- règle 2 : exception explicite, l’option choisie est l’action de la joueuse ;
  la règle des dilemmes dit qu’un choix est définitif ;
- les mises à jour d’horloge et de fin en fin de génération partent du dernier
  état enregistré (et non d’une copie prise avant l’envoi), pour ne pas effacer
  un choix enregistré entre-temps.
Limite : les conséquences ne sont pas résumées par l’appli (seuls question et
choix sont rappelés) ; un résumé des effets relève des jauges du lot 4.

**Livré (guides d’écriture).** `services/writingGuides.ts` +
`components/feature/WritingGuidesCard.tsx` (Paramètres ▸ Roleplay) : la joueuse
importe ou colle ses guides. Rien n’est en dur dans l’appli. Condensation
déterministe (sans appel au modèle) : frontmatter, balises MDX, emojis,
ornements (cadres, flèches, lettres pleine chasse), sommaire, renvois
`[[…]]` et consignes de lecture retirés ; chaque section devient une ligne
« Titre : règle ». Au-delà de 3 000 caractères par guide : les descriptions de
chapitres tombent (titres gardés), puis une phrase par règle, puis les
intitulés sans règle, puis coupe aux lignes entières (« guide tronqué »). Le
bloc va dans le prompt **stable** (cache moteur), après les dossiers de
connaissances, dans un budget global de 3 000 caractères affiché dans les
réglages ; il ne prime ni sur les règles du roleplay, ni sur les fiches, ni
sur la scène. La version condensée est retouchable, chaque guide activable.
Seule la version condensée est enregistrée (profil), pas le fichier source.

## Lot 3 : l'appli décide de ce que le PNJ perçoit

1. **Trois types de contenu dans le message de la joueuse** : paroles, actions,
   pensées. Les pensées se saisissent des **deux façons** (décision) :
   `((double parenthèses))` dans le message, **et** un bouton « Pensée » dans la
   zone de saisie (il bascule la saisie en mode pensée : le texte est enveloppé
   dans `((…))` à l'envoi, de sorte que les deux chemins donnent le même
   résultat). Un message peut mélanger paroles, actions et pensées. Les pensées
   sont affichées en gris côté joueuse. Parenthèses non fermées : tout ce qui
   suit `((` est traité comme une pensée (mieux vaut cacher à tort que fuiter).
2. **Filtre de perception** avant l'envoi : les pensées sont retirées de
   l'historique transmis au modèle (remplacées par rien). Il est impossible que
   le PNJ y réponde, puisqu'il ne les reçoit pas. Même filtre pour tout ce qui
   dérive de l'historique et revient dans le prompt : la mise à jour
   automatique de la Mémoire, les résumés et les sauvegardes lues par le modèle,
   sinon les pensées fuiteraient par là.
3. **Jet de discrétion** pour les actions risquées (se cacher, bouger, fuir,
   mentir) : l'appli tire un dé, applique des modificateurs (super-sens du PNJ,
   bruit, distance) et injecte le résultat dans `volatile` :
   « Homelander N'A PAS repéré Kyani. Il a entendu un bruit vers la porte. »
   Le modèle doit raconter ce résultat, réussite comme échec. Le résultat chiffré
   n'est pas montré à la joueuse (voir jauges cachées, lot 4).
4. Détection des actions risquées : d'abord par mots-clés + bouton « action
   risquée » ; plus tard par un petit appel de classement si le modèle est
   rapide.

## Lot 4 : jauges, état intérieur, vraies fins et reprise

1. **État intérieur par PNJ**, **caché** (jamais affiché pendant la partie) :
   humeur, ce qu'il veut maintenant, deux pulsions contraires
   (ex. « être aimé » contre « peur d'être démasqué »). Le modèle propose une
   mise à jour en fin de réponse (marqueur invisible), l'appli la borne et
   l'enregistre.
2. **Jauges relationnelles** par PNJ et par persona (0 à 100) : intérêt,
   confiance, attachement. Elles bougent selon les actions et les jets, et
   peuvent tomber à zéro : le PNJ se désintéresse, part, ne revient pas.
   L'appli injecte « Il est indifférent à Kyani » et le modèle doit s'y tenir.
3. **Jauge de risque** (être repérée) pour les scénarios de fuite/horreur ;
   elle remplace l'heuristique de « scène tendue » du lot 1.
4. **Jauges cachées, comme dans un roman** (décision) : aucune jauge, barre ni
   chiffre n'est affichée pendant la partie. La joueuse ne la perçoit que par la
   narration : l'appli traduit les paliers en indices que le modèle doit
   raconter (risque élevé : « il est tout près, il hésite à tourner la tête » ;
   intérêt qui chute : réponses plus courtes, regard ailleurs). Les valeurs
   sont stockées dans l'état de la partie (donc dans les sauvegardes). Le niveau
   d'attachement −10…+10 de la Mémoire, qui est lui visible, reste un résumé
   descriptif ; en mode maître du jeu il est masqué pour ne pas dévoiler la
   jauge cachée (à confirmer au moment du lot).
5. **Fins décidées par l'appli** : conditions écrites dans les objectifs et
   traduites en règles simples (risque à 100 = PERDU ; sortie atteinte sans
   repérage = GAGNÉ ; relation à 0 = le PNJ quitte l'histoire). `[FIN:…]` du
   modèle devient une simple proposition que l'appli confirme ou ignore. À la
   fin, la partie est **verrouillée** : on ne peut plus écrire, régénérer,
   modifier ni supprimer un message pour contourner le résultat (pas
   d'annulation libre).
6. **Reprise depuis une sauvegarde** (décision) : la seule issue, hors
   recommencer, est de reprendre depuis un point de sauvegarde. Sur
   `types/simulationSaves.ts` (déjà là : instantané de l'état + position dans le
   fil) :
   - l'écran de fin propose « Reprendre depuis une sauvegarde » (liste des
     points, le plus récent d'abord, via `nearestSaveAtOrBefore`) et
     « Recommencer » ;
   - l'appli crée des **sauvegardes automatiques** (début de partie, puis
     toutes les N répliques et avant une action risquée, anneau de
     sauvegardes auto limité pour ne pas saturer `SIMULATION_SAVES_MAX`), pour
     qu'il y ait toujours un point de reprise raisonnable ; les sauvegardes
     manuelles restent possibles ;
   - la reprise restaure l'état complet, jauges et état intérieur compris, et
     supprime les messages postérieurs ; les dés ne rejouent pas à
     l'identique (nouveau tirage), le hasard n'est donc pas « rembobinable » ;
   - la partie perdue et sa fin ne sont pas effacées de l'historique des
     parties tant que la joueuse n'a pas repris.

## Lot 5 (facultatif) : courte réflexion cachée

Avant d'écrire, une étape cachée de 3 lignes (« que ressent-il, que veut-il,
qu'est-ce qui serait surprenant mais cohérent ? »). Coûteux sur un modèle local
sans carte graphique : désactivé par défaut, conseillé avec une API.


## Priorité des champs de la joueuse (audit anti-contradiction)

Bloc `fieldsPriority` (groupe Cadre), toujours envoyé juste après les Règles du
roleplay, et redit en une ligne dans le rappel de narration de fin de prompt :

- ses champs (règles, fiches, persona, contexte, scène en cours, objectifs, style,
  connaissances) et ce que la scène a établi priment sur les consignes générales ;
- un personnage n'utilise que les capacités de sa fiche ou du monde (pas d'emprunt au persona) ;
- jamais de pensée, d'émotion, de perception ni d'action décidée pour le persona ;
- un état émotionnel fort ne bascule pas sans déclencheur raconté.

Défauts neutralisés lors de l'audit : règle 3 (« au moins un PNJ agit ») → « fais
vivre le monde » quand des PNJ sont présents, selon leur état ; styles « Intrigue
soutenue » et « Émotionnel » (plus de tension imposée ni de fin « sur une tension ») ;
besoins (le persona n'est plus décrit à sa place) ; exemples de répliques retirés des
modules (inventaire, messages, doubles crochets) ; la mémoire automatique passe sous
les fiches et la scène écrites par la joueuse. Le rappel de langue arrive maintenant
en fin de prompt (juste avant la règle de temps continu), plus explicite.

## Règles de l'IA visibles et modifiables

Paramètres ▸ Roleplay ▸ **Règles de l'IA (roleplay, simulation et chat)** ▸ « Ouvrir les règles ».

- **Registre unique** : `services/roleplayRules.ts` contient tous les blocs injectés
  (`ROLEPLAY_RULES` : identifiant, groupe, titre, emplacement, texte par défaut,
  balises, parties techniques). Les modules qui assemblent le prompt
  (`roleplayNarration`, `simulation.ts`, `simulationDilemma`, `simulationClock`,
  `simulationEnding`, `simulationNarrationStyles`, `roleplayLength`, `historyMarker`,
  `simulationRoleplayFormat`, `roleplayRepetition`, `writingGuides`, `roleplayPrompt`,
  `chatService`, `simulationMemory` / `memoryPrompts`, `simulationFeatureContent`,
  `simulationNeeds`, `simulationKnowledge`, `types/simulationMemory`, `agentCapabilities`,
  `chatPrompts`, `ollamaService`, `LanguageContext`) lisent leurs textes ici via un rendu `RuleRender`. Pour faire évoluer
  un défaut, modifier `defaultText` dans ce fichier.
- **Surcharges seulement** : `profile.roleplay.ruleOverrides` = `{ [idDuBloc]: texte }`,
  synchronisé dans `public.user_app_data` (ligne `data_type = 'profile'`, colonne
  `data` jsonb, chemin `roleplay → ruleOverrides`). Pas de migration : même table,
  mêmes RLS (chaque utilisatrice ne lit et n'écrit que sa ligne ; lecture serveur
  avec le rôle service). Un bloc absent suit le texte du code. Lecture :
  `select user_id, updated_at, data->'roleplay'->'ruleOverrides' from public.user_app_data where data_type = 'profile';`
- **Balises** `{variable}` remplacées à l'envoi (ex. `{limite}`, `{langue}`,
  `{scene}`, `{liste}`) ; la liste de chaque bloc est affichée dans l'écran. Une
  balise inconnue bloque l'enregistrement ; une balise obligatoire oubliée est
  rajoutée en fin de bloc.
- **Parties techniques protégées** : `<<<narr>>>` / `<<<char:Nom>>>` (format),
  `[TEMPS:…]` (horloge), `[CHOIX: …]` (dilemmes), `[FIN:GAGNÉ]` / `[FIN:PERDU]`
  (objectifs). Si une surcharge les retire, l'appli ajoute une consigne de format
  (`technicalFallback`) : le parsing ne casse pas. Les marqueurs eux-mêmes et le
  séparateur « ⟦CONTEXTE DE SCÈNE…⟧ » ne sont pas modifiables.
- **Voir le prompt envoyé** : dernier prompt réellement assemblé (système et dernier
  message), tailles en caractères, estimation en jetons (≈ 4 car./jeton), bouton
  Copier. En mémoire seulement (`services/lastPrompt.ts`), mis à jour à chaque appel,
  relances et réécritures comprises.
- **Non-régression** : `tests/roleplayRules.test.ts` compare, sans surcharge, le
  prompt assemblé à un instantané figé produit par le code d'avant
  (`tests/fixtures/roleplayPrompt.snapshot.json`, scénarios dans
  `tests/fixtures/roleplayPromptScenarios.ts`). Quand un défaut change volontairement,
  régénérer l'instantané.
- **Tout ce qui est envoyé à l'IA est modifiable** (groupes de l'écran) :
  - *Styles de narration* : la consigne de chacun des 6 styles ;
  - *Mémoire de partie, modules et connaissances* : en-tête de la mémoire de partie,
    en-tête et consignes des modules (inventaire, compétences, messages, besoins),
    en-tête des connaissances du monde ;
  - *Mémoire automatique et résumé de fin* (appels séparés) : rôle et règles
    d'extraction, relance stricte, consignes de première génération / mise à jour,
    résumé « Explorer la suite » ;
  - *Chat 123Promptez (hors roleplay)* : consigne de langue (une par langue
    d'interface), modes Rapide / Réfléchie, titre des capacités, protocoles
    d'outils et de questionnaire, check-list des tâches, tâches dues, agents,
    historique tronqué, contexte raccourci de l'IA locale ;
  - *Anti-répétition* : les trois textes de `{raison}` de la réécriture.
- **Restent dans le code, volontairement** :
  - les marqueurs lus par l'application : `<<<narr>>>`, `<<<char:…>>>`, `[TEMPS:…]`,
    `[CHOIX: …]`, `[FIN:…]`, `[x:<id>]` (tâches), `[OUTIL:…]`, `[QUESTIONNAIRE:…]`,
    le séparateur « ⟦CONTEXTE DE SCÈNE…⟧ » ;
  - le schéma JSON de la mémoire automatique (`MEMORY_JSON_SCHEMA`,
    `services/memoryPrompts.ts`) : l'application lit chaque champ ;
  - les étiquettes de données (« ### Persona joueur — », « Identité : »,
    « #### Inventaire du persona », titres de sections envoyés à la mémoire
    automatique…) : ce sont des titres de champs remplis par tes données, pas des
    consignes ;
  - le prompt système et les modes de chaque workspace / bot : déjà modifiables
    dans leurs propres écrans ;
  - la consigne du proxy serveur Gemini (Edge function) : côté serveur, hors appli.
- **Non-régression des nouveaux blocs** : `tests/promptBlocks.test.ts` compare, sans
  surcharge, chaque bloc à `tests/fixtures/promptBlocks.snapshot.json`, généré sur le
  code d'avant (main 9b78dec) : prompts de simulation complets (6 styles, mémoire,
  tous les modules, connaissances), capacités et contexte du chat ; les textes qui
  étaient dans des fonctions non exportées (mémoire automatique, résumé, injections
  du chat, langues) ont été recopiés depuis ce code d'avant.

## Ordre proposé

Lot 1, puis 2, puis 3, puis 4. Chaque lot est une PR testable seule. Les lots
1 et 2 améliorent tous les modèles ; les lots 3 et 4 donnent les enjeux réels.

## Décisions

Tranchées par Marianne le 5 décembre 2026.

- **Pensées du protagoniste** : les deux, `((double parenthèses))` dans le
  message **et** un bouton dans la zone de saisie (lot 3).
- **Partie perdue** : on peut la reprendre depuis une sauvegarde. Pas
  d'annulation libre : la partie est verrouillée et seule la reprise depuis un
  point de sauvegarde (ou recommencer) est possible (lot 4).
- **Jauges** (intérêt, confiance, risque…) : cachées, comme dans un roman.
  Rien n'est affiché pendant la partie ; la narration porte les indices
  (lots 3 et 4).

## Points encore ouverts (propositions, non décidées)

- Afficher à la fin d'une partie un court bilan de ce qui a fait basculer la
  partie (sans les chiffres) ?
- Compter les reprises depuis une sauvegarde et l'indiquer à la fin
  (« GAGNÉ après 2 reprises ») ?

## Langue parlée des personnages (1.7.20)

- **Champ facultatif « Langue parlée »** sur chaque fiche personnage (Mémoire ▸ Personnages) et sur
  le persona (Monde ▸ Persona). Vide par défaut ; anciennes fiches inchangées ; enregistré et synchronisé
  avec le reste de la partie (`spokenLanguage`). La mise à jour automatique de la mémoire ne l'écrase jamais.
- **Fiche condensée de fin de prompt** : pour chaque PNJ présent, une ligne « Langue parlée : … »
  (bloc modifiable `guardLanguage`, 60 caractères max).
- **Règle de langue générique** (`language` et `languageReminder`, modifiables dans « Règles de l'IA ») :
  langue écrite sur la fiche ; sinon déduite de l'origine connue de l'univers ; sinon langue de la narration ;
  jamais de traduction. Aucune ligne d'exemple ni nom de langue ou de personnage en dur : les
  traits des personnages restent dans les champs du RP.
- **Prompt général du bot / du workspace** : en roleplay, dans le prompt assemblé du tour, les phrases qui
  imposent une langue (« Réponds toujours en français… », « Always respond in English… », « dans la langue
  de l'utilisateur ») sont retirées, ainsi que la ligne « Langue préférée » du profil (`services/languagePrompt.ts`).
  Les réglages ne sont jamais modifiés ; hors roleplay rien ne change. La note « consigne de langue = narration
  seulement » est conservée quand il reste du texte.
- **Instantanés** (`roleplayPrompt` / `promptBlocks`) régénérés : seuls changent le bloc LANGUE (stable)
  et son rappel de fin (8/14 et 2/35 scénarios, uniquement ces lignes).
- Si le modèle a lui-même une consigne de langue (Open WebUI : « Prompt système » du modèle), elle est hors de portée de
  l'appli : à vérifier côté serveur.

## Rappel du format en fin de prompt (1.7.21)

Un modèle qui ne suit pas la consigne de format (placée en tête du prompt système) écrit toute la réponse
en narration, répliques comprises. Désormais, un rappel court du format, bloc `formatReminder`
(« FORMAT (rappel) », modifiable dans Paramètres ▸ Roleplay ▸ « Règles de l'IA »), est ajouté dans la partie
volatile, juste avant le rappel de langue. Il ne contient aucun exemple de réplique.

La phrase de repli de `outputFormat` (« Si tu ne peux pas respecter le format, écris uniquement de la
narration immersive (sans marqueurs)… ») est retirée : elle autorisait justement ce comportement.
Une surcharge de la joueuse sur `outputFormat` n'est pas modifiée.

Instantanés régénérés : `roleplayPrompt.snapshot.json` 9/14 scénarios modifiés, `promptBlocks.snapshot.json`
8/35. Seules différences : la phrase de repli retirée (stable) et la ligne « FORMAT (rappel) » ajoutée (volatile).

## Rattrapage des bulles à l'affichage (1.7.21)

Quand une réponse n'a **aucun** marqueur `<<<char:…>>>` et qu'aucun repli « Nom : réplique » ne s'applique,
l'affichage peut sortir les citations « … » (ou “ … ”) d'un paragraphe et les montrer en bulles
(`services/roleplayQuoteRecovery.ts`). Les messages enregistrés ne sont jamais modifiés ; une réponse qui a déjà
au moins une bulle n'est jamais retouchée.

- **Par défaut : locuteur nommé seulement.** La citation devient une bulle si un PNJ connu est désigné comme
  locuteur juste avant (« X dit : », « X : », « la voix de X ») ou juste après (« dit X », « X répond »).
- **Option désactivée par défaut** (Paramètres ▸ Roleplay ▸ « Bulles des personnages : rattrapage si un seul PNJ est connu ») :
  si un seul PNJ est présent dans la scène (repéré dans les derniers messages, comme la fiche condensée), les
  citations sans nom lui sont attribuées.
- **Garde-fous** : rien si le persona est nommé ou parle à la deuxième personne (« tu réponds »), si le paragraphe
  évoque une pensée, un texte lu/écrit ou un mot cité, si plusieurs PNJ sont présents ou nommés, ou si « il » et
  « elle » apparaissent tous deux hors citation. Le persona n'est jamais attribué à un PNJ.
- **Limite** : une citation sans nom ni indice (cas de la capture de Marianne) n'est rattrapée que si l'option est activée.

## Langue : neutralisation élargie et rappel renforcé (1.7.21)

- **Neutralisation** (`services/languagePrompt.ts`) : en plus des formulations déjà couvertes, sont retirées du
  prompt général en roleplay : « La langue de réponse est le français », « Utilise le français », « Langue : français »,
  et les consignes visant une langue hors de la liste (« Réponds en russe », « Reply in Klingon »). Les tournures
  qui ne parlent pas de langue restent (« Réponds en détail », « Écris en italique », « Réponds en une phrase »).
  Toujours uniquement dans le prompt assemblé du tour ; les réglages ne sont pas modifiés.
- **Origine inconnue** : la règle ne dit plus « si l'origine est inconnue, utilise {langue} ». Elle demande de déduire
  la langue de l'origine connue, puis des indices de l'univers et du contexte de la scène, et de ne garder la langue
  de la narration qu'en tout dernier recours.
- **Rappel de fin** : ajoute « Cette règle de langue prime sur toute consigne de langue donnée avant elle, y compris
  dans un prompt système ajouté par le serveur. » L'appli ne peut pas retirer le prompt système d'un modèle
  configuré dans Open WebUI (il est toujours envoyé en premier, avant le message système de la requête) ; elle ne
  peut que le primer par une consigne plus tardive.
- Les deux blocs restent modifiables dans « Règles de l'IA », sans exemple de réplique.
- Instantanés régénérés : `roleplayPrompt.snapshot.json` 8/14 scénarios modifiés, `promptBlocks.snapshot.json` 2/35.
  Seules changent la ligne « Répliques » du bloc LANGUE (stable) et la ligne « LANGUE (rappel) » (volatile).

## Messages de la joueuse structurés comme le RP (non publié)

En roleplay, les messages de la joueuse sont affichés selon la structure du RP (`services/playerRpFormat.ts`, `ChatBubble`) :
`*texte*` en italique (pensées et actions), `**texte**` en gras, les répliques entre « », “ ” ou " " dans une bulle du persona
(nom du persona), le reste en narration. Affichage seulement : le texte enregistré et envoyé à l'IA ne change pas.

Le prompt explique ces conventions à l'IA par le bloc modifiable `playerConventions` (« MESSAGES DE LA JOUEUSE », dans les règles de narration),
sans exemple de réplique.

Instantanés régénérés : seules lignes ajoutées, le titre « ### MESSAGES DE LA JOUEUSE » et son paragraphe (partie stable).



## Bulles gérées par l’interface (non publié)

Les bulles de personnages sont décidées à l’affichage par l’application (services/roleplayBubbles.ts), pour l’introduction, les messages de la joueuse et ceux de l’IA. Le texte enregistré et envoyé à l’IA ne change pas.

- Toute réplique entre guillemets (« … », “ … ”, " … ", y compris non fermée en fin de ligne) devient une bulle.
- Étiquette « Nom : “…” » ou « Nom (didascalie): “…” » : bulle au nom indiqué, même si le locuteur n’a pas de fiche. Garde-fous : ce qui suit les deux-points doit commencer par un guillemet (sauf locuteur connu), le nom fait au plus cinq mots, et les étiquettes de type « Note », « Lieu », ou une proposition (« Il lit la pancarte : ») sont exclues.
- Priorité d’attribution : marqueur <<<char:Nom>>>, puis étiquette ou locuteur nommé à proximité, puis un seul PNJ présent, sinon bulle sans nom (style neutre). Le persona n’est jamais attribué à un PNJ ; dans un message de la joueuse, une citation sans locuteur est celle de son persona.
- Dans un bloc <<<char:Nom>>>, le texte hors guillemets reste dans la bulle du personnage, comme avant.
- Les exclusions restent : pensée explicite, texte lu, mot court cité.
- L’ancien réglage « un seul PNJ » est retiré : ce cas est appliqué par défaut.
- detectUnknownSpeakers liste les locuteurs étiquetés sans fiche (hors persona), pour la mise à jour de la mémoire.


## Locuteurs sans fiche ajoutés à la mémoire (non publié)

À chaque mise à jour de la mémoire, les locuteurs étiquetés « Nom : “…” » repérés par le parseur des bulles sont transmis comme candidats (introduction, message de bienvenue, messages de la joueuse et de l’IA). services/unknownSpeakerMemory.ts crée une fiche minimale (catégorie anecdotique, nom, didascalie et réplique) si aucune fiche ne correspond (clé normalisée, ou nom contenu mot à mot dans un autre). Le persona n’est jamais créé, et aucune fiche existante n’est modifiée. Le résultat expose newSpeakerCharacters, utilisé par l’indicateur « Nouveau personnage : … ».


## Nationalité et origines (non publié)

Le champ personnage `location` (« Emplacement ») est remplacé par `nationality` (« Nationalité et origines »). Au chargement (`normalizeSimulationMemory`, donc aussi pour les données synchronisées), `migrateCharacterLocation` ajoute « Emplacement : … » à la fin de `extraInfo` si la ligne n’y est pas déjà, puis vide `location`. Les évènements ne changent pas. La mise à jour automatique ignore `location` pour les personnages et le persona ; le schéma JSON demande `nationality`.

Diff des instantanés : règle de langue et rappel complétés par « sa « Nationalité et origines » » ; schéma et consignes mémoire : `location` devient `nationality` pour les personnages ; fiches des scénarios : « · emplacement: X » devient une ligne « Emplacement : X » dans les infos.


## Statut vivant / mort (non publié)

Champ `status` des fiches personnages (`'vivant' | 'mort'`). Une valeur absente ou inconnue vaut « vivant » (`normalizeLifeStatus`), ce qui couvre les fiches existantes et synchronisées. Fusion automatique (`mergeLifeStatus`) : passage à « mort » autorisé ; retour à « vivant » seulement si la mise à jour fournit `resurrection: true` ; une fiche `userEdited` garde son statut. La mémoire envoyée à l’IA indique `statut:` pour chaque personnage ; la fiche condensée ajoute « Statut : mort » seulement pour un personnage mort. Règle `deadCharacters` (« Personnages morts »), stable et modifiable.

Diff des instantanés régénérés : ajout du bloc « ### PERSONNAGES MORTS » et de son texte ; « · statut: vivant » ajouté aux personnages de la mémoire ; schéma mémoire des personnages complété par `"status":"vivant|mort?","resurrection":false` ; consigne mémoire complétée par la règle de passage à mort et de résurrection.


## Lot MJ-1 : passe mémoire incrémentale (non publié)

La mise à jour automatique de la mémoire envoie désormais seulement ce qui est arrivé depuis la passe précédente (`memoryHistoryStart` : messages depuis `messageCountAtLastUpdate`, plus 2 de recouvrement ; sans passe précédente ou si l'historique a été raccourci, les 8 derniers). La première génération lit toujours toute la partie dans le budget de 7 000 caractères. Le calcul existait (`historySince`) mais n'était pas utilisé : chaque passe relisait les 7 000 derniers caractères de la partie.

`buildHistorySnippet` ignore aussi les marqueurs de temps ⟦TEMPS⟧ et les indicateurs système ⟦SYSTÈME⟧ (lignes de l'interface, pas du récit), y compris pour le résumé « la suite ».

Effet : moins de texte à relire par passe (latence plus faible sur l'IA locale), et l'IA de la mémoire ne réextrait plus d'anciens faits déjà fusionnés. Aucun appel IA en plus. Le budget reste 7 000 caractères : si plus de 7 000 caractères sont arrivés depuis la passe précédente, ce sont les plus récents qui passent, comme avant.

Instantanés : inchangés (0/14, 0/35) — aucun texte de prompt modifié.


## Lot MJ-2 : morts déduites du récit, journal des changements annulables (non publié)

Nouveau socle `services/sceneChanges.ts` : un changement appliqué par l'application (et non par l'IA) est enregistré dans `sim.sceneLog` (300 entrées au plus) avec, pour chaque « tranche » touchée (liste de fiches, inventaire, horloge…), l'avant et l'après des seuls éléments modifiés. Annuler remet l'avant élément par élément, sans écraser un élément modifié depuis ; « Rétablir » ré-applique. États : appliqué, annulé, proposé.

- Détection (`services/deathDetection.ts`, pur) : seulement dans la narration (répliques entre guillemets ignorées), pour un personnage connu et vivant (nom complet ou mot propre au nom, au moins 4 lettres), avec une forme qui affirme la mort (« X est mort », « X s'effondre, mort », « X meurt », « X a été abattu », « le cadavre de X », « … abat X »). Abstention dès qu'une phrase contient négation, doute, hypothèse, comparaison ou tentative (« n'est pas », « presque », « semble », « comme », « si », « aurait », « tente de »…), ou est une question. Expressions figées exclues (« mort de rire / de peur… »).
- Application (`services/sceneAutomation.ts`) : statut « mort » écrit tout de suite si la fiche vient de l'IA ; une fiche modifiée à la main n'est jamais changée : le changement est seulement **proposé** (bouton « Appliquer »).
- Indicateur système avec bouton : « Statut : mort — X (déduit du récit) » + **Annuler** ; ligne barrée + **Rétablir** après annulation. La référence (⟦#id⟧ en fin de ligne) n'est jamais affichée ni envoyée à l'IA.
- Régénérer ou supprimer la réponse annule les changements automatiques qu'elle avait provoqués.
- Passe mémoire : partie d'un état plus ancien, elle ré-applique ensuite les changements faits (ou annulés) pendant qu'elle tournait (`reconcileChanges`) ; un statut posé par le code n'est donc pas écrasé.
- Fiabilité : `updateSimulationWith` (mise à jour sur l'état le plus récent) et `pushSystemIndicatorLines` (regroupement des indicateurs sur la liste à jour) dans WorkspaceContext ; `addMessageToConversation` renvoie l'id du message.

Coût : aucun appel IA. Instantanés : inchangés (0/14, 0/35) — aucun texte envoyé à l'IA n'a changé ; le bloc « Personnages morts » (#215) reste la consigne.


## Lot MJ-3 — Commandes de scène (joueuse) et bouton « Scène »

- `services/sceneCommands.ts` : registre unique des commandes (`/temps`, `/lieu`, `/entre`, `/sort`, `/mort`, `/vivant … résurrection`, `/objet`, `/message`, `/contact`, `/numero`, `/competence`, `/niveau`, `/etape`, `/besoin`, `/objectif`). Chaque commande est rattachée à son module ; module désactivé → refus propre (« Commande refusée — … »).
- Saisie : lignes de commande **en tête** du message (après les raccourcis `/mode` du workspace, qui gardent la priorité). Exécutées par l'application sans appel à l'IA ; le texte restant part normalement. Bouton « Scène » à côté de « + » : liste groupée, commandes de modules désactivés grisées.
- Chaque commande = un changement du journal `sceneLog` (source `command`), indicateur ⟦SYSTÈME⟧ avec bouton Annuler. Les commandes de la joueuse ne sont **pas** annulées par Régénérer/Supprimer (seuls les changements automatiques le sont). La joueuse peut modifier une fiche qu'elle a éditée à la main ; une source non joueuse (balises IA, lot 4) se contente de proposer.
- Scène suivie `liveScene {place, present[]}` (normalisée, 12 présents max) ; deux nouveaux blocs modifiables dans « Règles de l'IA », groupe Scène : `scenePlaceLine` (« Lieu actuel de la scène : {lieu}. ») et `scenePresentLine` (« Personnages présents dans la scène : {presents}. »), partie volatile, avant l'objectif. Absents si rien n'est suivi.
- Pas d'appel téléphonique : le module téléphone n'a pas de fonction d'appel, aucune commande n'est inventée.

**Snapshots** : 0/14 scénarios `roleplayPrompt` et 0/35 `promptBlocks` modifiés (aucune fixture n'a de scène suivie ; les nouveaux blocs n'apparaissent qu'avec `liveScene`, couvert par tests/sceneCommands.test.ts).


## Lot MJ-4 — Initiative de l'IA : balises de commandes

- Format : `[/commande arguments]`, seule sur sa ligne en fin de réponse. `services/sceneCommandTags.ts` : `extractCommandTags` (réponse terminée : texte nettoyé + commandes reconnues) et `stripCommandTagsForDisplay` (pendant le flux : balises complètes retirées, balise en cours d'écriture masquée). Les balises ne sont jamais enregistrées dans la bulle ni renvoyées à l'IA dans l'historique ; une réponse interrompue est nettoyée aussi (sans exécution).
- Même jeu de commandes que la joueuse (registre unique `sceneCommands`), **sauf `/temps`** : le temps de l'IA passe déjà par le marqueur `[TEMPS: …]` (avec le garde-fou « scène tendue ») ; l'accepter aussi risquerait un double saut. Choix prudent.
- Garde-fous : commande inconnue, argument invalide, module désactivé → ignorée et retirée silencieusement ; `/vivant` exige le mot « résurrection » ; une fiche modifiée à la main n'est jamais changée par l'IA (changement « proposé », bouton Appliquer).
- Exécution après l'enregistrement de la bulle, source `tag`, liée à la bulle (`messageId`) : Régénérer ou Supprimer la réponse annule ces changements. Indicateur « Initiative de l'IA — … » + Annuler. Les balises passent avant la détection de mort (pas de doublon).
- Nouveau bloc « Règles de l'IA » `sceneCommandTags` (groupe Scène, stable) : quand et comment prendre l'initiative, avec mesure ; aucune scène ni réplique d'exemple. Variable `{commandes}` = commandes des modules actifs. Partie technique `[/commande arguments]` protégée (consigne de secours si la surcharge la retire).
- Non fait (prudence) : déduction automatique du lieu ou des présents depuis les locuteurs ou des lignes « Lieu : » — trop de faux positifs possibles ; l'IA et la joueuse passent par les commandes.

**Snapshots** : 5/14 scénarios `roleplayPrompt` (parties stables + non découpé) et 7/35 `promptBlocks` (sim.* et tour.stable) modifiés : ajout du seul bloc `sceneCommandTags` (16 lignes uniques ajoutées, 0 retirée).


## Lot MJ-5 — Déclencheurs fiables de la mémoire automatique

- `countStoryMessages` (services/systemIndicators.ts) : seuls les messages du récit comptent ; les indicateurs ⟦SYSTÈME⟧ et marqueurs ⟦TEMPS⟧ ne font plus avancer le compteur. Corrige un décalage : l'index de la dernière passe comptait la liste sans indicateurs, alors que le compteur du tour les comptait (passes trop fréquentes dès qu'il y avait des indicateurs).
- `decideAutoMemoryPass` : nouveaux paramètres `freshStory` et `sceneEvent`.
  - mort appliquée (détection ou commande) → passe dès le tour ;
  - nouveau locuteur sans fiche → passe dès le tour, **une seule fois par nom** (pas de relance à chaque tour si une passe échoue) ;
  - commande appliquée (joueuse ou IA) → passe dès 2 messages du récit ;
  - passe régulière : 12 messages du récit (au lieu de 10 au compteur brut).
- Les autres déclencheurs (numéro, objet/message, [[noms]], contact) sont inchangés, mais comptés en messages du récit. Sans `freshStory`, l'ancien calcul est conservé.

**Snapshots** : 0/14 et 0/35 modifiés (aucun texte envoyé à l'IA ne change).


## Lot MJ-6 — Mémoire choisie selon la scène

- Ordre stable de la mémoire dans le prompt (`orderMemoryForPrompt`) : fiches épinglées d'abord, puis personnages par catégorie (principal → secondaires → enjeux → anecdotiques), sinon l'ordre de la mémoire. L'ordre ne dépend pas de la scène : la partie stable reste identique d'un tour à l'autre (cache des moteurs préservé).
- Débordement (plus de 24 entrées dans une section) : au lieu d'une coupe silencieuse, les entrées en trop sont **nommées** via le nouveau bloc modifiable `memoryOverflow` (« Aussi dans « {section} », sans détail ici : {noms}. », 60 noms max).
- Fiche condensée des PNJ (partie volatile) : les présents suivis (`liveScene.present`, commandes `/entre` `/sort` de la joueuse ou de l'IA) passent en tête, même s'ils ne sont pas cités récemment ; puis les PNJ cités. Sans scène suivie, comportement inchangé.
- Lieu actuel : si une fiche Map correspond au lieu suivi, son résumé (300 caractères max) est ajouté à l'état du monde par le nouveau bloc modifiable `scenePlaceInfo` (partie volatile).

**Snapshots** : 0/14 et 0/35 modifiés (les fixtures sont déjà dans l'ordre, sans débordement ni scène suivie ; les nouveaux cas sont couverts par tests/memoryScene.test.ts).


## Lot MJ-7 — Alias des personnages

- Nouveau champ `aliases` (texte, noms séparés par des virgules) sur les fiches personnages, en tête de la fiche « Autres noms (alias) ». `normalizeAliases` dédoublonne (accents et casse ignorés) et accepte un texte ou un tableau (réponse de l'IA).
- Reconnaissance par alias : locuteurs (plus de fiche « inconnue » créée pour un alias, avatar repris dans les bulles), présence dans la fiche condensée, `[[wikilinks]]` (le nom exact l'emporte), détection des morts et commandes de scène (déjà branchées sur `aliases`).
- Mémoire : schéma de la passe IA enrichi de `aliases` ; mise à jour auto = union des alias ; fiche modifiée à la main = alias conservés (enrichis seulement s'ils sont vides). Prompt : « aussi appelé: … » dans la ligne du personnage.
- Migration : aucune (champ nouveau, facultatif).

**Snapshots** : 0/14 `roleplayPrompt` ; 2/35 `promptBlocks` (memoire.extraction, memoire.relance) : une ligne du schéma JSON des personnages gagne `"aliases"`.


## Lot MJ-8 — Liens calculés entre fiches (affichage seulement)

- `services/memoryRelations.ts` : `relatedMemoryItems(memory, item)` relie les fiches qui se nomment (nom ou alias, mot entier, 3 lettres minimum), dans les deux sens, en indiquant la provenance (interlocuteurs, participants, propriétaire, proposé par, emplacement, origine, origines, ou « cité » pour les textes libres). 12 liens max.
- Page Mémoire : bloc « LIÉ À (CALCULÉ) » en bas de chaque fiche ouverte ; toucher un lien ouvre la fiche liée.
- Rien n'est écrit dans la mémoire, rien n'est envoyé à l'IA, aucune fiche n'est modifiée.

**Snapshots** : 0/14 et 0/35 (aucun texte envoyé à l'IA ne change).


## Lot MJ-9 — Journal de la scène

- `services/sceneJournal.ts` : `journalDays(log, filtre)` présente `sim.sceneLog` du plus récent au plus ancien, regroupé par jour de l'histoire (horloge du jeu au moment du changement), avec la source (Toi / IA / Application), l'état (appliqué / proposé / annulé) et l'action possible.
- Bouton « Scène » : nouvel onglet « Journal (n) » à côté de « Commandes », filtres Tout / Appliqués / Proposés / Annulés. Bouton Annuler / Appliquer / Rétablir = même action que sur l'indicateur (`undoChange` prudent ou `confirmChange`) : seuls les éléments touchés par le changement sont remis, sans écraser ce qui a changé depuis.
- Aucun texte envoyé à l'IA.

**Snapshots** : 0/14 et 0/35.


## Lot MJ-10 — Cohérence après la réponse

- `services/replyCoherence.ts` : `checkReplyCoherence(simAvant, réponse, balisesIA)` relève les personnages qui **parlent** (bulles `<<<char:…>>>`, alias compris) alors que leur fiche indique « mort », ou qu'ils ont quitté la scène (`/sort`) sans y revenir (`/entre`). Une simple mention dans la narration ne compte pas.
- Contrôle sur l'état d'**avant** la réponse : un personnage qui meurt pendant la réponse peut parler avant. Une balise `/vivant … résurrection` ou `/entre` de la même réponse lève l'alerte pour ce nom.
- `liveScene.left` (nouveau, facultatif) : rempli par `/sort`, vidé par `/entre` ; annulable comme le reste de la scène.
- Indicateur « Incohérence possible : … » avec un bouton **Régénérer** (référence `⟦↻id⟧`, jamais affichée ni envoyée à l'IA). Le bouton n'apparaît que si la réponse visée est encore la dernière (sinon la régénération effacerait la suite). **La bulle reste affichée telle quelle**, rien n'est masqué ni corrigé automatiquement, et aucune relance automatique n'est faite.

**Snapshots** : 0/14 et 0/35.


## Lot MJ-11 — Détail du 🔴 : champs changés par l'IA

- Nouveaux champs facultatifs des fiches mémoire : `aiChangedFields` (clés des champs changés par l'IA) et `aiNew` (fiche créée par l'IA). Pour **tous les types** (persona, personnages, liens — objets, relations, évènements, accords —, lieux, factions) : la fusion de la passe mémoire (`withAiTracking`), les locuteurs inconnus, la détection de mort et les balises de l'IA (`markAiFields`) les renseignent.
- Comparaison champ par champ (`changedMemoryFields`, 27 champs suivis, statut absent = vivant). **Effet de bord voulu** : une passe qui renvoie une fiche identique ne rallume plus le 🔴 (avant, toute fiche renvoyée était marquée).
- Fiche modifiée à la main : la passe ne fait toujours que remplir les champs vides ; ces remplissages sont désormais signalés (🔴 + champ).
- Effacement **identique à avant** : à l'ouverture de la fiche (`markMemoryItemSeen`) ou à une modification à la main, le 🔴 et son détail s'effacent ensemble. Le détail reste affiché tant que la fiche est à l'écran.
- Commandes de la joueuse (`/mort`…) : pas de 🔴 (ce n'est pas l'IA).
- Page Mémoire : sous le nom, « Nouvelle fiche ajoutée par l'IA » ou « Modifié par l'IA : Âge, Statut… » ; dans la fiche ouverte, 🔴 à côté de chaque champ concerné.
- Migration sans perte : un ancien 🔴 sans détail reste affiché tel quel ; les clés inconnues sont ignorées ; un détail sans 🔴 est écarté.

**Snapshots** : 0/14 et 0/35 (rien n'est envoyé à l'IA).


## Lot MJ-12 — Fiche personnage : champs retirés, répliques en bulles, aides génériques

- **Champs retirés** : « Traits clés » (`coreTraits`) et « Ce que ce personnage n'est pas » (`notThis`) disparaissent de l'interface, du schéma de la mémoire, de la fiche condensée et du prompt (bloc `guardNotThis` supprimé des « Règles de l'IA » ; une surcharge existante de ce bloc est ignorée). La fiche condensée utilise désormais l'âge et un extrait de la personnalité (`GUARD_LIMITS.personality`, 360 caractères).
- **Migration sans perte** (`migrateLegacyCharacterFields`, à chaque normalisation) : un contenu déjà saisi est ajouté à la fin d'« Informations complémentaires », sur sa propre ligne, avec le préfixe « Traits clés (ancien champ) : » ou « Ce que ce personnage n'est pas (ancien champ) : ». Relancée, elle ne crée aucun doublon (ligne déjà présente = ignorée). Seule exception assumée à « ne jamais modifier une fiche modifiée à la main » : c'est la migration demandée.
- **Répliques modèles** : stockage en tableau (`sampleLines: string[]`) ; ancien texte → une ligne = une bulle (`normalizeSampleLines`). Interface : liste de petites bulles, bouton « + » pour en ajouter, chacune modifiable ou supprimable ; une bulle vide n'est pas enregistrée. Envoi à l'IA inchangé (2 premières, sans guillemets ni puces) ; la MAJ auto ne les touche jamais.
- **Textes d'aide** de tous les champs de la mémoire (personnages, persona, évènements, objets, relations, accords, lieux, factions, nom, notes, statut, attachement, nouvelle fiche) : fonction du champ et ce que l'IA en fait, sans exemple de nom, de scène ni de réplique (`MEMORY_FIELD_HELP` + `placeholder` des listes de champs). Un test l'impose (pas de « ex. », de guillemets ni de nom propre, 160 caractères max).

**Snapshots** : 6/14 scénarios `roleplayPrompt` (debut.stable/volatile, avance.stable/volatile, choixSansQuestion.stable, nonDecoupe) ; 0/35 `promptBlocks`. La fixture Homelander avait `coreTraits` et `notThis` : la ligne « Ce personnage n'est PAS… » disparaît, la fiche condensée reprend la personnalité au lieu des traits clés, et la ligne mémoire gagne « infos: Traits clés (ancien champ) : … / Ce que ce personnage n'est pas (ancien champ) : … » (migration visible). Ton de voix (répliques) : identique.


## PR A — Langue de la narration (champ du roleplay)

- Nouveau champ « Langue de la narration » dans les informations du roleplay (écran de configuration / édition du monde, avant « Règles du roleplay ») : choix parmi français, anglais, espagnol, allemand, italien, portugais, chinois, japonais, arabe. Stocké dans `world.narrationLanguage`.
- Migration : champ absent (parties existantes) ou inconnu → français (`normalizeNarrationLanguage`), sans rien perdre.
- Le prompt n'utilise plus la langue de l'interface : les blocs existants `language` et `languageReminder` (variable `{langue}`, modifiables) reçoivent la langue choisie dans le roleplay.
- Vérification : `services/narrationLanguageCheck.ts` lit les paragraphes de narration de la réponse (bulles de narration seulement ; répliques entre guillemets, blocs de code et liens retirés). Un paragraphe d'au moins 12 mots est signalé seulement si une autre langue (fr, en, es, de, it, pt) a au moins 4 mots-outils exclusifs, au moins 3 fois plus que la langue choisie, et au moins 15 % des mots. Pas de vérification si la langue choisie est le chinois, le japonais ou l'arabe. Indicateur « Langue de la narration : un passage semble écrit en … » avec « Régénérer » (dernière réponse seulement), aucune relance automatique.

**Snapshots** : 0/14 et 0/35 (les scénarios sont en français, comme avant).


## PR B — Suppression des prompts sur la langue parlée

Demande de Marianne : « Tu peux enlever les prompts sur la langue parlée, du coup. On n'en aura plus besoin. »

- Blocs supprimés de « Règles de l'IA » : `language` (règle complète, avec la déduction de la langue d'après l'origine, l'univers et le contexte), `languageReminder` (rappel de fin prioritaire) et `languageSystemNote` (note ajoutée sous le prompt général en roleplay).
- À la place, **une seule ligne factuelle**, bloc modifiable `narrationLanguageLine` (groupe Langue, volatile, fin de prompt) : « Langue : la narration et les descriptions sont en {langue} ; chaque personnage parle dans sa « Langue parlée ». » `{langue}` = champ « Langue de la narration » du roleplay (PR A). Aucune déduction, aucune mention d'origine.
- Les champs « Langue parlée » et « Nationalité et origines » restent dans la fiche et la fiche condensée (« Langue parlée : … », « Nationalité et origines : … »).
- Surcharges enregistrées des blocs supprimés : ignorées proprement (`normalizeRuleOverrides` ne garde que les blocs connus), sans erreur ni effet sur le prompt.
- `services/languagePrompt.ts` **conservé** : il ne s'agit pas d'un prompt envoyé à l'IA, mais du retrait, en roleplay seulement, des phrases du prompt général qui imposent une langue de réponse (« Réponds toujours en français »). Sans ce retrait, une telle phrase contredirait une « Langue de la narration » autre que le français et la langue parlée des personnages. Hors roleplay, rien ne change (langue de l'interface et prompts du chat intacts). Seule la note `languageSystemNote` qui suivait ce retrait est supprimée.

**Snapshots** :
- `roleplayPrompt.snapshot.json` : 8/14 scénarios modifiés (debut, avance, choixSansQuestion, vide — parties stable et volatile). Retirés : le bloc « ### LANGUE » et ses 3 puces en tête de la partie stable, et le « LANGUE (rappel) » de fin. Ajoutée : la ligne « Langue : la narration et les descriptions sont en français ; chaque personnage parle dans sa « Langue parlée ». » (ou « en anglais » selon le scénario). 9 lignes uniques retirées, 3 ajoutées.
- `promptBlocks.snapshot.json` : 2/35 modifiés (tour.stable, tour.volatile), même changement.


## Clé API perdue après mise à jour

- Windows (Electron) : electron/main.js, SECRET_NAMES ne contenait que apiKey et githubToken ; xaiKey (llmConfig.localAI.apiKey) était refusé par secrets:get/set, donc jamais écrit dans userData/secrets.json. Perte à chaque redémarrage. Corrigé : xaiKey accepté.
- Android : SecureStore accepte xaiKey. Cause commune côté JS : persistSecrets effaçait un secret du coffre dès qu'une modification (notify) survenait alors que la config en mémoire ne le contenait pas encore (clé pas encore relue, IA locale absente de la config par défaut avant hydratation cloud, profil cloud sans secret). Désormais un secret vide n'est effacé que si l'état précédent le contenait (secretWriteAction).
- Migration : une clé encore présente à l'ancien emplacement est relue au démarrage ; une clé IA locale encore dans le cloud est migrée dans le coffre (comme apiKey). Une clé déjà effacée du coffre doit être ressaisie une fois.
- Message de démarrage MissingKeyBanner si la clé nécessaire manque (lien vers Config IA).


## Saisie des espaces et sauts de ligne dans la mémoire

- Cause : applyManualMemoryEdit (services/simulationMemory.ts) applique trim via pick()/optStr à chaque frappe (physique, personnalité, informations complémentaires, alias via normalizeAliases, etc.), et updateSimulation → normalizeSimulationData → emptyMemoryItem / normalizeFeatureContent (optStr) refait ce trim. Le TextInput contrôlé réaffichait donc la valeur nettoyée : l'espace avant le mot suivant et le saut de ligne en fin de texte disparaissaient.
- Correctif : components/feature/DraftTextInput.tsx, brouillon local pendant la saisie ; retour à la valeur stockée (nettoyée) au blur ou quand le champ n'est pas actif. Utilisé par Field de SimulationMemoryScreen et SimulationFeatureScreen. blurOnSubmit=false sur les champs multilignes.
- Répliques modèles : déjà un brouillon local, non touchées.


## Bulles consécutives d'un même personnage

- Cause : mergeNarr (services/roleplayBubbles.ts) ne fusionnait deux segments consécutifs du même locuteur que si aucun des deux n'était une réplique entre guillemets. Une alternance action / réplique donnait donc une bulle par paragraphe.
- Correctif : mergeSameSpeaker regroupe tous les segments consécutifs du même personnage nommé (ou du persona), joints par \n\n. Pas de fusion à travers une narration ou un autre locuteur, ni entre bulles sans nom. Didascalie différente d'un segment suivant : gardée en italique *(…)* au début de son paragraphe.
- Rendu : MarkdownView sépare les paragraphes sur \n\n, aucune limite de taille (pas de maxHeight ni numberOfLines sur les bulles).
- Test adapté : roleplayBubbles.test.ts, « les quatre lignes dans un même message » attendait deux bulles « Assaillant principal » de suite.


## Interrupteurs [/narration] et [/personnage Nom]

- services/roleplaySwitches.ts : normalizeSwitches réécrit [/narration] → <<<narr>>> et [/personnage Nom] / [/personnage: Nom] → <<<char:Nom>>> avant lecture. Appliqué dans layoutRoleplayBubbles, detectUnknownSpeakers, parseSimulationRoleplayContent, deathDetection (narrationOnly) et roleplayRepetition (stripMarkup). La cohérence (#225) et la langue de narration (#229) passent par layoutRoleplayBubbles.
- Commandes de scène : extractCommandTags conserve les interrupteurs dans le texte enregistré et ne les compte pas comme ignorés ; stripCommandTagsForDisplay les masque pendant le flux, ainsi qu'une balise partielle en fin de flux. sentenceCut retire un interrupteur resté seul ou incomplet en fin de texte coupé.
- Règles : outputFormat, formatReminder, dialogueFormat et technicalFallback enseignent les interrupteurs ; l'ordre « narration puis personnage » est supprimé. requirements acceptent les deux syntaxes.
- Instantanés : roleplayPrompt 9/14, promptBlocks 8/35 ; seules les lignes de format changent (anciens marqueurs → interrupteurs, ajout de la phrase sur les interrupteurs indépendants).
- Tests adaptés : formatReminder.test.ts et roleplayRules.test.ts cherchaient <<<char:…>>> / <<<narr>>> dans les textes par défaut.


## Flash de la page de connexion au démarrage

- Cause : l'écran /login (app/login.tsx) affichait toujours le formulaire, sans regarder loading / initialized. Au démarrage, tant que la session n'était pas restaurée, le formulaire pouvait donc apparaître, puis la redirection vers l'application se faisait une fois l'utilisateur connu. De plus, AuthProvider (template/auth/supabase/context.tsx) branchait onAuthStateChange seulement APRÈS getCurrentUser, et concluait « déconnecté » même quand la lecture avait échoué après ses essais.
- Correctif : services/authBoot.ts (authBootView) ; /login affiche AuthBootScreen tant que la vue n'est pas « login » ; AuthRouter utilise aussi AuthBootScreen ; l'écoute est branchée avant la lecture, une lecture en échec ne conclut pas « déconnecté », délai de sécurité de 8 s.
