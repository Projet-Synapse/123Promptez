# Journal des versions — 123Promptez

Ce fichier alimente l'interface « Nouveautés » de l'application
(Paramètres ▸ À propos, sous le détecteur de mise à jour).

**Maintenance :** préparer l'entrée de la prochaine version ICI AVANT de créer
la release GitHub — le détecteur affichera automatiquement la section
correspondante. Format : `## X.Y.Z` (date optionnelle après un tiret),
sections `###`, puces `-`. À défaut d'entrée, l'appli retombe sur les notes
de la release GitHub (texte auto-généré).

## À venir (non publié)
- **Bascule entre IA locale et Gemini** : choix direct en haut de Paramètres ▸ Config IA et dans la conversation, en conservant les réglages et les clés des deux IA ; modèles Gemini mis à jour (Gemini Helium et Gemini 3.5 Flash-Lite).
- **Pièces jointes dans les conversations normales (hors RP)** : envoi de plusieurs images / captures d’écran, fichiers texte, `.md`, `.mdx`, PDF et Word (`.docx`) avec extraction de texte et erreurs claires en cas de fichier illisible ; vignettes et pastilles dans le champ de saisie et dans les bulles ; collage et glisser-déposer sur web / desktop ; stockage privé local sans base64 dans les données synchronisées ; transmission réelle des images en local (`localAI`) et en cloud (fonction Edge Claude/Gemini, à déployer) ; compatibilité conservée avec les anciens messages `[IMAGE JOINTE …]`.

- **Roleplay — signalement des réponses de l’IA** : sous la dernière réponse de l’IA d’un roleplay, un bouton « Signaler » (drapeau) ouvre une fenêtre façon signalement de réseau social. On peut y cocher plusieurs types de faute (Hallucination, Contradiction, Enjeu déformé, Stagnation, Consigne ignorée, Forme négligée) et ajouter un petit détail facultatif. L’IA examine ensuite la réponse signalée et les tours précédents dans un appel séparé, puis écrit un rapport. Ce rapport est enregistré dans l’application, avec le texte de la réponse fautive, et la réponse est régénérée en tenant compte du rapport. Si l’examen n’aboutit pas, le signalement brut est enregistré et sert à la régénération. Aucune nouvelle tentative automatique n’est lancée si la nouvelle réponse est encore fautive. Les rapports sont communs à toutes les parties et consultables dans Paramètres ▸ Roleplay ▸ « Rapports de signalement », où on peut les lire, les copier et les supprimer. Aux tours suivants, un rappel court des 3 derniers rapports est ajouté en fin de prompt. Les trois consignes (examen, régénération après signalement, rappel) forment une nouvelle rubrique « Signalements des réponses » dans Règles de l’IA.

- **Roleplay — relecture et mise au propre des réponses** : en roleplay, l’IA relit désormais son brouillon dans un second appel au même modèle avant que la réponse soit affichée. La relecture corrige l’orthographe et la grammaire, retire ce qui n’est pas la scène (préparation, plan, raisonnement, commentaires sur sa propre écriture) et vérifie le respect de ce qui a été demandé (marqueurs techniques, langue des personnages et de la narration, ne pas jouer le personnage de la joueuse), sans réécrire l’histoire. Pendant le brouillon et la relecture, seul l’indicateur d’activité s’affiche (« Rédaction de la réponse… », puis « Relecture de la réponse… ») ; « Régénérer » et « Continuer » suivent la même logique. Si la relecture échoue, est vide, beaucoup plus courte ou plus longue que le brouillon, ou modifie un marqueur technique, le brouillon est gardé ; Stop pendant la relecture garde aussi le brouillon. La consigne de relecture est un nouveau bloc « Relecture et mise au propre » visible et modifiable dans Règles de l’IA. Un réglage « Relecture des réponses (roleplay) » dans Paramètres ▸ Roleplay permet de la désactiver (activée par défaut).

## 2.2.2 — 2026-12-23

- **Roleplay — champ « Difficulté »** : dans les informations du roleplay (création et Roleplay ▸ Éditer), un nouveau champ « Difficulté » placé sous « Objectifs / conditions de victoire et de défaite » propose quatre boutons : Facile, Normal, Difficile, Ultra. Par défaut : Normal. La difficulté est enregistrée avec le roleplay et conservée dans les sauvegardes, les branches, « Recommencer » en nouvelle partie, les suites et les exports/imports ; les roleplays existants sans difficulté sont lus comme Normal. Elle n’est pas encore transmise à l’IA.

- **Fins de roleplay — retour en arrière, recommencer et fins alternatives** : après une fin (`GAGNÉ` / `PERDU`), l’encadré permet désormais de **revenir en arrière** (annuler le dernier tour ou déverrouiller la saisie sans effacer), de **recommencer** (nouvelle partie vierge qui garde l’ancienne conversation terminée accessible, ou réinitialisation sur place) et d’ouvrir les **sauvegardes**. Les conversations issues d’une fin (suite, nouvelle partie, branche) affichent un lien rapide en haut pour **revenir à la partie terminée**, et les actions sur les messages (repartir d’ici, supprimer la fin, régénérer, brancher, éditer) déverrouillent proprement la fin. En cas de victoire, de petites **recommandations de fins alternatives** s’affichent sous l’encadré (dilemmes non choisis rejouables en un clic, objectifs du scénario, sauvegardes ou pistes de repli).

## 2.2.1 — 2026-12-20

- Les fichiers `.mdx` sont désormais joignables et importables comme des fichiers Markdown (pièces jointes du chat, guides d'écriture, base de données de l'espace, coffre local et synchro dossier sur l'appli de bureau).

- **Balises techniques de l’interface rétablies** : les règles « Format [/narration] / [/personnage Nom] », « Horloge » ([TEMPS:…]), « Commandes de scène » ([/commande arguments]), « Dilemmes » ([CHOIX: question | option 1 | option 2]) et « Objectifs » ([FIN:GAGNÉ] / [FIN:PERDU]) décrivent à nouveau uniquement la syntaxe lue par l’appli, sans aucune consigne d’écriture. Elles restent modifiables ou vidables dans Règles de l’IA ; toutes les autres règles restent vides.

- Mémoire : la notification « Mémoire mise à jour (par toi) » n’apparaît plus quand une fiche est seulement relue ou qu’une valeur identique est re-sélectionnée, ni quand un champ est modifié puis remis à sa valeur initiale avant la fin du délai ; la réduction automatique des anciennes photos à l’ouverture de la Mémoire est désormais silencieuse, et une édition sans effet ne marque plus la fiche comme modifiée.

- Mémoire : le type des lieux (pays, villes, zones, lieux) et des factions (populations, institutions, équipes, lignées) ainsi que les membres des factions sont désormais conservés au rechargement et à la synchronisation (ils retombaient sur « Lieux » / « Populations » et les membres étaient effacés).

## 2.2.0 — 2026-12-19

- **Mémoire : factions et petits défauts visuels** : le type d’une faction (Populations, Institutions, Équipes / Teams, Lignées) choisi dans sa fiche est enfin sauvegardé (il restait bloqué sur « Populations ») et n’est plus écrasé par la mise à jour automatique ; la mémoire auto reconnaît aussi les types renvoyés par l’IA en français ou en anglais (équipe, team, entreprise, gouvernement, famille…). Chaque faction a une nouvelle liste **Membres** où cocher ou décocher les personnages de la mémoire ; les membres sont synchronisés avec la partie, remplis aussi par la mémoire auto et transmis à l’IA avec le type de la faction. Sur l’écran Mémoire, la barre d’onglets n’est plus rognée par le haut, et l’encadré « Persona de base » n’est plus coupé au milieu d’un mot : il affiche un aperçu propre avec « Voir tout » / « Réduire ».
- **Mémoire — types de lieux débloqués (Pays, Villes, Zones, Lieux)** : changer le type d'un lieu dans sa fiche est maintenant bien enregistré (le choix était ignoré à la sauvegarde et le lieu restait en « Lieux »). La mémoire automatique ne remet plus un lieu en « Lieux » quand l'IA omet son type, comprend les synonymes (ville, city, pays, royaume, quartier, région, bâtiment…) et sa consigne demande désormais de typer précisément villes, pays et zones. Un type choisi à la main n'est jamais écrasé par l'IA.
- **Mises à jour de la mémoire regroupées en un seul message** : les indicateurs système consécutifs (« Mémoire mise à jour (par toi) : … », morts, nouveaux personnages…) s’affichent désormais dans un seul bloc compact « Mémoire mise à jour (X modifications) », replié par défaut, avec un bouton « Afficher plus » / « Afficher moins » pour voir le détail. Les lignes avec un bouton (Annuler, Appliquer, Régénérer) restent visibles même replié. Modifier un nom dans la mémoire n’émet plus un indicateur par lettre tapée (« lieu U », « lieu Us »… « lieu Usine ») : un seul indicateur avec le nom final, après une courte pause ; les frappes intermédiaires déjà enregistrées dans les anciennes conversations sont aussi masquées à l’affichage. Les indicateurs restent exclus de l’historique envoyé à l’IA et de la régénération.
- **Page blanche sur le prompt de réponse RP** : en mode roleplay, l’application n’ajoute plus aucune consigne d’écriture, de format, de style, de langue, de longueur ni d’interdiction de réflexion par défaut. Seuls tes propres prompts (prompt système, règles du roleplay, guides d’écriture, surcharges éventuelles dans « Règles de l’IA ») et tes données (monde, intro, contexte, scène en cours, horloge si renseignée, fiches personnages et persona, mémoire de partie, dossiers de connaissances, modules remplis) sont envoyés, sous des en-têtes neutres. La réécriture automatique anti-répétition/clichés est également désactivée en RP. Le parseur d’affichage des bulles, la mémoire automatique, le résumé de fin et le chat normal restent inchangés.
- **Réflexion de l’IA pliable et paramètres de génération propres en RP** : l’application ne force plus de température plancher (0,85) ni de pénalité de répétition (`frequency_penalty` / `repeat_penalty`) en roleplay, ce qui évite les accents français éclatés et les dérapages de langue sur les modèles locaux. Les modèles locaux peuvent désormais réfléchir librement en récit (sans `think: false` forcé, conservé uniquement pour la mémoire JSON) : leur raisonnement (`reasoning_content`, `reasoning`, `message.thinking` ou balises `<think>…</think>`) est séparé du texte de la scène, affiché dans un tiroir « Réflexion de l’IA » replié par défaut, et jamais renvoyé dans l’historique des tours suivants.
- **Mémoire auto dès la première réponse de l’IA** : dans un nouveau RP (ou un RP réinitialisé dont la mémoire est vide), la mémoire de partie se génère d’elle-même juste après le premier message rédigé par l’IA, sans avoir à ouvrir la page Mémoire. Une seule fois par conversation (pas de relance en boucle si la génération échoue) ; les tours suivants gardent les règles de déclenchement habituelles, et une mémoire déjà existante n’est jamais régénérée par ce mécanisme.
- **Réinitialiser le roleplay efface aussi toute la mémoire de la partie** : personnages, liens, lieux, factions et faits appris, ainsi que la fin de partie, les choix aux dilemmes, la scène suivie, le journal des changements et le contenu des modules rempli par la partie (inventaire, compétences, étapes de vie, messages, numéros, besoins). Les fiches du monde, des personnages et des personas, l’album, les contacts, les réglages et les points de sauvegarde sont conservés. Une mise à jour de mémoire en cours au moment du reset ne peut plus réécrire l’ancienne mémoire. Le message de confirmation le précise.
- **Intro à jour après réinitialisation du RP** : la conversation affiche bien le dernier message de bienvenue sauvegardé (et plus l’ancienne version). Le bienvenue est aussi remis à jour si tu le modifies avant d’avoir commencé à jouer, et il s’affiche même si tu passes la page de création.

### Roleplay et chat — bouton « Régénérer » réparé
- « Régénérer » refonctionne sur toutes les réponses de l’IA, y compris une réponse obtenue avec « Continuer », une réponse qui en suit une autre, ou la toute première réponse : avant, le bouton ne faisait rien dans ces cas-là. La suite de la scène est alors simplement réécrite à partir de ce qui précède.
- Le bouton « Régénérer » des indicateurs système (langue, cohérence) vise toujours la bonne réponse, même entourée d’indicateurs ou de marqueurs de temps.
- Si une génération est en cours, un message l’indique au lieu de ne rien faire. Si un ancien arrêt avait laissé le bouton bloqué sans génération active, il est débloqué automatiquement.
- Une réponse arrêtée avec « Arrêter » n’ajoute plus de seconde bulle si le flux se termine malgré tout.

## 2.1.0 — 2026-12-18

### En bref — version 2.1.0
- Roleplay : langue de la narration réglable, bulles consécutives d’un même personnage regroupées, nouveaux interrupteurs [/narration] et [/personnage Nom], génération qui ne recommence plus toute seule
- Mémoire : espaces et sauts de ligne possibles pendant la saisie, photos de profil des personnages conservées
- Clé de l’IA locale conservée après une mise à jour, plus de flash de la page de connexion au démarrage
- Historique : conversations réorganisables par glisser-déposer

### Historique — réorganiser les conversations par glisser-déposer
- Dans l'historique, chaque conversation a une petite poignée ⋮⋮. Sur PC (web / Electron), on la glisse à la souris ; sur Android, on la fait glisser au doigt. Un trait indique où la conversation sera déposée, et la ligne déplacée est estompée.
- L'ordre choisi est enregistré et synchronisé. Sans ordre personnalisé, l'historique reste comme avant (épinglées d'abord, puis les plus récentes).
- Une nouvelle conversation arrive en haut de son groupe sans changer l'ordre du reste. On réorganise séparément les conversations épinglées et les autres ; une conversation qu'on épingle ou désépingle arrive en haut de son nouveau groupe.
- Pendant une recherche ou une sélection multiple, le déplacement est désactivé. Sur Android, le défilement de la liste reste normal et n'est suspendu que pendant un déplacement.

### Mémoire — photos de profil des personnages
- La photo choisie pour un personnage est désormais recadrée en carré, réduite (256 px, JPEG léger) et enregistrée sous forme de data URL persistante. Avant, sur PC / web (appli Windows), la photo était gardée en pleine taille (plusieurs Mo), ce qui alourdissait fortement la sauvegarde et la synchronisation ; et quand le sélecteur ne fournissait pas de base64, une adresse temporaire (blob:, fichier du cache) pouvait être enregistrée, puis perdue au redémarrage ou sur un autre appareil. Même traitement pour la photo du persona et l'icône du monde.
- Une photo importée pendant une mise à jour automatique de la mémoire n'est plus écrasée quand cette mise à jour se termine. Les modifications de la mémoire (photo comprise) s'appliquent toujours à l'état le plus récent.
- Dans les bulles, un personnage du monde sans photo ne masque plus la photo de sa fiche mémoire.
- Les anciennes photos enregistrées en pleine taille sont réduites une fois à l'ouverture de la mémoire. Une photo déjà perdue (adresse temporaire) doit être réimportée.

### Roleplay — génération qui recommence toute seule
- Quand le flux de l'IA locale (Open WebUI / Ollama) se coupe après le début d'une réponse, le texte déjà reçu est conservé. Avant, le repli Gemini effaçait ce texte et la génération repartait de zéro ; sans repli, le texte était remplacé par un message d'erreur. Le repli Gemini fonctionne toujours si rien n'a encore été reçu.
- La relance après un marqueur « tronqués dans l'historique » et la réécriture anti-répétition ne remplacent plus le texte affiché pendant leur second appel : la première réponse reste visible jusqu'au résultat final.
- Anti-double-envoi : un second déclenchement très rapproché (Entrée puis clic, double appui) ne lance plus une deuxième génération qui effaçait celle en cours.

### Roleplay — langue de la narration
- Nouveau champ « Langue de la narration » dans les informations du roleplay (français par défaut ; les parties existantes restent en français). La narration et les descriptions suivent cette langue, et seules les répliques suivent la langue parlée de chaque personnage.
- Si un paragraphe de narration est nettement écrit dans une autre langue, un indicateur le signale avec un bouton « Régénérer » ; rien n'est relancé automatiquement.

### Roleplay — prompts sur la langue supprimés
- La règle de langue, la déduction de la langue d'après l'origine et le rappel de langue prioritaire sont retirés. Il reste une seule ligne en fin de prompt, modifiable dans « Règles de l'IA » : la narration et les descriptions sont dans la « Langue de la narration », et chaque personnage parle dans sa « Langue parlée ».
- Les champs « Langue parlée » et « Nationalité et origines » restent sur les fiches. Une ancienne modification des blocs supprimés est simplement ignorée.

### Connexion — clé API conservée après une mise à jour
- Correction : la clé de l'IA locale (Open WebUI / xAI) ne disparaît plus après une mise à jour sur Windows et Android. Sur Windows, le coffre Electron refusait cette clé et ne l'enregistrait jamais ; sur Android, une modification faite avant que la clé soit rechargée en mémoire pouvait l'effacer du coffre, et le profil synchronisé ne la contient plus (volontairement). Un effacement volontaire reste possible. Si la clé manque quand même au démarrage, un message propose de la saisir dans Paramètres ▸ Config IA.

### Mémoire — espaces et sauts de ligne pendant la saisie
- Correction : dans la mémoire (personnages, persona, liens, lieux, factions) et les modules (inventaire, album, compétences, étapes de vie, messages), on peut de nouveau ajouter des espaces et sauter des lignes en cours de frappe, sur Android comme sur PC. Les champs affichaient la valeur enregistrée, nettoyée à chaque frappe (espaces et sauts de ligne en fin de texte retirés, alias re-découpés). Ils gardent maintenant le texte tel qu'il est tapé pendant la saisie ; le nettoyage se fait quand on quitte le champ.

### Roleplay — bulles consécutives d’un même personnage regroupées
- Correction : dans le roleplay, les actions, paragraphes et répliques qui se suivent pour un même personnage sont regroupés dans une seule bulle, séparés par des sauts de paragraphe, au lieu de créer une bulle par paragraphe ou par réplique. Une narration ou un autre locuteur entre deux passages garde les bulles séparées. Les bulles sans nom ne sont pas regroupées. Une didascalie différente d'un passage suivant reste affichée en italique au début de son paragraphe.

### Roleplay — interrupteurs [/narration] et [/personnage Nom]
- Nouveau : deux interrupteurs de format, [/narration] et [/personnage Nom] (aussi [/personnage: Nom]), remplacent <<<narr>>> et <<<char:Nom>>> dans les règles de l'IA. Activer l'un désactive l'autre, et l'IA peut les enchaîner librement dans n'importe quel ordre. Les anciens marqueurs restent compris, ainsi que les surcharges existantes des règles. Les commandes de scène ([/lieu …], [/entre …]…) continuent de fonctionner et d'être retirées ; les interrupteurs ne s'affichent jamais en brut.

### Démarrage — plus de flash de la page de connexion
- Correction : au démarrage, la page de connexion n'apparaît plus brièvement avant l'ouverture de la session. Tant que la restauration de la session n'est pas terminée, un écran de chargement sobre aux couleurs du thème s'affiche. Si aucune session n'existe une fois la vérification terminée, la page de connexion s'affiche normalement. Un délai de sécurité de 8 secondes évite de rester bloqué.

## 2.0.0
### En bref — version 2.0.0 : le roleplay devient un vrai maître du jeu
- L’application tient l’état de la scène : lieu, personnages présents, morts, objets, téléphone, compétences, besoins, objectifs
- Tu le pilotes avec des commandes de scène (en début de message ou via le bouton « Scène »), et l’IA peut prendre l’initiative avec les mêmes commandes, invisibles
- Chaque changement est annulable (indicateur + bouton Annuler) et listé dans le journal de la scène
- La mémoire se met à jour au bon moment, met en avant les personnages présents et le lieu actuel, reconnaît les alias et montre les liens entre fiches
- Le point rouge dit exactement ce que l’IA a changé ; la fiche personnage est simplifiée (répliques modèles en bulles, aides claires)
- Un personnage mort ou sorti qui parle est signalé, avec un bouton Régénérer

### Roleplay — tes messages affichés comme le RP
- Dans tes messages de roleplay, *texte* s’affiche en italique (pensées et actions), **texte** en gras, les répliques entre « » ou " " deviennent la bulle de ton persona (avec son nom), et le reste est de la narration. Le texte enregistré et envoyé à l’IA ne change pas
- Nouveau bloc « Conventions d’écriture de la joueuse » dans Paramètres ▸ Roleplay ▸ « Règles de l’IA » : il explique à l’IA comment lire ces conventions

### Roleplay — bulles des personnages gérées par l’interface
- Toute réplique entre guillemets (« … », “ … ” ou " … ") devient une bulle, dans l’introduction, dans tes messages et dans ceux de l’IA, même sans marqueur <<<char:Nom>>>
- Une ligne « Nom: “…” », « Nom : « … » » ou « Nom (didascalie): “…” » devient une bulle au nom du locuteur, même s’il n’a pas encore de fiche (ex. « Assaillant principal ») ; la didascalie s’affiche en petite note italique dans la bulle. Les lignes comme « Note: » ou « Lieu: » restent de la narration
- Une citation non fermée en fin de ligne est acceptée ; un astérisque isolé en fin de paragraphe n’est plus affiché
- Attribution : marqueur, puis locuteur nommé, puis un seul PNJ présent, sinon bulle sans nom (style neutre). Ton persona n’est jamais attribué à un PNJ
- L’option « rattrapage si un seul PNJ est connu » disparaît des réglages : ce comportement est désormais appliqué par défaut, et une citation ambiguë devient une bulle sans nom au lieu de rester dans la narration

### Roleplay — personnages sans fiche ajoutés à la mémoire
- Quand un locuteur sans fiche apparaît dans un texte (« Assaillant principal: “…” », dans l’introduction, tes messages ou ceux de l’IA), la mise à jour suivante de la mémoire lui crée une fiche minimale : son nom, et ce que le texte dit de lui (didascalie, réplique)
- Pas de doublon : un nom déjà présent, ou qui correspond à une fiche existante, n’est pas recréé. Une fiche existante n’est jamais modifiée, surtout si tu l’as modifiée à la main. Aucune fiche n’est créée pour ton persona
- Une fois la fiche créée, les bulles de ce personnage reprennent son nom et sa couleur

### Roleplay — indicateurs système dans la conversation
- De petites lignes discrètes apparaissent en bas de la conversation à chaque mise à jour de la mémoire, et pour chaque nouveauté : nouveau personnage, inventaire, compétences, étapes de vie, messages reçus, besoins critiques
- Quand tu modifies la mémoire en cours de partie : « Mémoire mise à jour (par toi) : fiche Homelander »
- Plusieurs mises à jour arrivées ensemble sont regroupées dans un même indicateur
- Les indicateurs restent dans la conversation, à l’endroit où la mise à jour a eu lieu, et ne sont jamais envoyés à l’IA (les marqueurs de temps non plus)

### Roleplay — « Nationalité et origines » sur les fiches personnages
- Dans la fiche d’un personnage, le champ « Emplacement » est remplacé par « Nationalité et origines »
- Un emplacement déjà saisi est déplacé à la fin de « Informations complémentaires », sous la forme « Emplacement : … », sans rien perdre ni écraser. Les évènements gardent leur emplacement
- La nationalité et les origines figurent dans la fiche condensée envoyée à l’IA ; la règle de langue lui demande de s’en servir pour déduire la langue d’un personnage quand « Langue parlée » est vide (textes modifiables dans « Règles de l’IA »)
- La mise à jour automatique de la mémoire ne note plus d’emplacement pour un personnage ; elle peut renseigner la nationalité et les origines
- Les fiches synchronisées (anciennes ou nouvelles) restent compatibles : la migration se fait au chargement et peut être relancée sans doublon

### Roleplay — statut « vivant / mort » des personnages
- Les fiches personnages de la mémoire ont un champ « Statut » avec un sélecteur Vivant / Mort (vivant par défaut). Les fiches existantes et synchronisées sans statut sont considérées comme vivantes, sans rien perdre
- Le statut figure dans la mémoire envoyée à l’IA ; la fiche condensée signale « Statut : mort » pour un personnage mort présent dans la scène
- Nouveau bloc « Personnages morts » dans « Règles de l’IA » (modifiable) : un personnage mort ne parle ni n’agit dans le présent, sauf justification explicite par le récit (souvenir, flashback, vision, résurrection voulue par l’histoire)
- La mise à jour automatique peut passer un personnage à « mort » quand sa mort est établie dans le récit ; elle ne le repasse jamais à « vivant » toute seule, sauf résurrection explicite. Une fiche que tu as modifiée à la main n’est jamais écrasée
- L’indicateur système signale les changements de statut, par la mise à jour automatique (« B : mort ») ou par toi (« B : vivant (par toi) »)

### Roleplay — mémoire automatique plus légère
- La mise à jour automatique de la mémoire ne relit plus que les messages arrivés depuis la mise à jour précédente (avec un peu de contexte), au lieu de relire les derniers milliers de caractères à chaque fois : plus rapide avec l’IA locale, et moins de vieux faits réécrits
- Les marqueurs de temps et les indicateurs système ne sont plus envoyés à la mémoire automatique

### Roleplay — morts repérées dans le récit, annulables
- Quand la narration affirme clairement la mort d’un personnage connu (« Murphy s’effondre, mort »), sa fiche passe à « mort » tout de suite, avec un indicateur et un bouton Annuler (puis Rétablir)
- Prudent : rien n’est déduit des répliques entre guillemets, ni d’une phrase avec une négation, un doute, une hypothèse ou une comparaison (« semble mort », « presque mort », « comme mort »)
- Une fiche que tu as modifiée à la main n’est jamais changée : l’indicateur propose seulement « Appliquer »
- Régénérer ou supprimer la réponse annule ce qu’elle avait changé

### Roleplay — commandes de scène
- tape `/lieu`, `/entre`, `/sort`, `/mort`, `/temps`, `/objet`, `/message`, `/contact`, `/competence`, `/besoin`, `/objectif`… en début de message, ou passe par le nouveau bouton « Scène ». Appliqué tout de suite, avec un indicateur et un bouton Annuler ; une commande d'un module désactivé est refusée proprement. Le lieu et les personnages présents sont transmis à l'IA (blocs modifiables).

### Roleplay — initiative de l'IA
- l'IA peut maintenant signaler elle-même un changement (entrée, sortie, lieu, objet, message, compétence, besoin, objectif, mort…) par une commande invisible ; l'application l'applique avec un indicateur « Initiative de l'IA » et un bouton Annuler. Commandes inconnues ou de modules désactivés ignorées ; jamais de résurrection sans le mot dédié ; une fiche que tu as modifiée à la main n'est que proposée. Consigne modifiable dans « Règles de l'IA » (Scène).

### Roleplay — mémoire automatique plus fiable
- une mort, un nouveau personnage qui parle ou une commande de scène déclenchent la mise à jour de la mémoire au bon moment ; les indicateurs et marqueurs de temps ne comptent plus comme des messages ; mise à jour régulière tous les 12 messages du récit.

### Roleplay — mémoire selon la scène
- les personnages présents dans la scène passent en premier dans ce que l'IA relit à chaque tour, le résumé du lieu actuel lui est rappelé, les fiches épinglées et principales passent d'abord, et quand la mémoire est très longue les fiches en trop sont nommées au lieu d'être coupées sans rien dire (blocs modifiables dans « Règles de l'IA »).

### Roleplay — alias
- nouveau champ « Autres noms (alias) » sur les fiches personnages ; l'application reconnaît ces noms partout (bulles et avatars, présence dans la scène, liens [[…]], morts, commandes) et la mise à jour automatique peut en ajouter sans jamais toucher une fiche modifiée à la main.

### Roleplay — liens entre fiches
- en bas de chaque fiche de la mémoire, « Lié à » montre les autres fiches qui la citent (évènements, objets, relations, lieux…) ; un toucher ouvre la fiche liée. Simple affichage : rien n'est modifié.

### Roleplay — journal de la scène
- dans le bouton « Scène », l'onglet « Journal » liste tous les changements (les tiens, ceux de l'IA et ceux de l'application), jour par jour de l'histoire, avec un bouton pour annuler, appliquer ou rétablir chacun.

### Roleplay — cohérence
- si un personnage mort ou sorti de la scène prend la parole dans la réponse de l'IA, un indicateur le signale avec un bouton « Régénérer » ; la bulle reste affichée, c'est toi qui décides.

### Mémoire — détail du point rouge
- le 🔴 d'une fiche dit maintenant exactement ce que l'IA a changé (« Modifié par l'IA : Âge, Statut » ou « Nouvelle fiche ajoutée par l'IA »), et chaque champ concerné est marqué dans la fiche ; pour tous les types de fiches, y compris les changements faits par les commandes de l'IA. Il s'efface comme avant, à l'ouverture. Une mise à jour qui ne change rien ne rallume plus le point rouge.

### Mémoire — fiche personnage
- les champs « Traits clés » et « Ce que ce personnage n'est pas » sont retirés ; ce que tu y avais écrit est recopié à la fin d'« Informations complémentaires » (avec un préfixe « (ancien champ) »), sans rien perdre. Les « Répliques modèles » deviennent de petites bulles : « + » pour en ajouter, chacune se modifie ou se supprime seule. Les textes d'aide gris de tous les champs de la mémoire expliquent maintenant à quoi sert le champ et ce que l'IA en fait, sans exemple tiré d'un RP.

## 1.7.21
### Roleplay — rappel du format en fin de prompt
- Nouveau rappel du format des marqueurs (<<<narr>>> / <<<char:Nom>>>) placé en fin de prompt, modifiable dans Paramètres ▸ Roleplay ▸ « Règles de l’IA », pour que les bulles des personnages s’affichent même quand le modèle ne suit pas la consigne de tête
- La phrase qui autorisait à « écrire uniquement de la narration sans marqueurs » est retirée de la consigne de format
### Roleplay — bulles des personnages rattrapées à l'affichage
- Quand une réponse n'a aucun marqueur de bulle, une citation « … » dont le personnage est nommé juste avant ou après (« X dit : … », « …, répond X ») s'affiche désormais dans la bulle de ce personnage ; tes messages enregistrés ne changent pas
- Nouvelle option, désactivée par défaut, dans Paramètres ▸ Roleplay ▸ « Bulles des personnages : rattrapage si un seul PNJ est connu » : attribue aussi les citations sans nom quand un seul PNJ est présent dans la scène ; risque indiqué : une pensée, un texte lu ou une parole de ton persona pourrait être mis dans la bulle du PNJ
- Le persona n'est jamais attribué à un PNJ ; pensées et textes lus restent en narration
### Roleplay — langue des personnages
- La règle de langue ne retombe plus sur le français quand l'origine du personnage est inconnue : elle demande de la déduire de l'univers et du contexte de la scène, et de ne garder la langue de la narration qu'en dernier recours
- Le rappel de langue en fin de prompt précise qu'il prime sur toute consigne de langue donnée avant, y compris un prompt système ajouté par le serveur (Open WebUI)
- En roleplay, davantage de consignes « réponds en français » du prompt général sont neutralisées (autres formulations, toutes les langues), sans toucher à tes réglages

## 1.7.20
### IA locale — délais adaptés aux modèles lents
- Fini le « délai dépassé » au bout de 5 minutes alors que le modèle répondait : une réponse qui avance n’est plus jamais coupée (le silence maximal repart à chaque morceau reçu)
- Trois délais réglables dans Paramètres ▸ Config IA ▸ IA locale ▸ « Délais » : attente du premier mot (10 min par défaut, pour les longs prompts), silence maximal (2 min), durée totale maximale (30 min)
- Messages d’erreur clairs, écrits une seule fois, qui disent quel délai régler ; sans streaming, ils expliquent que rien n’arrive avant la fin
- Android : lecture en continu activée quand elle est disponible
- Open WebUI : une réponse JSON complète (« Stream Chat Response » désactivé) est maintenant lue au lieu d’une erreur « réponse vide »
### IA locale — le modèle reste chargé
- Ollama : le modèle reste en mémoire 30 minutes après chaque appel (récit comme mémoire automatique) : plus de rechargement entre deux tours, qui pouvait prendre plusieurs minutes
- Nouveau réglage facultatif « Taille du contexte (num_ctx) » : vide par défaut (valeur du serveur), donc aucun risque de saturer le GPU ni de différer d’Open WebUI ; une fois réglé, la même valeur est envoyée à chaque appel
- Les réglages affichent l’adresse réellement appelée ; pour Open WebUI (protocole OpenAI), keep_alive et num_ctx se règlent côté Open WebUI
### IA locale — délai dépassé : proposition du repli Gemini
- Quand le repli Gemini est désactivé (par défaut) et qu'un délai est dépassé, le message propose de l'activer (Paramètres ▸ Config IA ▸ IA locale), en précisant qu'il faut ta clé Gemini et que le texte part alors chez Google. Rien n'est activé automatiquement.
### IA locale — mémoire automatique et récit ne se chevauchent plus
- La mémoire automatique ne tourne plus en même temps qu'un récit sur le même serveur local : elle attend la fin du récit et s'interrompt (sans erreur) si tu envoies un nouveau message ; elle est retentée au tour suivant
- Réglages IA locale : avertissement si le modèle de mémoire diffère du modèle du récit sur le même serveur (rechargements du modèle)
### Roleplay — langue parlée des personnages
- Nouveau champ facultatif « Langue parlée » sur les fiches personnage (Mémoire ▸ Personnages) et sur le persona : vide par défaut, anciennes fiches inchangées, synchronisé avec la partie, jamais écrasé par la mise à jour automatique de la mémoire ; rappelé dans la fiche condensée de fin de prompt
- Règle de langue plus générique (modifiable dans « Règles de l’IA ») : langue de la fiche, sinon déduite de l’origine connue de l’univers du personnage, sans jamais traduire ; aucun exemple dans le prompt
- En roleplay, la consigne de langue du prompt général (« Réponds toujours en français… ») n’écrase plus les répliques : elle est neutralisée dans le prompt envoyé (tes réglages ne sont pas modifiés) ; la narration reste dans la langue de l’appli

## 1.7.19
### Roleplay — tes champs passent avant tout
- Nouvelle règle « Priorité des champs de la joueuse », toujours envoyée et rappelée en fin de prompt : tes règles, fiches, persona, contexte, scène en cours, objectifs et connaissances passent avant les consignes générales de l’application
- Un personnage n’utilise que les pouvoirs et moyens de sa fiche (plus de pouvoir inventé ou emprunté à ton persona)
- L’IA ne décide plus ce que ton persona pense, ressent ou fait (émotions et réactions comprises)
- Transitions cohérentes : un état fort (choc, peur, colère…) ne bascule plus d’un coup sans déclencheur
- Langue : rappel plus clair placé à la fin du prompt — narration en français, chaque personnage parle sa langue d’origine (un Américain parle anglais), sans traduction
- Consignes neutralisées : « au moins un PNJ agit à chaque réponse », styles « Intrigue soutenue » / « Émotionnel » qui imposaient de la tension, besoins qui décidaient de l’humeur du persona, exemples de répliques dans les modules ; la mémoire automatique passe sous tes fiches et ta scène
- Tout reste modifiable dans « Règles de l’IA »
### Règles de l’IA — tout est modifiable
- L’écran « Règles de l’IA » montre désormais TOUT ce que l’application envoie à l’IA, pas seulement les règles du roleplay : consignes des 6 styles de narration, en-têtes de la mémoire de partie, des modules (inventaire, compétences, messages, besoins) et des connaissances du monde, prompts de la mémoire automatique et du résumé de fin, raisons de la réécriture anti-répétition, et consignes du chat (langue, modes Rapide / Réfléchie, outils, questionnaire, tâches…)
- Plus besoin d’une nouvelle version pour corriger un prompt : modifie le bloc, « Réinitialiser » revient au texte de l’application
- Restent protégés seulement les marqueurs lus par l’application (<<<narr>>>, [CHOIX: …], [TEMPS:…], [FIN:…], [x:…], [OUTIL:…], [QUESTIONNAIRE:…]) et le schéma JSON de la mémoire automatique ; si une modification retire un marqueur, l’application rajoute sa consigne technique
- Sans modification, les prompts envoyés sont strictement identiques à ceux d’avant
### Roleplay — liste noire en français
- Liste noire de clichés : équivalents français ajoutés (« petite souris », « tu ne peux pas te cacher », « entendre ton cœur battre »…) ; ajoutés une seule fois aux listes déjà personnalisées, sans rien retirer (une liste vidée volontairement reste vide)
- Liste modifiable dans Paramètres ▸ Roleplay ▸ Liste noire
### IA locale — repli cloud fiable
- Le repli Gemini se déclenche aussi quand le serveur local est injoignable (« Failed to fetch »), bloqué par le navigateur (contenu mixte sur le site web, CORS) ou trop lent — en chat comme en roleplay et pour la mémoire automatique
- Site web → serveur HTTP du réseau local : l’appli détecte le blocage tout de suite au lieu d’attendre
- Si le repli ne peut pas partir (clé Gemini absente : sur le site web, elle est effacée à la fermeture de l’onglet), le message d’erreur l’explique
### Paramètres généraux
- Nouvelle section « Paramètres généraux », en tête des Paramètres : langue de l’application (déplacée depuis « Interface », devenue « Apparence ») et groupe « Interface »
- La langue de l’application est maintenant mémorisée sur l’appareil (elle repartait en français à chaque lancement)
- Nouveau réglage « Défilement automatique pendant les réponses de l’IA » (activé par défaut) : désactivé, le chat reste là où tu lis — plus de spoiler en roleplay — et un bouton « ↓ Nouveau message » permet de descendre quand tu veux
- Réglage « Descendre en bas à l’envoi de mon message » (activé par défaut)
### Roleplay — règles de l’IA visibles et modifiables
- Paramètres ▸ Roleplay ▸ « Règles de l’IA » : chaque bloc de règles envoyé à l’IA (narration, fin de réponse, ton, langue, longueur, horloge, dilemmes, rappel de scène, fiche condensée, anti-répétition, format) est affiché avec son texte, modifiable, avec un badge « modifié » et « Réinitialiser »
- Seules tes modifications sont enregistrées (avec ton profil, synchronisé) ; un bloc non modifié suit le texte de l’application
- Balises {limite}, {langue}, {scene}… remplacées à l’envoi et documentées dans l’écran ; les parties techniques (<<<narr>>>, [CHOIX: …], [TEMPS:…], [FIN:…]) sont protégées
- « Voir le prompt envoyé » : le dernier prompt réellement envoyé (système et dernier message), sa taille et une estimation en jetons, avec un bouton Copier
### Simulation — ton de la scène
- Plus d’exemple de scène à imiter dans les instructions : le modèle reçoit des techniques d’écriture (voix propre, ponctuation expressive, rythme, typographie, registre) au lieu d’une réplique qu’il recopiait
- La tension n’est plus obligatoire : le ton suit la scène et la fiche des personnages, et les styles « Intrigue soutenue » / « Émotionnel » ne passent plus devant la fiche
- La fin de réponse laisse la main (question, geste, silence, pensée) au lieu d’une « menace qui approche »
- Langue : la narration suit la langue de l’appli, chaque personnage parle sa langue d’origine (sauf indication de sa fiche ou de la joueuse)
- Liste noire de clichés : équivalents anglais ajoutés (« little mouse », « you can’t hide from me »…), proposés une fois aux listes déjà enregistrées
### Simulation — rappel de scène
- Nouveau champ « Scène en cours / état des personnages » (Roleplay ▸ Éditer) : rappelé à l’IA juste avant chaque réponse, avec la fiche condensée des personnages présents
- Sans scène saisie, en début de partie, l’IA reçoit la fin de l’introduction comme situation de départ
- Principe de cohérence : un personnage n’agit que sur ce qu’il sait ou perçoit
### Simulation — dilemmes durables
- Chaque choix fait à un dilemme est enregistré dans la partie (sauvegardes comprises) et les 5 derniers sont rappelés à l’IA à chaque réponse comme décisions définitives
- La carte du dilemme (question et options) reste visible pour l’IA dans l’historique
- Le choix est traité comme l’action de la joueuse : l’IA en raconte l’accomplissement et les conséquences
- Les anciennes parties retrouvent leurs choix passés à partir des messages
### Roleplay — guides d’écriture
- Paramètres ▸ Roleplay : importe (.md, .mdx) ou colle tes propres guides d’écriture ; l’appli les condense en règles courtes (titres et règles, sans emojis ni ornements) et les donne à l’IA comme méthode pour toutes tes parties
- Budget de caractères affiché, version condensée retouchable, guides activables un par un

## 1.7.18
### Simulation — maître du jeu
- Règles de narration et fidélité au personnage : le modèle reste dans son rôle et suit le ton de la scène
- Anti-répétition renforcée et liste noire de clichés configurable
- Réécriture anti-clichés sans citer les tournures à éviter
### Roleplay
- Limite de caractères connue du modèle : réponses coupées en fin de phrase
- Correction du marqueur « tronqué dans l'historique » imité par le modèle

### Paramètres
- Nouvelles sections dédiées : **Config IA** (authentification), **Instructions IA** (température, prompt système…), **Mémoire IA**, **Compte** (session, synchronisation, export/import)
### Interface
- Mode de thème « **Système** » : suit automatiquement le réglage clair/sombre de l'appareil
- Couleurs personnalisées mémorisées **séparément pour le thème sombre et le thème clair**
### Mises à jour
- Journal des nouveautés affiché sous le détecteur de mise à jour

## 1.7.17
### IA locale
- **Studio IA locale** : gérez vos modèles Ollama dans l'appli — modèles installés, téléchargement avec progression, suppression, création d'un modèle personnalisé (personnalité gravée)
### Roleplay
- Badges de nouveautés (inventaire, messages, compétences) et état du monde consolidé chaque tour
- IA locale utilisable depuis le mobile (renvoi vers le PC du réseau + aide à la configuration)
- Requêtes 3,8× plus rapides : instructions stables en tête (cache moteur), modèle local gardé chargé 30 minutes

## 1.7.14
### IA locale
- Modèles locaux Ollama dans le chat (sans quota) : découverte automatique, appel direct en streaming, test depuis les Paramètres
