// roleplayRules — registre des blocs de règles injectés dans le prompt de roleplay.
//
// Source unique des textes par défaut (les modules qui assemblent le prompt les
// lisent ici) + surcharges de la joueuse (Paramètres ▸ Roleplay ▸ Règles de
// l'IA). Sans surcharge, le texte par défaut du code est utilisé : faire évoluer
// un défaut profite donc à toutes les joueuses qui ne l'ont pas modifié.
//
// Les surcharges sont enregistrées dans le profil synchronisé
// (user_app_data.data → roleplay.ruleOverrides), une entrée par bloc modifié.
//
// Module pur : aucune dépendance (pas de cycle d'import).
export type RoleplayRuleId =
  | "simIntro"
  | "outputFormat"
  | "narrationCore"
  | "ending"
  | "dialogueFormat"
  | "tone"
  | "continuity"
  | "techniques"
  | "styleNote"
  | "tenseScene"
  | "narrationLanguageLine"
  | "lengthRule"
  | "lengthReminder"
  | "completeReply"
  | "retryAfterMarker"
  | "historyWindow"
  | "clock"
  | "worldState"
  | "scenePlaceLine"
  | "scenePresentLine"
  | "sceneCommandTags"
  | "memoryOverflow"
  | "scenePlaceInfo"
  | "dilemmaRule"
  | "dilemmaChoices"
  | "dilemmaCurrent"
  | "objectives"
  | "rulesPriority"
  | "sceneRecall"
  | "sceneLine"
  | "introLine"
  | "knowledge"
  | "narrationReminder"
  | "guardIntro"
  | "guardSamples"
  | "guardLanguage"
  | "formatReminder"
  | "playerConventions"
  | "deadCharacters"
  | "rewrite"
  | "writingGuides"
  | "fieldsPriority"
  | "styleEquilibre"
  | "styleIntrigue"
  | "styleEmotionnel"
  | "styleImmersif"
  | "styleSlowburn"
  | "styleRealiste"
  | "rewriteWhyRepeat"
  | "rewriteWhyBanned"
  | "rewriteWhyBoth"
  | "memoryHeader"
  | "featuresHeader"
  | "needsRule"
  | "needsVolatileNote"
  | "inventoryRule"
  | "skillsRules"
  | "messagesRule"
  | "knowledgeHeader"
  | "memoryExtractIntro"
  | "memoryExtractRules"
  | "memoryRetryNote"
  | "memoryInitialTask"
  | "memoryRefreshTask"
  | "memoryInventoryNote"
  | "summarySystem"
  | "summaryInstruction"
  | "chatCapabilitiesHeader"
  | "chatToolsProtocol"
  | "chatQuestionnaireProtocol"
  | "chatFilesNotProvided"
  | "chatTaskCheckRule"
  | "chatTasksMarkerRule"
  | "chatDueTasksIntro"
  | "chatAgentsIntro"
  | "chatTruncatedNote"
  | "chatModeQuick"
  | "chatModeDeep"
  | "chatLangFr"
  | "chatLangEn"
  | "chatLangEs"
  | "chatLangDe"
  | "chatLangIt"
  | "chatLangPt"
  | "chatLangZh"
  | "chatLangJa"
  | "chatLangAr"
  | "localTruncatedNote"
  | "proofread"
  | "reportExamine"
  | "reportRegenerate"
  | "reportReminder";
export type RoleplayRuleGroup = 'relecture' | 'signalements' | 'cadre' | 'format' | 'narration' | 'ton' | 'langue' | 'longueur' | 'temps' | 'dilemmes' | 'scene' | 'personnages' | 'repetition' | 'styles' | 'modules' | 'memoire' | 'chat';

export const RULE_GROUPS: { id: RoleplayRuleGroup; label: string }[] = [
  { id: 'cadre', label: 'Cadre' },
  { id: 'format', label: 'Format technique' },
  { id: 'narration', label: 'Narration et techniques d’écriture' },
  { id: 'ton', label: 'Ton et tension' },
  { id: 'langue', label: 'Langue' },
  { id: 'longueur', label: 'Longueur et réponses complètes' },
  { id: 'relecture', label: 'Relecture et mise au propre' },
  { id: 'signalements', label: 'Signalements des réponses' },
  { id: 'temps', label: 'Horloge et état du monde' },
  { id: 'dilemmes', label: 'Dilemmes, choix et fins' },
  { id: 'scene', label: 'Rappel de scène' },
  { id: 'personnages', label: 'Fiche condensée des personnages' },
  { id: 'repetition', label: 'Anti-répétition' },
  { id: 'styles', label: 'Styles de narration' },
  { id: 'modules', label: 'Mémoire de partie, modules et connaissances' },
  { id: 'memoire', label: 'Mémoire automatique et résumé de fin' },
  { id: 'chat', label: 'Chat 123Promptez (hors roleplay)' },
];

/** Où le bloc arrive : début du prompt système, fin du dernier message, réécriture, note du prompt général. */
export type RulePlacement = 'stable' | 'volatile' | 'rewrite' | 'proofread' | 'system' | 'memory' | 'chat';

export const PLACEMENT_LABELS: Record<RulePlacement, string> = {
  stable: 'Début du prompt (système)',
  volatile: 'Fin du prompt (dernier message)',
  rewrite: 'Relance / réécriture automatique',
  proofread: 'Appel séparé (relecture de la réponse)',
  system: 'Sous le prompt système général',
  memory: 'Appel séparé (mémoire automatique, résumé de fin)',
  chat: 'Prompt du chat (hors roleplay)',
};

export interface RuleVariable { name: string; description: string; /** Ajoutée par l'appli si la surcharge l'oublie */ required: boolean }
export interface RuleRequirement { pattern: RegExp; label: string }

export interface RoleplayRuleDef {
  id: RoleplayRuleId;
  group: RoleplayRuleGroup;
  title: string;
  placement: RulePlacement;
  description: string;
  /** Texte par défaut (balises {variable} comprises) */
  defaultText: string;
  variables: RuleVariable[];
  /** Parties techniques lues par l'application (parsing) */
  requirements: RuleRequirement[];
  /** Consigne technique ajoutée par l'application si une surcharge supprime une partie technique */
  technicalFallback?: string;
}

export const ROLEPLAY_RULES: RoleplayRuleDef[] = [
  {
    id: "simIntro",
    group: "cadre",
    title: "Cadre du mode simulation",
    placement: "stable",
    description: "Ouvre les instructions du roleplay (début du prompt système).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "outputFormat",
    group: "format",
    title: "Format [/narration] / [/personnage Nom]",
    placement: "stable",
    description: "Structure imposée aux réponses : l’interface s’en sert pour afficher narration et bulles de personnages.",
    defaultText: "### Format lu par l’interface\n[/narration] : le texte qui suit est affiché comme narration.\n[/personnage NomExactDuPersonnage] : le texte qui suit est affiché dans la bulle de ce personnage.\nChaque balise reste active jusqu’à la suivante.",
    variables: [],
    requirements: [],
  },
  {
    id: "narrationCore",
    group: "narration",
    title: "Règles de narration (1 à 4)",
    placement: "stable",
    description: "Titre du bloc de narration et règles 1 à 4 (ne pas reformuler la joueuse, ne pas jouer son persona, faire agir un PNJ, pas de répétition).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "ending",
    group: "narration",
    title: "Fin de réponse (règle 5)",
    placement: "stable",
    description: "Comment terminer chaque réponse.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "dialogueFormat",
    group: "narration",
    title: "Mise en forme des répliques (règle 6)",
    placement: "stable",
    description: "Italique, guillemets, attribution des répliques.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "tone",
    group: "ton",
    title: "Ton et tension (règle 7)",
    placement: "stable",
    description: "D’où vient le ton ; la tension n’est pas obligatoire.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "continuity",
    group: "narration",
    title: "Continuité (règle 8)",
    placement: "stable",
    description: "Les personnages restent dans l’état où la scène les a laissés.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "deadCharacters",
    group: "personnages",
    title: "Personnages morts",
    placement: "stable",
    description: "Un personnage mort ne parle ni n’agit dans le présent, sauf justification explicite par le récit.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "techniques",
    group: "narration",
    title: "Techniques d’écriture des dialogues",
    placement: "stable",
    description: "Les outils d’écriture (comment écrire, jamais quoi dire).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "styleNote",
    group: "ton",
    title: "Priorité sur le style de narration",
    placement: "stable",
    description: "Phrase ajoutée sous le style de narration choisi pour la partie.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "tenseScene",
    group: "temps",
    title: "Temps continu (scène tendue)",
    placement: "volatile",
    description: "Ajouté en toute fin de prompt quand la scène paraît tendue : pas de saut dans le temps.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "narrationLanguageLine",
    group: "langue",
    title: "Langue de la narration et des répliques",
    placement: "volatile",
    description: "Une seule ligne factuelle, en fin de prompt : elle relie le champ « Langue de la narration » du roleplay et le champ « Langue parlée » des fiches.",
    defaultText: "",
    variables: [{ name: "langue", description: "champ « Langue de la narration » du roleplay, en toutes lettres", required: true }],
    requirements: [],
  },
  {
    id: "lengthRule",
    group: "longueur",
    title: "Limite de longueur (règle complète)",
    placement: "stable",
    description: "Bloc de longueur, quand une limite de caractères est réglée.",
    defaultText: "",
    variables: [{ name: "limite", description: "limite de caractères réglée", required: true }, { name: "mots", description: "équivalent approximatif en mots", required: false }, { name: "min", description: "bas de la cible (60 % de la limite)", required: false }, { name: "max", description: "haut de la cible (90 % de la limite)", required: false }],
    requirements: [],
  },
  {
    id: "lengthReminder",
    group: "longueur",
    title: "Limite de longueur (rappel de fin)",
    placement: "volatile",
    description: "Rappel court en fin de prompt.",
    defaultText: "",
    variables: [{ name: "limite", description: "limite de caractères réglée", required: true }, { name: "min", description: "bas de la cible", required: false }, { name: "max", description: "haut de la cible", required: false }],
    requirements: [],
  },
  {
    id: "completeReply",
    group: "longueur",
    title: "Réponse complète, sans marqueur",
    placement: "volatile",
    description: "Rappel en fin de prompt : finir ses phrases, ne pas imiter les marqueurs de troncature.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "retryAfterMarker",
    group: "longueur",
    title: "Relance après une réponse coupée",
    placement: "rewrite",
    description: "Ajoutée à la relance automatique quand la réponse s’est arrêtée sur un marqueur de troncature.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "proofread",
    group: "relecture",
    title: "Relecture et mise au propre",
    placement: "proofread",
    description: "Consigne du second appel au modèle, en roleplay : l’IA relit son brouillon et renvoie la version mise au propre. La réponse n’est affichée qu’après cette relecture. N’entre jamais dans le prompt de réponse du roleplay.",
    defaultText: "Tu relis un brouillon de réponse de roleplay et tu le mets au propre.\n\nMéthode :\n1. Lis le brouillon en entier avant de le corriger.\n2. Corrige l’orthographe, la grammaire, la conjugaison, les accords et la ponctuation.\n3. Repère ce qui n’appartient pas à la scène : préparation, plan, intention annoncée, raisonnement ou réflexion à voix haute, commentaire sur ta propre écriture ou sur la façon de raconter. Retire ces passages sans les remplacer et sans résumer ce qu’ils disaient.\n4. Vérifie que le brouillon respecte ce qui a été demandé :\n   - les marqueurs techniques de l’interface (balises de narration et de personnage, horloge, dilemmes, fins, commandes de scène) sont recopiés exactement, au même endroit ;\n   - les personnages parlent dans leur langue d’origine et la narration est dans la langue choisie ;\n   - le personnage de la joueuse n’agit pas, ne parle pas et ne pense pas à sa place.\n   Corrige seulement ce qui s’en écarte, au plus près du texte.\n5. Renvoie uniquement le texte mis au propre, sans introduction, sans commentaire, sans liste de corrections et sans encadrer le texte.\n\nLimites : ne réécris pas l’histoire, ne change ni les événements, ni les personnages, ni le style, ni le ton, ni la longueur de façon importante. N’ajoute aucun passage, détail ou réplique. Un passage déjà correct est recopié tel quel.",
    variables: [],
    requirements: [],
  },
  {
    id: "reportExamine",
    group: "signalements",
    title: "Examen d’une réponse signalée",
    placement: "proofread",
    description: "Consigne de l’appel séparé lancé quand la joueuse signale la dernière réponse du roleplay : l’IA examine la réponse et rédige un rapport enregistré dans Paramètres ▸ Roleplay. N’entre jamais dans le prompt de réponse du roleplay.",
    defaultText: "Tu examines une réponse de roleplay que la joueuse vient de signaler.\n\nMéthode :\n1. Lis les tours précédents, puis la réponse signalée en entier.\n2. Relève ce qui était établi avant la réponse : faits, personnages présents, lieu, enjeu de la scène, demande ou consigne de la joueuse.\n3. Pour chaque type de faute coché, cherche dans la réponse ce qui le confirme ou non, en le comparant à ce qui était établi. Si un type coché ne se vérifie pas, dis-le.\n4. Repère la cause probable de l’écart : information ignorée, confondue, inventée ou oubliée, ou scène qui n’avance pas.\n5. Rédige un rapport court, en texte simple :\n   - les écarts constatés, chacun situé par un court extrait de la réponse ;\n   - ce qui était établi à la place ;\n   - ce qu’il faut vérifier en réécrivant la réponse, sous forme de méthode.\n\nLimites : n’écris pas la nouvelle réponse, ne propose ni réplique ni passage à reprendre, ne juge pas la joueuse. Renvoie uniquement le rapport, sans introduction ni conclusion.",
    variables: [],
    requirements: [],
  },
  {
    id: "reportRegenerate",
    group: "signalements",
    title: "Régénération après un signalement",
    placement: "volatile",
    description: "Ajoutée en fin de prompt (jamais dans la conversation) quand la réponse signalée est régénérée. Le rapport du signalement suit cette consigne.",
    defaultText: "La réponse précédente a été signalée par la joueuse ; le rapport du signalement suit. Écris une nouvelle réponse à sa place.\n\nMéthode :\n1. Lis le rapport et repère chaque écart relevé.\n2. Repars de ce qui était établi dans les tours précédents et dans les informations de la partie.\n3. Vérifie chaque point avant de l’écrire : il doit être cohérent avec ce qui précède, et ne rien ajouter qui n’ait pas de source.\n4. Fais avancer la scène à partir de l’enjeu déjà en place, sans le déplacer sans raison.\n5. Garde ce qui n’était pas en cause dans la réponse signalée.\n\nN’annonce pas la correction et ne commente pas le signalement : écris seulement la réponse.",
    variables: [],
    requirements: [],
  },
  {
    id: "reportReminder",
    group: "signalements",
    title: "Rappel des signalements précédents",
    placement: "volatile",
    description: "Ajouté en fin de prompt des tours de roleplay suivants, avec un résumé court des derniers rapports de signalement. Absent tant qu’aucun rapport n’existe.",
    defaultText: "Signalements précédents de la joueuse (du plus récent au plus ancien). Avant de répondre, vérifie que ta réponse ne refait pas ces écarts :\n{rapports}",
    variables: [{ name: "rapports", description: "résumé des derniers rapports", required: true }],
    requirements: [],
  },
  {
    id: "historyWindow",
    group: "longueur",
    title: "Historique raccourci",
    placement: "volatile",
    description: "Ajouté en fin de prompt quand seuls les derniers messages sont transmis.",
    defaultText: "",
    variables: [{ name: "messages", description: "nombre de messages transmis", required: false }],
    requirements: [],
  },
  {
    id: "clock",
    group: "temps",
    title: "Horloge (temps in-game)",
    placement: "stable",
    description: "Règle des marqueurs de temps [TEMPS:…], lus par l’application pour avancer l’horloge.",
    defaultText: "### Marqueur de temps lu par l’interface\nPour faire avancer l’horloge, une ligne seule en début de réponse : [TEMPS:+Nmin], [TEMPS:+Xh], [TEMPS:+Xh30], [TEMPS:+Nj] ou [TEMPS:=AAAA-MM-JJ HH:MM].",
    variables: [],
    requirements: [],
  },
  {
    id: "worldState",
    group: "temps",
    title: "État du monde",
    placement: "volatile",
    description: "En fin de prompt : date et heure, besoins, objets, objectif (calculés par l’application).",
    defaultText: "### État de la scène\n{etat}",
    variables: [{ name: "etat", description: "lignes d’état calculées par l’application", required: true }],
    requirements: [],
  },
  {
    id: "scenePlaceLine",
    group: "scene",
    title: "État du monde — lieu de la scène",
    placement: "volatile",
    description: "Ligne de l’état du monde quand le lieu de la scène est connu (commande /lieu, ou balise de l’IA).",
    defaultText: "Lieu actuel : {lieu}.",
    variables: [{ name: "lieu", description: "lieu suivi par l’application", required: true }],
    requirements: [],
  },
  {
    id: "scenePresentLine",
    group: "scene",
    title: "État du monde — personnages présents",
    placement: "volatile",
    description: "Ligne de l’état du monde quand les présents sont connus (commandes /entre et /sort, ou balises de l’IA).",
    defaultText: "Personnages présents : {presents}.",
    variables: [{ name: "presents", description: "noms des personnages présents, suivis par l’application", required: true }],
    requirements: [],
  },
  {
    id: "sceneCommandTags",
    group: "scene",
    title: "Commandes de scène de l’IA (initiative)",
    placement: "stable",
    description: "Quand et comment l’IA signale un changement d’état par une commande [/commande arguments], exécutée par l’application (indicateur + Annuler). La liste suit les modules actifs.",
    defaultText: "### Commandes de scène lues par l’interface\nFormat : une ligne seule [/commande arguments], retirée de l’affichage.\nCommandes disponibles :\n{commandes}",
    variables: [{ name: "commandes", description: "commandes disponibles (selon les modules actifs), une par ligne", required: true }],
    requirements: [],
  },
  {
    id: "dilemmaRule",
    group: "dilemmes",
    title: "Dilemmes décisifs",
    placement: "stable",
    description: "Quand et comment proposer un dilemme [CHOIX: …], lu par l’application pour afficher les boutons.",
    defaultText: "### Dilemme lu par l’interface\nFormat : une ligne seule [CHOIX: question | option 1 | option 2 | …] (2 à 5 options), affichée en boutons.\nUn message qui commence par « ➤ Choix : » contient l’option choisie.",
    variables: [],
    requirements: [],
  },
  {
    id: "dilemmaChoices",
    group: "dilemmes",
    title: "Choix déjà faits",
    placement: "volatile",
    description: "En fin de prompt : les 5 derniers choix de la joueuse. La 1re ligne sert de titre ; elle est utilisée seule quand il n’y a que le choix du tour.",
    defaultText: "### Choix précédents\n{liste}",
    variables: [{ name: "liste", description: "liste des choix déjà faits, un par ligne", required: true }],
    requirements: [],
  },
  {
    id: "dilemmaCurrent",
    group: "dilemmes",
    title: "Choix du tour",
    placement: "volatile",
    description: "Quand le message de la joueuse est une option de dilemme.",
    defaultText: "Choix actuel{dilemme} : {choix}.",
    variables: [{ name: "choix", description: "option choisie", required: true }, { name: "dilemme", description: "« (dilemme « question ») » ou vide si la question est inconnue", required: false }],
    requirements: [],
  },
  {
    id: "objectives",
    group: "dilemmes",
    title: "Objectifs et fins de partie",
    placement: "stable",
    description: "Quand la partie a des objectifs : conditions de victoire et de défaite, marqueurs [FIN:…] lus par l’application.",
    defaultText: "### Objectifs\n{objectifs}\nMarqueurs de fin lus par l’interface : une ligne seule [FIN:GAGNÉ] ou [FIN:PERDU].",
    variables: [{ name: "objectifs", description: "objectifs saisis pour la partie", required: true }],
    requirements: [],
  },
  {
    id: "rulesPriority",
    group: "cadre",
    title: "Règles du roleplay de la partie",
    placement: "stable",
    description: "Encadre les « Règles » saisies pour la partie (priorité absolue).",
    defaultText: "### Règles du roleplay\n{regles}",
    variables: [{ name: "regles", description: "règles saisies pour la partie", required: true }],
    requirements: [],
  },
  {
    id: "sceneRecall",
    group: "scene",
    title: "Rappel de scène",
    placement: "volatile",
    description: "En fin de prompt : situation en cours puis règle de cohérence.",
    defaultText: "### Scène en cours\n{situation}",
    variables: [{ name: "situation", description: "ligne « Scène en cours » ou « Situation de départ » ci-dessous", required: true }],
    requirements: [],
  },
  {
    id: "sceneLine",
    group: "scene",
    title: "Scène en cours (saisie)",
    placement: "volatile",
    description: "Quand le champ « Scène en cours » de la partie est rempli.",
    defaultText: "{scene}",
    variables: [{ name: "scene", description: "texte du champ Scène en cours (700 car. max)", required: true }],
    requirements: [],
  },
  {
    id: "introLine",
    group: "scene",
    title: "Situation de départ (fin de l’intro)",
    placement: "volatile",
    description: "Sans scène saisie, pendant les 8 premiers messages.",
    defaultText: "",
    variables: [{ name: "intro", description: "fin de l’introduction (900 car. max)", required: true }],
    requirements: [],
  },
  {
    id: "knowledge",
    group: "scene",
    title: "Cohérence des connaissances",
    placement: "volatile",
    description: "Sous le rappel de scène.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "narrationReminder",
    group: "personnages",
    title: "Rappel de narration",
    placement: "volatile",
    description: "En fin de prompt, à chaque tour.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "guardIntro",
    group: "personnages",
    title: "Fiche condensée — introduction",
    placement: "volatile",
    description: "Introduit la fiche condensée des personnages présents.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "playerConventions",
    group: "format",
    title: "Conventions d’écriture de la joueuse",
    placement: "stable",
    description: "Comment lire la mise en forme des messages de la joueuse : astérisques, guillemets, reste.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "formatReminder",
    group: "format",
    title: "Format (rappel de fin)",
    placement: "volatile",
    description: "Rappel court du format des marqueurs, placé en fin de prompt, juste avant le rappel de langue.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "guardLanguage",
    group: "personnages",
    title: "Fiche condensée — langue parlée",
    placement: "volatile",
    description: "Pour chaque personnage présent dont la fiche indique une langue parlée.",
    defaultText: "",
    variables: [{ name: "langue_parlee", description: "champ « Langue parlée » de la fiche", required: true }],
    requirements: [],
  },
  {
    id: "guardSamples",
    group: "personnages",
    title: "Fiche condensée — ton de voix",
    placement: "volatile",
    description: "Pour chaque personnage présent dont la fiche a des répliques modèles.",
    defaultText: "",
    variables: [{ name: "repliques", description: "répliques modèles de la fiche, entre guillemets", required: true }],
    requirements: [],
  },
  {
    id: "rewrite",
    group: "repetition",
    title: "Réécriture anti-répétition",
    placement: "rewrite",
    description: "Ajoutée à la réécriture automatique quand la réponse répète ou contient un cliché de la liste noire.",
    defaultText: "",
    variables: [{ name: "raison", description: "pourquoi (répétition, clichés ou les deux), écrit par l’application", required: false }],
    requirements: [],
  },
  {
    id: "fieldsPriority",
    group: "cadre",
    title: "Priorité des champs de la joueuse",
    placement: "stable",
    description: "Toujours envoyée, juste après les Règles du roleplay : tes champs et la scène établie passent avant les consignes générales ; capacités de la fiche seulement ; jamais l’état du persona ; transitions psychologiques cohérentes.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "writingGuides",
    group: "cadre",
    title: "En-tête des guides d’écriture",
    placement: "stable",
    description: "Au-dessus de tes guides d’écriture importés.",
    defaultText: "### Guides d’écriture",
    variables: [],
    requirements: [],
  },
  {
    id: "styleEquilibre",
    group: "styles",
    title: "Style « Équilibré »",
    placement: "stable",
    description: "Consigne du style de narration « Équilibré » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "styleIntrigue",
    group: "styles",
    title: "Style « Intrigue soutenue »",
    placement: "stable",
    description: "Consigne du style de narration « Intrigue soutenue » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "styleEmotionnel",
    group: "styles",
    title: "Style « Émotionnel & piquant »",
    placement: "stable",
    description: "Consigne du style de narration « Émotionnel & piquant » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "styleImmersif",
    group: "styles",
    title: "Style « Immersif & détaillé »",
    placement: "stable",
    description: "Consigne du style de narration « Immersif & détaillé » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "styleSlowburn",
    group: "styles",
    title: "Style « Slow-burn social »",
    placement: "stable",
    description: "Consigne du style de narration « Slow-burn social » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "styleRealiste",
    group: "styles",
    title: "Style « Cohérent & réaliste »",
    placement: "stable",
    description: "Consigne du style de narration « Cohérent & réaliste » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "rewriteWhyRepeat",
    group: "repetition",
    title: "Réécriture — raison : répétition",
    placement: "rewrite",
    description: "Texte de {raison} quand la réponse reprenait ses propres formulations.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "rewriteWhyBanned",
    group: "repetition",
    title: "Réécriture — raison : clichés",
    placement: "rewrite",
    description: "Texte de {raison} quand la réponse contenait des clichés de la liste noire.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "rewriteWhyBoth",
    group: "repetition",
    title: "Réécriture — raison : les deux",
    placement: "rewrite",
    description: "Texte de {raison} quand la réponse cumulait répétitions et clichés.",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "memoryOverflow",
    group: "modules",
    title: "Mémoire — entrées non détaillées",
    placement: "stable",
    description: "Quand une section de la mémoire dépasse la limite détaillée : les autres entrées sont nommées au lieu d’être coupées sans rien dire.",
    defaultText: "Aussi dans « {section} » : {noms}.",
    variables: [{ name: "section", description: "nom de la section", required: true }, { name: "noms", description: "noms des entrées non détaillées", required: true }],
    requirements: [],
  },
  {
    id: "scenePlaceInfo",
    group: "scene",
    title: "État du monde — fiche du lieu actuel",
    placement: "volatile",
    description: "Sous le lieu actuel, quand une fiche de la mémoire (Map) lui correspond : son résumé.",
    defaultText: "À propos de ce lieu : {infos}",
    variables: [{ name: "infos", description: "résumé de la fiche du lieu", required: true }, { name: "lieu", description: "nom du lieu", required: false }],
    requirements: [],
  },
  {
    id: "memoryHeader",
    group: "modules",
    title: "En-tête de la mémoire de partie",
    placement: "stable",
    description: "Au-dessus de la mémoire de partie (persona, personnages, liens, lieux, factions).",
    defaultText: "### Mémoire de partie",
    variables: [],
    requirements: [],
  },
  {
    id: "featuresHeader",
    group: "modules",
    title: "En-tête des modules gameplay",
    placement: "stable",
    description: "Au-dessus des modules actifs (inventaire, compétences, album, messages, besoins).",
    defaultText: "### Modules actifs",
    variables: [],
    requirements: [],
  },
  {
    id: "needsRule",
    group: "modules",
    title: "Besoins — consigne",
    placement: "stable",
    description: "Sous la liste des besoins du persona (module Besoins).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "needsVolatileNote",
    group: "modules",
    title: "Besoins — renvoi vers l’état de scène",
    placement: "stable",
    description: "Quand les valeurs des besoins sont envoyées en fin de prompt (état de la scène).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "inventoryRule",
    group: "modules",
    title: "Inventaire — consigne",
    placement: "stable",
    description: "Sous l’inventaire du persona (module Inventaire).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "skillsRules",
    group: "modules",
    title: "Compétences — consignes",
    placement: "stable",
    description: "Sous les compétences du persona (module Compétences).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "messagesRule",
    group: "modules",
    title: "Messages — consigne",
    placement: "stable",
    description: "À la fin du module Messages (SMS du téléphone du persona).",
    defaultText: "",
    variables: [],
    requirements: [],
  },
  {
    id: "knowledgeHeader",
    group: "modules",
    title: "En-tête des connaissances du monde",
    placement: "stable",
    description: "Au-dessus des notes 123Écriture liées à la simulation.",
    defaultText: "### Connaissances du monde",
    variables: [],
    requirements: [],
  },
  {
    id: "memoryExtractIntro",
    group: "memoire",
    title: "Mémoire auto — rôle et format",
    placement: "memory",
    description: "Début du prompt de la mémoire automatique ; le schéma JSON qui suit est technique (non modifiable).",
    defaultText: "Tu es un extracteur de mémoire pour un roleplay.\nTu renvoies UNIQUEMENT un JSON valide (pas de markdown hors éventuel fence), schéma:",
    variables: [],
    requirements: [{ pattern: /JSON/, label: "JSON" }],
    technicalFallback: "Réponds UNIQUEMENT par un objet JSON valide conforme au schéma ci-dessous.",
  },
  {
    id: "memoryExtractRules",
    group: "memoire",
    title: "Mémoire auto — règles d’extraction",
    placement: "memory",
    description: "Après le schéma JSON : ce que la mémoire automatique doit retenir et comment.",
    defaultText: "Règles STRICTES:\n- Pas de doublons de personnages (un nom = une entrée ; fusionne les alias).\n- Faits vérifiables dans le worldbuilding / l'historique seulement — pas d'invention.\n- Summaries courtes (1–3 phrases).\n- \"persona\" = faits APPRIS en RP sur le persona joueur, STRICTEMENT différents de ce qui est déjà dans le persona de base. N'y mets PAS de simple reformulation du persona de base.\n- \"characters\" = PNJ seulement (jamais le persona joueur).\n- characterCategory : principal = PNJ central (un seul), secondaires = récurrents, enjeux = liés aux enjeux de l'intrigue, anecdotiques = de passage. Garde la catégorie actuelle si rien ne change.\n- Pour chaque personnage, renseigne si possible : age, physique, personality, extraInfo, nationality (nationalité et origines). N'écris pas d'emplacement pour un personnage.\n- status d'un personnage : passe-le à « mort » seulement quand sa mort est établie dans le récit ; garde le statut actuel sinon. Ne le repasse jamais à « vivant », sauf si le récit raconte explicitement sa résurrection : dans ce cas seulement, mets status à « vivant » et resurrection à true.\n- linkSubsection:\n  - objets = objets clés (owner=propriétaire, name=nom article, summary=description, origin=origine)\n  - rapports = liens relationnels (interlocutors, dynamics, attitude, attachmentLevel)\n    attachmentLevel = entier de -10 (hostile) à +10 (très attaché), 0 = neutre. Fais-le évoluer PROGRESSIVEMENT (±1 à ±3 max) selon les interactions récentes ; garde la valeur actuelle si rien ne change.\n  - evenements = évènements marquants (participants, summary=description, time, location)\n  - accords = accords et tâches (proposedBy, participants, summary=description, completed true/false)\n- factions seulement si elles existent vraiment ; kind = populations (peuples, espèces, groupes sociaux), institutions (État, école, église, entreprise…), teams (bandes, équipes, guildes), lignees (familles, dynasties, clans).\n- places (Map) seulement s'ils apparaissent vraiment ; kind OBLIGATOIRE, choisis le plus précis : pays (pays, royaume, nation, continent, planète), villes (ville, village, cité, capitale), zones (quartier, district, région, province, forêt, désert…) ou lieux (bâtiment, pièce, endroit précis). Ne mets pas tout en lieux : une ville est « villes », un pays est « pays ». Garde le type actuel d'un lieu existant si rien ne change.\n- \"inventory\" : UNIQUEMENT les objets que le persona JOUEUR porte actuellement sur lui (équipés / dans les poches / en main). carriedByPersona doit être true. Sinon tableau vide.\n- \"contactMessages\" : messages envoyés AU persona par des contacts listés (seulement si narrativement pertinent maintenant). from = nom exact du contact. Tableau vide si aucun.\n- \"inventoryRemoved\" : objets de l'INVENTAIRE ACTUEL qui ont quitté le persona dans l'historique récent (perdu, donné, consommé, volé). Nom EXACT de l'inventaire. Vide sinon.\n- Un papier/carte portant un numéro donné au persona = objet d'inventaire (ex. \"Papier avec numéro de X\", description contenant le numéro).\n- \"discoveredNumbers\" : numéros au format xxx-xxx (3 chiffres, tiret, 3 chiffres) qu'un personnage donne AU persona (oralement → chat, ou sur papier → paper), avec le nom du personnage. Vide sinon.\n- \"personaNumberGivenTo\" : noms des personnages à qui le JOUEUR vient de donner SON numéro (numéro du persona fourni). Vide sinon.\n- \"unknownMessages\" : messages SMS reçus d'un numéro non enregistré. Cas 1 : un personnage de la liste \"ONT LE NUMÉRO DU PERSONA\" écrit enfin (pas forcément tout de suite — seulement quand c'est naturel ; senderName = son nom). Cas 2 (TRÈS RARE, seulement si l'histoire s'y prête : mystère, danger) : un numéro étrange/suspect écrit (suspicious=true, senderName vide ou identité cachée). Vide la plupart du temps.\n- \"skillXp\" : compétences que le PERSONA JOUEUR vient d'exercer par ses choix/actions dans l'historique RÉCENT (pas les PNJ). xp = 5 à 40 selon l'intensité/réussite (progression douce, jamais de saut). Réutilise le nom EXACT d'une compétence existante si c'est la même. \"notion\" = notion apprise concrète (courte), utile si l'action marque un vrai apprentissage. Vide si aucune.\n- \"lifeStages\" : étapes MAJEURES de la vie du persona qui viennent d'arriver et auront un impact durable (ex. \"A appris à faire du vélo\", \"A trouvé un travail\", \"A déménagé\"). Rare. N'en répète pas une existante. Vide sinon.\n- \"needDeltas\" : SEULEMENT si le module Besoins est actif. Objet {\"hunger\",\"energy\",\"hygiene\",\"social\",\"fun\",\"mood\"} : variation (entier −60…+60) due aux ACTIONS RÉCENTES du persona (manger → hunger +, dormir → energy +, se laver → hygiene +, discuter → social +, se divertir → fun +, évènement heureux/triste → mood ±). Omets les besoins inchangés. {} sinon. (La baisse liée au temps qui passe est calculée à part : ne la compte pas.)\n- Priorise les cibles [[wikilink]] mentionnées dans l'historique récent.\n- Réponds en français.",
    variables: [],
    requirements: [],
  },
  {
    id: "memoryRetryNote",
    group: "memoire",
    title: "Mémoire auto — relance stricte",
    placement: "memory",
    description: "Ajoutée quand la première réponse n’était pas un JSON lisible.",
    defaultText: "IMPORTANT : renvoie UNIQUEMENT un objet JSON valide et complet (pas de ```, pas de texte avant/après, pas de commentaires). Sois concis : résumés courts, omets les champs vides.",
    variables: [],
    requirements: [{ pattern: /JSON/, label: "JSON" }],
    technicalFallback: "Renvoie UNIQUEMENT un objet JSON valide.",
  },
  {
    id: "memoryInitialTask",
    group: "memoire",
    title: "Mémoire auto — première génération",
    placement: "memory",
    description: "Consigne de la première génération de la mémoire.",
    defaultText: "Génère la mémoire INITIALE de cette simulation à partir du worldbuilding et de l’historique.",
    variables: [],
    requirements: [],
  },
  {
    id: "memoryRefreshTask",
    group: "memoire",
    title: "Mémoire auto — mise à jour",
    placement: "memory",
    description: "Consigne des mises à jour suivantes.",
    defaultText: "METS À JOUR la mémoire : ajoute/affine uniquement les faits nouveaux de l’historique récent. Ne réinvente pas.",
    variables: [],
    requirements: [],
  },
  {
    id: "memoryInventoryNote",
    group: "memoire",
    title: "Mémoire auto — inventaire",
    placement: "memory",
    description: "Sous l’inventaire actuel envoyé à la mémoire automatique.",
    defaultText: "N’ajoute que ce que le persona porte SUR LUI maintenant.",
    variables: [],
    requirements: [],
  },
  {
    id: "summarySystem",
    group: "memoire",
    title: "Résumé de fin — rôle",
    placement: "memory",
    description: "Prompt système du résumé écrit à la fin d’une partie (« Explorer la suite »).",
    defaultText: "Tu résumes une partie de roleplay terminée pour en préparer la suite. Réponds en français, en prose, 150 à 250 mots, sans titre ni liste.",
    variables: [],
    requirements: [],
  },
  {
    id: "summaryInstruction",
    group: "memoire",
    title: "Résumé de fin — consigne",
    placement: "memory",
    description: "Dernière ligne de la demande de résumé, après l’historique.",
    defaultText: "Écris : ce qui s’est passé (faits clés, relations, lieux), l’état du persona à la fin, et les fils ouverts qui peuvent nourrir la suite.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatCapabilitiesHeader",
    group: "chat",
    title: "Capacités — titre",
    placement: "chat",
    description: "Au-dessus de la liste des capacités réelles de l’agent.",
    defaultText: "## CE QUE TU PEUX FAIRE (capacités réelles — ne promets rien d'autre)",
    variables: [],
    requirements: [],
  },
  {
    id: "chatToolsProtocol",
    group: "chat",
    title: "Protocole des outils",
    placement: "chat",
    description: "Quand au moins un outil [OUTIL:…] est actif. Le marqueur est lu par l’application.",
    defaultText: "### PROTOCOLE DES OUTILS (très important)\n\nPour exécuter une action réelle, écris dans ta réponse un marqueur EXACT de cette forme, sur sa propre ligne :\n[OUTIL:nom_outil:{\"parametre\":\"valeur\"}]\n\nL'application exécute le marqueur PUIS t'envoie un message « [RÉSULTATS D'OUTILS — …] ». Tu continues alors ta réponse en te servant de ces résultats.\n- Le contenu entre [OUTIL: et ] doit être du JSON VALIDE : échappe les guillemets et les retours à la ligne (\\n) dans les chaînes.\n- Écris d'abord une phrase courte annonçant l'action, puis le(s) marqueur(s) en fin de réponse. N'écris JAMAIS un marqueur dans un bloc de code.\n- Tu peux mettre plusieurs marqueurs dans une même réponse pour plusieurs actions indépendantes.\n- Pour modifier un fichier : ecrire_fichier REMPLACE tout le contenu du fichier par « contenu » — renvoie donc le fichier COMPLET, pas seulement un extrait.\n- Ne réinvente jamais un résultat d'outil : attends le message [RÉSULTATS D'OUTILS].\n- Après 3 tours d'outils consécutifs, conclus avec ce que tu sais.",
    variables: [],
    requirements: [{ pattern: /\[OUTIL:/, label: "[OUTIL:…]" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : pour exécuter une action, écris sur sa propre ligne un marqueur [OUTIL:nom_outil:{\"parametre\":\"valeur\"}] (JSON valide) ; l’application t’enverra les résultats.",
  },
  {
    id: "chatQuestionnaireProtocol",
    group: "chat",
    title: "Protocole du questionnaire",
    placement: "chat",
    description: "Questions à choix : le marqueur [QUESTIONNAIRE:…] est lu par l’application.",
    defaultText: "### PROTOCOLE DU QUESTIONNAIRE (questions à choix)\n\nSi tu as besoin de PLUSIEURS précisions avant de répondre, écris un marqueur EXACT de cette forme, en toute fin de réponse :\n[QUESTIONNAIRE:{\"titre\":\"Titre court\",\"questions\":[{\"question\":\"Ta question ?\",\"options\":[\"Choix A\",\"Choix B\",\"Choix C\"]},{\"question\":\"Autre précision ?\",\"libre\":true}]}]\n\nRègles :\n- 1 à 4 questions maximum. Chaque question a soit « options » (2 à 4 choix courts), soit « libre\":true » (champ texte), ou les deux.\n- Écris AVANT le marqueur une phrase courte expliquant pourquoi tu poses ces questions. Le marqueur doit être du JSON VALIDE (échappe les guillemets, pas de retour à la ligne dans le JSON).\n- L'utilisateur répondra via un message « [RÉPONSES AU QUESTIONNAIRE] » listant ses choix : poursuis ta réponse à partir de ces réponses.\n- N'utilise PAS le questionnaire pour une seule question triviale : pose-la directement.",
    variables: [],
    requirements: [{ pattern: /\[QUESTIONNAIRE:/, label: "[QUESTIONNAIRE:…]" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : pour poser plusieurs questions à choix, écris en fin de réponse [QUESTIONNAIRE:{\"titre\":\"…\",\"questions\":[{\"question\":\"…\",\"options\":[\"…\",\"…\"]}]}] (JSON valide).",
  },
  {
    id: "chatFilesNotProvided",
    group: "chat",
    title: "Fichiers sans contenu fourni",
    placement: "chat",
    description: "Sous la liste des fichiers dont le contenu dépasse le budget.",
    defaultText: "(Ne prétends pas connaître leur contenu — dis seulement qu'ils existent dans la base.)",
    variables: [],
    requirements: [],
  },
  {
    id: "chatTaskCheckRule",
    group: "chat",
    title: "Check-list — quand cocher",
    placement: "chat",
    description: "Sous les tâches du workspace (contexte).",
    defaultText: "Coche une tâche uniquement si tu viens réellement de l'accomplir dans cet échange.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatTasksMarkerRule",
    group: "chat",
    title: "Check-list — marqueur [x:…]",
    placement: "chat",
    description: "Sous la check-list envoyée avec ton message ; {exemple} est le marqueur de la première tâche.",
    defaultText: "Si tu viens réellement d'accomplir l'une de ces tâches durant cet échange, ajoute EXACTEMENT son marqueur (ex. {exemple}) sur une ligne séparée à la toute fin de ta réponse. Ne l'ajoute jamais si la tâche n'est pas faite, et n'invente pas d'autre format.",
    variables: [{ name: "exemple", description: "marqueur [x:…] de la première tâche", required: true }],
    requirements: [],
  },
  {
    id: "chatDueTasksIntro",
    group: "chat",
    title: "Tâches dues — introduction",
    placement: "chat",
    description: "Sous « TÂCHES À FAIRE ».",
    defaultText: "Les tâches suivantes sont dues et doivent être exécutées dans cette session:",
    variables: [],
    requirements: [],
  },
  {
    id: "chatAgentsIntro",
    group: "chat",
    title: "Agents actifs — introduction",
    placement: "chat",
    description: "Sous « AGENTS IA ACTIFS ».",
    defaultText: "Les agents suivants sont actifs et doivent être sollicités selon la complexité des tâches:",
    variables: [],
    requirements: [],
  },
  {
    id: "chatTruncatedNote",
    group: "chat",
    title: "Historique tronqué",
    placement: "chat",
    description: "Quand les plus anciens messages ne sont plus envoyés (au-delà de 12).",
    defaultText: "[CONTEXTE TRONQUÉ : {messages} message(s) plus ancien(s) de cette conversation ne te sont plus transmis — ne prétends pas t'en souvenir.]",
    variables: [{ name: "messages", description: "nombre de messages non transmis", required: false }],
    requirements: [],
  },
  {
    id: "chatModeQuick",
    group: "chat",
    title: "Mode de réponse « Rapide »",
    placement: "chat",
    description: "Ajouté quand le mode Rapide est choisi.",
    defaultText: "[MODE: RAPIDE] Réponse courte et directe.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatModeDeep",
    group: "chat",
    title: "Mode de réponse « Réfléchie »",
    placement: "chat",
    description: "Ajouté quand le mode Réfléchie est choisi.",
    defaultText: "[MODE: RÉFLÉCHIE] Analyse approfondie, raisonnement visible.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangFr",
    group: "chat",
    title: "Langue de réponse — français",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le français.",
    defaultText: "IMPORTANT: Réponds TOUJOURS en français, quelle que soit la langue de la question.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangEn",
    group: "chat",
    title: "Langue de réponse — anglais",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le anglais.",
    defaultText: "IMPORTANT: ALWAYS respond in English, regardless of the language of the question.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangEs",
    group: "chat",
    title: "Langue de réponse — espagnol",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le espagnol.",
    defaultText: "IMPORTANTE: Responde SIEMPRE en español, independientemente del idioma de la pregunta.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangDe",
    group: "chat",
    title: "Langue de réponse — allemand",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le allemand.",
    defaultText: "WICHTIG: Antworte IMMER auf Deutsch, unabhängig von der Sprache der Frage.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangIt",
    group: "chat",
    title: "Langue de réponse — italien",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le italien.",
    defaultText: "IMPORTANTE: Rispondi SEMPRE in italiano, indipendentemente dalla lingua della domanda.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangPt",
    group: "chat",
    title: "Langue de réponse — portugais",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le portugais.",
    defaultText: "IMPORTANTE: Responda SEMPRE em português, independentemente do idioma da pergunta.",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangZh",
    group: "chat",
    title: "Langue de réponse — chinois",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le chinois.",
    defaultText: "重要：无论问题用何种语言，请始终用中文回答。",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangJa",
    group: "chat",
    title: "Langue de réponse — japonais",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le japonais.",
    defaultText: "重要：質問の言語に関係なく、常に日本語で回答してください。",
    variables: [],
    requirements: [],
  },
  {
    id: "chatLangAr",
    group: "chat",
    title: "Langue de réponse — arabe",
    placement: "chat",
    description: "En tête du prompt du chat quand la langue de l’interface est le arabe.",
    defaultText: "مهم: أجب دائماً باللغة العربية، بغض النظر عن لغة السؤال.",
    variables: [],
    requirements: [],
  },
  {
    id: "localTruncatedNote",
    group: "chat",
    title: "IA locale — contexte raccourci",
    placement: "chat",
    description: "Quand le prompt dépasse le contexte du modèle local.",
    defaultText: "[… contexte du workspace tronqué : le modèle local ne peut pas tout lire d’un coup.]",
    variables: [],
    requirements: [],
  },
];

const BY_ID = new Map<RoleplayRuleId, RoleplayRuleDef>(ROLEPLAY_RULES.map((r) => [r.id, r]));

export function getRuleDef(id: RoleplayRuleId): RoleplayRuleDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error('Règle de roleplay inconnue : ' + id);
  return def;
}

export function isRoleplayRuleId(v: unknown): v is RoleplayRuleId {
  return typeof v === 'string' && BY_ID.has(v as RoleplayRuleId);
}

/** Surcharges de la joueuse : uniquement les blocs modifiés. */
export type RuleOverrides = Partial<Record<RoleplayRuleId, string>>;

/** Longueur maximale d'une surcharge, en caractères. */
export const RULE_OVERRIDE_MAX = 8000;

const PLACEHOLDER_RE = /\{([a-z_]+)\}/g;

/** Balises {variable} présentes dans un texte. */
export function placeholdersIn(text: string): string[] {
  return [...new Set([...String(text ?? '').matchAll(PLACEHOLDER_RE)].map((m) => m[1]))];
}

/** Texte identique au défaut à des espaces de fin près : ce n'est pas une surcharge. */
function sameAsDefault(id: RoleplayRuleId, text: string): boolean {
  return text.replace(/\s+$/, '') === getRuleDef(id).defaultText.replace(/\s+$/, '');
}

/**
 * Lecture / migration : garde seulement les blocs connus, du texte non vide,
 * différent du défaut, dans la limite de longueur. Le reste retombe sur le défaut.
 */
export function normalizeRuleOverrides(raw: unknown): RuleOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: RuleOverrides = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isRoleplayRuleId(k) || typeof v !== 'string') continue;
    const text = v.replace(/\r\n/g, '\n').slice(0, RULE_OVERRIDE_MAX);
    if (!text.trim() || sameAsDefault(k, text)) continue;
    out[k] = text;
  }
  return out;
}

export interface RuleValidation {
  /** Bloquant : la surcharge ne peut pas être enregistrée */
  errors: string[];
  /** Informatif : l'application complétera ou le prompt perdra une information */
  warnings: string[];
}

export function validateRuleOverride(id: RoleplayRuleId, text: string): RuleValidation {
  const def = getRuleDef(id);
  const errors: string[] = [];
  const warnings: string[] = [];
  const t = String(text ?? '');
  if (!t.trim()) {
    if (!def.defaultText.trim()) return { errors, warnings };
    errors.push('Texte vide : utilise « Réinitialiser » pour revenir au texte par défaut.');
  }
  if (t.length > RULE_OVERRIDE_MAX) errors.push('Trop long : ' + RULE_OVERRIDE_MAX + ' caractères au maximum.');
  const known = new Set(def.variables.map((v) => v.name));
  const unknown = placeholdersIn(t).filter((p) => !known.has(p));
  if (unknown.length) {
    errors.push('Balise inconnue pour ce bloc : ' + unknown.map((u) => '{' + u + '}').join(', ')
      + (known.size ? ' (disponibles : ' + [...known].map((k) => '{' + k + '}').join(', ') + ')' : ' (ce bloc n’a pas de balise)') + '.');
  }
  const used = new Set(placeholdersIn(t));
  for (const v of def.variables) {
    if (v.required && !used.has(v.name)) warnings.push('{' + v.name + '} manque : l’application l’ajoutera à la fin du bloc.');
  }
  const missing = def.requirements.filter((r) => !r.pattern.test(t));
  if (missing.length && def.technicalFallback) {
    warnings.push('Partie technique absente (' + missing.map((m) => m.label).join(', ') + ') : l’application ajoutera sa consigne de format pour ne pas casser l’affichage.');
  }
  return { errors, warnings };
}

export type RuleVars = Record<string, string | number>;

/** Rend un bloc : la fonction reçoit l'identifiant du bloc et ses variables. */
export type RuleRender = (id: RoleplayRuleId, vars?: RuleVars) => string;

function substitute(template: string, vars: RuleVars): string {
  return template.replace(PLACEHOLDER_RE, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole);
}

/** Texte final d'un bloc surchargé (avant substitution) : complété si besoin. */
export function completeOverride(id: RoleplayRuleId, text: string): string {
  const def = getRuleDef(id);
  let out = text;
  const used = new Set(placeholdersIn(out));
  for (const v of def.variables) {
    if (v.required && !used.has(v.name)) out += '\n{' + v.name + '}';
  }
  if (def.technicalFallback && def.requirements.some((r) => !r.pattern.test(out))) {
    out += '\n' + def.technicalFallback;
  }
  return out;
}

/**
 * Fabrique le rendu des blocs avec les surcharges de la joueuse. Une surcharge
 * invalide (balise inconnue, vide…) est ignorée : le défaut s'applique.
 */
export function createRuleRenderer(overrides?: unknown): RuleRender {
  const ov = normalizeRuleOverrides(overrides);
  const resolved = new Map<RoleplayRuleId, string>();
  for (const [id, text] of Object.entries(ov) as [RoleplayRuleId, string][]) {
    if (validateRuleOverride(id, text).errors.length === 0) resolved.set(id, completeOverride(id, text));
  }
  return (id, vars = {}) => substitute(resolved.get(id) ?? getRuleDef(id).defaultText, vars);
}

/** Rendu sans surcharge (textes du code). */
export const defaultRules: RuleRender = createRuleRenderer();

/** Ids des blocs effectivement surchargés (pour l'affichage). */
export function overriddenRuleIds(overrides?: unknown): RoleplayRuleId[] {
  return Object.keys(normalizeRuleOverrides(overrides)) as RoleplayRuleId[];
}
