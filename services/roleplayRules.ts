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
  | "language"
  | "languageReminder"
  | "languageSystemNote"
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
  | "guardNotThis"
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
  | "localTruncatedNote";
export type RoleplayRuleGroup = 'cadre' | 'format' | 'narration' | 'ton' | 'langue' | 'longueur' | 'temps' | 'dilemmes' | 'scene' | 'personnages' | 'repetition' | 'styles' | 'modules' | 'memoire' | 'chat';

export const RULE_GROUPS: { id: RoleplayRuleGroup; label: string }[] = [
  { id: 'cadre', label: 'Cadre' },
  { id: 'format', label: 'Format technique' },
  { id: 'narration', label: 'Narration et techniques d’écriture' },
  { id: 'ton', label: 'Ton et tension' },
  { id: 'langue', label: 'Langue' },
  { id: 'longueur', label: 'Longueur et réponses complètes' },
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
export type RulePlacement = 'stable' | 'volatile' | 'rewrite' | 'system' | 'memory' | 'chat';

export const PLACEMENT_LABELS: Record<RulePlacement, string> = {
  stable: 'Début du prompt (système)',
  volatile: 'Fin du prompt (dernier message)',
  rewrite: 'Relance / réécriture automatique',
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
    defaultText: "## MODE SIMULATION (roleplay)\nTu incarnes le narrateur / les personnages du monde décrit ci-dessous.\nReste immersif, cohérent avec le worldbuilding et le persona joueur.\nContenu mature autorisé si l’utilisateur le demande.\nNe montre JAMAIS ton raisonnement, plan ou « thinking » — uniquement la scène.",
    variables: [],
    requirements: [],
  },
  {
    id: "outputFormat",
    group: "format",
    title: "Format <<<narr>>> / <<<char:Nom>>>",
    placement: "stable",
    description: "Structure imposée aux réponses : l’interface s’en sert pour afficher narration et bulles de personnages.",
    defaultText: "### FORMAT DE SORTIE (OBLIGATOIRE pour l’interface)\nStructure CHAQUE réponse avec ces marqueurs (une ligne chacun) :\n<<<narr>>>\nNarration générale (descriptions, ambiance, actions du monde — PAS le persona joueur qui parle).\n<<<char:NomExactDuPersonnage>>>\nDialogue ou actions / pensées de CE personnage uniquement.\nTu peux enchaîner plusieurs <<<narr>>> et <<<char:…>>> dans le même message.\n- Quand plusieurs personnages parlent, ouvre un NOUVEAU <<<char:…>>> à CHAQUE changement de locuteur (une bulle par réplique), et remets <<<narr>>> pour la narration entre deux.\n- Un bloc <<<char:…>>> ne contient que ce personnage : pas la réplique d’un autre.\nRègles :\n- Utilise le nom exact du PNJ (comme dans le worldbuilding / mémoire).\n- Ne mets PAS le persona joueur dans un <<<char:…>>> (le joueur parle via ses propres messages).\n- Ne renvoie PAS de raisonnement, de plan, ni de « thinking » visible — uniquement la scène.",
    variables: [],
    requirements: [{ pattern: /<<<\s*narr\s*>>>/i, label: "<<<narr>>>" }, { pattern: /<<<\s*char\s*:/i, label: "<<<char:Nom>>>" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : écris la narration après une ligne <<<narr>>> et chaque réplique ou action d’un personnage après une ligne <<<char:NomExactDuPersonnage>>>.",
  },
  {
    id: "narrationCore",
    group: "narration",
    title: "Règles de narration (1 à 4)",
    placement: "stable",
    description: "Titre du bloc de narration et règles 1 à 4 (ne pas reformuler la joueuse, ne pas jouer son persona, faire agir un PNJ, pas de répétition).",
    defaultText: "### RÈGLES DE NARRATION (fixes)\nValables sauf contradiction avec les « Règles du roleplay » ci-dessus, qui priment.\n1. Ne reformule, ne résume et ne recopie JAMAIS le message de la joueuse : pars de ce qu’elle vient de faire et raconte ce qui se passe ENSUITE.\n2. N’écris JAMAIS les pensées, les émotions, les sensations, les gestes, les paroles ni les choix du persona joueur (même une seule réplique, même une réaction de son corps) : tu ne décides pas de son état. Tu ne décris que le monde et les PNJ ; son personnage, c’est elle qui l’écrit. Exception : une option de dilemme qu’elle a choisie (message « ➤ Choix : ») est SON action, décidée par elle ; raconte comment elle s’accomplit et ce qu’elle entraîne, sans rien lui ajouter.\n3. Fais vivre le monde : quand des PNJ sont présents, au moins l’un d’eux réagit de façon concrète (geste, parole, silence), selon sa personnalité et son état du moment tels que la scène les a établis — jamais d’une façon que sa fiche ou la scène rend incohérente.\n4. Ne répète aucune phrase ni tournure déjà utilisée dans tes réponses précédentes : trouve un détail, un geste ou un mot nouveau.",
    variables: [],
    requirements: [],
  },
  {
    id: "ending",
    group: "narration",
    title: "Fin de réponse (règle 5)",
    placement: "stable",
    description: "Comment terminer chaque réponse.",
    defaultText: "5. Termine sur une ouverture qui laisse la main à la joueuse : une question, un geste, un silence, une pensée, une décision en suspens. Jamais sur une conclusion qui ferme la scène.",
    variables: [],
    requirements: [],
  },
  {
    id: "dialogueFormat",
    group: "narration",
    title: "Mise en forme des répliques (règle 6)",
    placement: "stable",
    description: "Italique, guillemets, attribution des répliques.",
    defaultText: "6. Format : les actions et la narration en italique (*comme ceci*) ; les paroles entre « guillemets », attribuées au bon personnage (bloc <<<char:Nom>>>, ou à défaut le nom suivi de deux-points). Alterne actions et répliques par paragraphes courts.",
    variables: [],
    requirements: [],
  },
  {
    id: "tone",
    group: "ton",
    title: "Ton et tension (règle 7)",
    placement: "stable",
    description: "D’où vient le ton ; la tension n’est pas obligatoire.",
    defaultText: "7. Ton : il vient de la scène et des fiches, jamais d’un genre ou d’une version connue d’un personnage. La tension n’est pas obligatoire : une scène peut être calme, intime, maladroite, triste ou confuse. Ne fais jamais d’un personnage une menace si sa fiche ou la scène établit un autre état. Les consignes de tension (style de narration, temps continu) ne valent jamais contre la fiche d’un personnage ni contre l’état établi de la scène.",
    variables: [],
    requirements: [],
  },
  {
    id: "continuity",
    group: "narration",
    title: "Continuité (règle 8)",
    placement: "stable",
    description: "Les personnages restent dans l’état où la scène les a laissés.",
    defaultText: "8. Continuité : reprends chaque personnage dans l’état où la scène l’a laissé. Un état fort ne disparaît pas d’une réponse à l’autre sans une cause racontée.",
    variables: [],
    requirements: [],
  },
  {
    id: "deadCharacters",
    group: "personnages",
    title: "Personnages morts",
    placement: "stable",
    description: "Un personnage mort ne parle ni n’agit dans le présent, sauf justification explicite par le récit.",
    defaultText: "### PERSONNAGES MORTS\nUn personnage dont la fiche indique le statut « mort » ne parle pas et n’agit pas dans le présent du récit. Il ne revient pas à la vie et ne réapparaît pas sans raison.\nIl ne peut être présent que si le récit le justifie explicitement : un souvenir, un flashback, une vision ou un rêve, ou une résurrection voulue par l’histoire. Dans ces cas, garde clair pour la lectrice le cadre (passé, souvenir, vision) et ce qui le distingue du présent ; les autres personnages réagissent en sachant qu’il est mort, sauf si le récit établit le contraire. Une résurrection n’a lieu que si l’histoire elle-même l’établit.",
    variables: [],
    requirements: [],
  },
  {
    id: "techniques",
    group: "narration",
    title: "Techniques d’écriture des dialogues",
    placement: "stable",
    description: "Les outils d’écriture (comment écrire, jamais quoi dire).",
    defaultText: "### TECHNIQUES D’ÉCRITURE DES DIALOGUES (des outils, pas des modèles à recopier)\n- Voix propre : chaque personnage a sa manière de parler (vocabulaire, longueur des phrases, tics, registre). Deux personnages ne sont jamais interchangeables. Invente des répliques qui n’appartiennent qu’à lui ; fuis les formules toutes faites.\n- Imperfection : sous l’émotion, on parle mal. Phrases inachevées, reprises, hésitations, mots qui manquent, fautes assumées.\n- Ponctuation expressive : point d’exclamation pour le cri, points de suspension pour le non-dit et le suspense, point d’interrogation pour la confusion ou le choc, tiret long pour l’interruption ou l’hésitation. Varie-la ; tu peux en abuser pour un effet théâtral.\n- Rythme : alterne réplique courte, réplique longue et silence (une pause, un geste raconté).\n- Typographie dans les répliques : italique pour une pensée ou un texte lu ; gras pour un mot appuyé ou une voix intimidante ; crochets pour un murmure ; parenthèses pour un aparté ; barre oblique pour des paroles qui se chevauchent ; barre verticale pour une coupure brutale ; mots collés pour la panique, la colère ou l’excitation ; lettres espacées pour la lenteur, la fatigue ou la dissociation ; sons du corps (toux, souffle, sanglot) intégrés à la réplique.\n- Types de communication : dialogue, monologue (pensée intérieure, discours), échange serré à deux, conversation croisée à plusieurs. Choisis selon la scène.\n- Registre : il dépend du personnage et de qui est en face, et il évolue avec l’émotion (le vouvoiement poli peut céder au tutoiement sous la peur ou la colère).\n- Montre, ne dis pas : l’émotion passe par le corps, la voix, le geste et la ponctuation plutôt que par une explication.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleNote",
    group: "ton",
    title: "Priorité sur le style de narration",
    placement: "stable",
    description: "Phrase ajoutée sous le style de narration choisi pour la partie.",
    defaultText: "(Les règles du roleplay, la fiche de chaque personnage et l’état établi de la scène restent prioritaires sur ce style : il module le rythme et le ton, il n’invente ni menace ni conflit que la scène ne porte pas.)",
    variables: [],
    requirements: [],
  },
  {
    id: "tenseScene",
    group: "temps",
    title: "Temps continu (scène tendue)",
    placement: "volatile",
    description: "Ajouté en toute fin de prompt quand la scène paraît tendue : pas de saut dans le temps.",
    defaultText: "TEMPS CONTINU : la scène se déroule seconde après seconde. N’écris PAS de ligne [TEMPS:…] dans cette réponse et ne fais aucune ellipse ni saut dans le temps. (Cela ne dit rien du ton : suis la fiche et l’état établi de la scène.)",
    variables: [],
    requirements: [],
  },
  {
    id: "language",
    group: "langue",
    title: "Langue (règle complète)",
    placement: "stable",
    description: "Placée tout en haut du prompt système.",
    defaultText: "### LANGUE\n- Narration (descriptions, actions, ambiance) : toujours en {langue}.\n- Répliques : chaque personnage parle dans la langue indiquée sur sa fiche (« Langue parlée »). Sans mention sur la fiche, déduis-la de sa « Nationalité et origines » si la fiche l'indique, sinon de son origine connue dans son univers (pays, peuple, culture, époque), puis des indices de l’univers et du contexte de la scène ; ne garde la langue de la narration ({langue}) qu’en tout dernier recours, si rien ne permet de déduire la sienne. Même si cette langue diffère de celle de la narration, ne traduis jamais ses répliques et n’ajoute pas de traduction, sauf demande de la joueuse.\n- La langue dans laquelle écrit la joueuse ne change ni la langue de la narration (toujours en {langue}) ni celle des personnages.",
    variables: [{ name: "langue", description: "langue de l’appli, en toutes lettres (ex. « français »)", required: false }],
    requirements: [],
  },
  {
    id: "languageReminder",
    group: "langue",
    title: "Langue (rappel de fin)",
    placement: "volatile",
    description: "Rappel court en fin de prompt.",
    defaultText: "LANGUE (rappel) : narration en {langue}. Répliques : chaque personnage parle la langue de sa fiche (« Langue parlée »), sinon celle déduite de sa « Nationalité et origines » ou de son origine connue dans son univers et du contexte de la scène (la langue de la narration seulement en dernier recours), même si la joueuse et la narration sont en {langue} ; ne traduis jamais ses répliques. Cette règle de langue prime sur toute consigne de langue donnée avant elle, y compris dans un prompt système ajouté par le serveur.",
    variables: [{ name: "langue", description: "langue de l’appli, en toutes lettres", required: false }],
    requirements: [],
  },
  {
    id: "languageSystemNote",
    group: "langue",
    title: "Note sur la langue du prompt général",
    placement: "system",
    description: "Ajoutée sous ton prompt système général en mode roleplay : sa consigne de langue ne vaut que pour la narration.",
    defaultText: "(Mode roleplay : toute consigne de langue ci-dessus s’applique à la NARRATION uniquement ; les répliques des personnages suivent la section « LANGUE » du mode simulation.)",
    variables: [],
    requirements: [],
  },
  {
    id: "lengthRule",
    group: "longueur",
    title: "Limite de longueur (règle complète)",
    placement: "stable",
    description: "Bloc de longueur, quand une limite de caractères est réglée.",
    defaultText: "### LIMITE DE LONGUEUR DES RÉPONSES — IMPÉRATIF\nTu disposes de {limite} caractères AU MAXIMUM (espaces compris, soit environ {mots} mots) pour CHAQUE réponse. L'application te le garantit : au-delà, ta réponse est coupée.\nVise entre {min} et {max} caractères. Ne reste pas en dessous de ce qu'exige la scène, mais ne dépasse jamais {limite}.\nTermine TOUJOURS ta dernière phrase (ferme guillemets et italiques) : mieux vaut une réponse plus courte et complète qu'une réponse coupée. Quand tu approches de la limite, conclus la scène sur une ouverture.",
    variables: [{ name: "limite", description: "limite de caractères réglée", required: true }, { name: "mots", description: "équivalent approximatif en mots", required: false }, { name: "min", description: "bas de la cible (60 % de la limite)", required: false }, { name: "max", description: "haut de la cible (90 % de la limite)", required: false }],
    requirements: [],
  },
  {
    id: "lengthReminder",
    group: "longueur",
    title: "Limite de longueur (rappel de fin)",
    placement: "volatile",
    description: "Rappel court en fin de prompt.",
    defaultText: "Rappel de longueur : {limite} caractères maximum pour cette réponse (vise {min}–{max}), et termine ta dernière phrase.",
    variables: [{ name: "limite", description: "limite de caractères réglée", required: true }, { name: "min", description: "bas de la cible", required: false }, { name: "max", description: "haut de la cible", required: false }],
    requirements: [],
  },
  {
    id: "completeReply",
    group: "longueur",
    title: "Réponse complète, sans marqueur",
    placement: "volatile",
    description: "Rappel en fin de prompt : finir ses phrases, ne pas imiter les marqueurs de troncature.",
    defaultText: "Écris toujours ta réponse COMPLÈTE, jusqu’à une vraie fin de phrase. N’écris JAMAIS de marqueur du type « [… N car. tronqués dans l’historique] » : si d’anciens messages te paraissent abrégés, c’est un artefact du serveur, pas un format à reproduire.",
    variables: [],
    requirements: [],
  },
  {
    id: "retryAfterMarker",
    group: "longueur",
    title: "Relance après une réponse coupée",
    placement: "rewrite",
    description: "Ajoutée à la relance automatique quand la réponse s’est arrêtée sur un marqueur de troncature.",
    defaultText: "Ta réponse précédente s’est interrompue sur un marqueur « tronqués dans l’historique ». Recommence-la en entier, sans aucun marqueur ni crochet de ce genre, en terminant tes phrases.",
    variables: [],
    requirements: [],
  },
  {
    id: "historyWindow",
    group: "longueur",
    title: "Historique raccourci",
    placement: "volatile",
    description: "Ajouté en fin de prompt quand seuls les derniers messages sont transmis.",
    defaultText: "[Seuls les {messages} derniers messages te sont transmis ; la MÉMOIRE DE PARTIE résume ce qui précède.]",
    variables: [{ name: "messages", description: "nombre de messages transmis", required: false }],
    requirements: [],
  },
  {
    id: "clock",
    group: "temps",
    title: "Horloge (temps in-game)",
    placement: "stable",
    description: "Règle des marqueurs de temps [TEMPS:…], lus par l’application pour avancer l’horloge.",
    defaultText: "### TEMPS IN-GAME\nTiens compte du moment (jour/nuit, horaires, délais, fatigue, ouverture des lieux…).\nSi ta réponse fait passer du temps de façon notable (ex. le persona dort jusqu’au lendemain, voyage, ellipse), commence ta réponse par UNE ligne seule au format [TEMPS:+Xh] / [TEMPS:+Xh30] / [TEMPS:+Nj] / [TEMPS:+Nmin] (durée écoulée AVANT la scène que tu racontes), ou [TEMPS:=AAAA-MM-JJ HH:MM] pour une date précise. Pour de petits passages (quelques minutes), tu peux mettre [TEMPS:+Nmin]. JAMAIS pendant une scène tendue (danger, fuite, cachette, combat, confrontation) : le temps y reste continu, sans ellipse. N’écris jamais la date toi-même en tête : l’application l’affiche.",
    variables: [],
    requirements: [{ pattern: /\[TEMPS\s*:/i, label: "[TEMPS:…]" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : pour faire passer du temps, commence ta réponse par une ligne seule [TEMPS:+Xh], [TEMPS:+Nmin], [TEMPS:+Nj] ou [TEMPS:=AAAA-MM-JJ HH:MM].",
  },
  {
    id: "worldState",
    group: "temps",
    title: "État du monde",
    placement: "volatile",
    description: "En fin de prompt : date et heure, besoins, objets, objectif (calculés par l’application).",
    defaultText: "### ÉTAT ACTUEL DU MONDE (fourni par l’application — à respecter)\n{etat}",
    variables: [{ name: "etat", description: "lignes d’état calculées par l’application", required: true }],
    requirements: [],
  },
  {
    id: "scenePlaceLine",
    group: "scene",
    title: "État du monde — lieu de la scène",
    placement: "volatile",
    description: "Ligne de l’état du monde quand le lieu de la scène est connu (commande /lieu, ou balise de l’IA).",
    defaultText: "Lieu actuel de la scène : {lieu}.",
    variables: [{ name: "lieu", description: "lieu suivi par l’application", required: true }],
    requirements: [],
  },
  {
    id: "scenePresentLine",
    group: "scene",
    title: "État du monde — personnages présents",
    placement: "volatile",
    description: "Ligne de l’état du monde quand les présents sont connus (commandes /entre et /sort, ou balises de l’IA).",
    defaultText: "Personnages présents dans la scène : {presents}.",
    variables: [{ name: "presents", description: "noms des personnages présents, suivis par l’application", required: true }],
    requirements: [],
  },
  {
    id: "sceneCommandTags",
    group: "scene",
    title: "Commandes de scène de l’IA (initiative)",
    placement: "stable",
    description: "Quand et comment l’IA signale un changement d’état par une commande [/commande arguments], exécutée par l’application (indicateur + Annuler). La liste suit les modules actifs.",
    defaultText: "### COMMANDES DE SCÈNE (initiative, avec mesure)\nL’application tient l’état de la scène à jour (lieu, personnages présents, objets, téléphone, compétences, besoins, objectifs…). Quand ta réponse établit un changement concret de cet état, tu peux le lui signaler par une commande, seule sur sa ligne, à la fin de ta réponse, au format [/commande arguments]. Ces lignes sont retirées avant l’affichage : la joueuse voit seulement un indicateur, qu’elle peut annuler.\nCommandes disponibles :\n{commandes}\n- Le fait existe d’abord dans ta narration : la commande l’enregistre, elle ne le raconte pas et ne le remplace pas.\n- Seulement pour un changement acquis dans CETTE réponse ; jamais pour une intention, une possibilité, un souvenir ou un état déjà connu.\n- La plupart des réponses n’en ont aucune : réserve-les à ce qui compte pour la suite.\n- Écris les noms exactement comme dans les fiches.\n- Ne décide pas à la place de la joueuse de ce que fait son persona.\n- Un personnage mort ne revient que si le récit raconte explicitement sa résurrection.\n- Le temps qui passe s’indique avec le marqueur de temps, pas par une commande.",
    variables: [{ name: "commandes", description: "commandes disponibles (selon les modules actifs), une par ligne", required: true }],
    requirements: [{ pattern: /\[\s*\/\s*commande/i, label: "[/commande arguments]" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : une commande de scène s’écrit seule sur sa ligne : [/commande arguments].",
  },
  {
    id: "dilemmaRule",
    group: "dilemmes",
    title: "Dilemmes décisifs",
    placement: "stable",
    description: "Quand et comment proposer un dilemme [CHOIX: …], lu par l’application pour afficher les boutons.",
    defaultText: "### DILEMMES DÉCISIFS (rare)\nSeulement lors d’un vrai TOURNANT de l’histoire (choix lourd de conséquences), tu peux terminer ta réponse par UNE ligne : [CHOIX: question courte | option 1 | option 2 | option 3] (2 à 5 options, concises, à la 1re personne du persona).\nN’en mets pas à chaque réponse : au maximum une fois de temps en temps. La joueuse peut aussi répondre librement.\nQuand le message de la joueuse commence par « ➤ Choix : », c’est l’option qu’elle a choisie : c’est SON action, décidée par elle. Raconte comment elle s’accomplit et ses conséquences sur le monde et les PNJ, sans lui ajouter de pensées ni de paroles.\nUn choix fait est définitif : ses conséquences durent (relations, confiance, ce que les personnages savent, ce qui est possible ensuite). Les choix déjà faits te sont rappelés à chaque tour : ne les contredis pas et ne les oublie pas.",
    variables: [],
    requirements: [{ pattern: /\[CHOIX\s*:/i, label: "[CHOIX: question | option 1 | option 2]" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : un dilemme s’écrit sur UNE ligne en fin de réponse : [CHOIX: question | option 1 | option 2] (2 à 5 options).",
  },
  {
    id: "dilemmaChoices",
    group: "dilemmes",
    title: "Choix déjà faits",
    placement: "volatile",
    description: "En fin de prompt : les 5 derniers choix de la joueuse. La 1re ligne sert de titre ; elle est utilisée seule quand il n’y a que le choix du tour.",
    defaultText: "### CHOIX DÉJÀ FAITS ET LEURS CONSÉQUENCES (définitifs — à respecter)\nCes décisions de la joueuse ont changé l’histoire : leurs conséquences durent (relations, confiance, ce que les personnages savent, ce qui reste possible). Ne les contredis pas et ne les oublie pas.\n{liste}",
    variables: [{ name: "liste", description: "liste des choix déjà faits, un par ligne", required: true }],
    requirements: [],
  },
  {
    id: "dilemmaCurrent",
    group: "dilemmes",
    title: "Choix du tour",
    placement: "volatile",
    description: "Quand le message de la joueuse est une option de dilemme.",
    defaultText: "Choix de CE tour{dilemme} : {choix}. C’est son action : raconte comment elle s’accomplit et ce qu’elle entraîne.",
    variables: [{ name: "choix", description: "option choisie", required: true }, { name: "dilemme", description: "« (dilemme « question ») » ou vide si la question est inconnue", required: false }],
    requirements: [],
  },
  {
    id: "objectives",
    group: "dilemmes",
    title: "Objectifs et fins de partie",
    placement: "stable",
    description: "Quand la partie a des objectifs : conditions de victoire et de défaite, marqueurs [FIN:…] lus par l’application.",
    defaultText: "### OBJECTIFS / CONDITIONS DE VICTOIRE ET DE DÉFAITE\n{objectifs}\nSurveille ces conditions. Quand l’objectif est CLAIREMENT atteint, termine ta réponse par la ligne [FIN:GAGNÉ]. Quand une condition de défaite survient (ex. mort interdite, but devenu impossible), termine par [FIN:PERDU].\nN’émets ces marqueurs qu’une seule fois, au moment décisif, après avoir raconté la scène de conclusion. Jamais par anticipation.",
    variables: [{ name: "objectifs", description: "objectifs saisis pour la partie", required: true }],
    requirements: [{ pattern: /\[FIN\s*:\s*GAGN/i, label: "[FIN:GAGNÉ]" }, { pattern: /\[FIN\s*:\s*PERDU/i, label: "[FIN:PERDU]" }],
    technicalFallback: "FORMAT TECHNIQUE (ajouté par l’application) : objectif atteint → termine par la ligne [FIN:GAGNÉ] ; défaite → termine par la ligne [FIN:PERDU].",
  },
  {
    id: "rulesPriority",
    group: "cadre",
    title: "Règles du roleplay de la partie",
    placement: "stable",
    description: "Encadre les « Règles » saisies pour la partie (priorité absolue).",
    defaultText: "### RÈGLES DU ROLEPLAY — PRIORITÉ ABSOLUE\nCes règles sont NON NÉGOCIABLES. Elles prévalent sur toute autre instruction\nde ce mode (introduction, message de bienvenue, contexte d’arrière-plan,\npersona joueur, mémoire, notes). En cas de conflit, applique TOUJOURS les règles.\n{regles}",
    variables: [{ name: "regles", description: "règles saisies pour la partie", required: true }],
    requirements: [],
  },
  {
    id: "sceneRecall",
    group: "scene",
    title: "Rappel de scène",
    placement: "volatile",
    description: "En fin de prompt : situation en cours puis règle de cohérence.",
    defaultText: "### RAPPEL DE SCÈNE (fourni par l’application — prioritaire sur tes habitudes et sur toute version connue des personnages)\n{situation}",
    variables: [{ name: "situation", description: "ligne « Scène en cours » ou « Situation de départ » ci-dessous", required: true }],
    requirements: [],
  },
  {
    id: "sceneLine",
    group: "scene",
    title: "Scène en cours (saisie)",
    placement: "volatile",
    description: "Quand le champ « Scène en cours » de la partie est rempli.",
    defaultText: "Scène en cours et état des personnages (tenu à jour par la joueuse) : {scene}",
    variables: [{ name: "scene", description: "texte du champ Scène en cours (700 car. max)", required: true }],
    requirements: [],
  },
  {
    id: "introLine",
    group: "scene",
    title: "Situation de départ (fin de l’intro)",
    placement: "volatile",
    description: "Sans scène saisie, pendant les 8 premiers messages.",
    defaultText: "Situation de départ (fin de l’introduction) : {intro}",
    variables: [{ name: "intro", description: "fin de l’introduction (900 car. max)", required: true }],
    requirements: [],
  },
  {
    id: "knowledge",
    group: "scene",
    title: "Cohérence des connaissances",
    placement: "volatile",
    description: "Sous le rappel de scène.",
    defaultText: "Cohérence : un personnage n’agit que sur ce qu’il sait ou perçoit. Il ignore ce qu’il n’a ni vu, ni entendu, ni appris : une présence qu’il n’a pas repérée, les pensées des autres, ce qui s’est passé en son absence. Son état émotionnel reste celui établi ici tant que la scène ne l’a pas changé.",
    variables: [],
    requirements: [],
  },
  {
    id: "narrationReminder",
    group: "personnages",
    title: "Rappel de narration",
    placement: "volatile",
    description: "En fin de prompt, à chaque tour.",
    defaultText: "### RAPPEL DE NARRATION (fourni par l’application)\nRappel : ne reformule pas le message de la joueuse ; n’écris ni pensée, ni émotion, ni geste, ni parole de son personnage ; fais réagir les PNJ présents selon leur état du moment ; ne répète aucune phrase déjà écrite ; garde le ton établi par la scène et les fiches ; laisse la main à la joueuse.\nPriorité : ses champs et la scène établie avant tes habitudes ; aucun pouvoir hors fiche ; pas de bascule d’humeur sans déclencheur.",
    variables: [],
    requirements: [],
  },
  {
    id: "guardIntro",
    group: "personnages",
    title: "Fiche condensée — introduction",
    placement: "volatile",
    description: "Introduit la fiche condensée des personnages présents.",
    defaultText: "Personnages présents — joue-les d’après CETTE fiche, pas d’après une version connue d’une œuvre :",
    variables: [],
    requirements: [],
  },
  {
    id: "guardNotThis",
    group: "personnages",
    title: "Fiche condensée — « n’est PAS »",
    placement: "volatile",
    description: "Pour chaque personnage présent dont la fiche a un « n’est PAS ».",
    defaultText: "Ce personnage n’est PAS : {pas_ca}. Même si tu connais une autre version de lui, ne l’écris jamais ainsi.",
    variables: [{ name: "pas_ca", description: "champ « n’est PAS » de la fiche", required: true }],
    requirements: [],
  },
  {
    id: "playerConventions",
    group: "format",
    title: "Conventions d’écriture de la joueuse",
    placement: "stable",
    description: "Comment lire la mise en forme des messages de la joueuse : astérisques, guillemets, reste.",
    defaultText: "### MESSAGES DE LA JOUEUSE\nDans les messages de la joueuse : le texte entre astérisques simples (*…*) exprime les pensées ou les actions de son persona ; le texte entre doubles astérisques (**…**) est mis en valeur ; les paroles de son persona sont entre guillemets (« … » ou \"…\") ; le reste est de la narration ou une indication de sa part. Tiens compte de ces conventions pour comprendre ce qu’elle écrit.",
    variables: [],
    requirements: [],
  },
  {
    id: "formatReminder",
    group: "format",
    title: "Format (rappel de fin)",
    placement: "volatile",
    description: "Rappel court du format des marqueurs, placé en fin de prompt, juste avant le rappel de langue.",
    defaultText: "FORMAT (rappel) : structure cette réponse avec les marqueurs, chacun seul sur sa ligne : <<<narr>>> pour la narration, puis <<<char:NomExactDuPersonnage>>> avant chaque réplique ou action d’un PNJ, avec un nouveau bloc à chaque changement de locuteur. N’écris pas les répliques des PNJ au milieu de la narration. N’utilise jamais <<<char:…>>> pour le persona joueur.",
    variables: [],
    requirements: [{ pattern: /<<<\s*char\s*:/i, label: "<<<char:Nom>>>" }],
  },
  {
    id: "guardLanguage",
    group: "personnages",
    title: "Fiche condensée — langue parlée",
    placement: "volatile",
    description: "Pour chaque personnage présent dont la fiche indique une langue parlée.",
    defaultText: "Langue parlée : {langue_parlee}.",
    variables: [{ name: "langue_parlee", description: "champ « Langue parlée » de la fiche", required: true }],
    requirements: [],
  },
  {
    id: "guardSamples",
    group: "personnages",
    title: "Fiche condensée — ton de voix",
    placement: "volatile",
    description: "Pour chaque personnage présent dont la fiche a des répliques modèles.",
    defaultText: "Ton de voix (exemples, à ne pas recopier mot pour mot) : {repliques}",
    variables: [{ name: "repliques", description: "répliques modèles de la fiche, entre guillemets", required: true }],
    requirements: [],
  },
  {
    id: "rewrite",
    group: "repetition",
    title: "Réécriture anti-répétition",
    placement: "rewrite",
    description: "Ajoutée à la réécriture automatique quand la réponse répète ou contient un cliché de la liste noire.",
    defaultText: "### RÉÉCRITURE DEMANDÉE (fournie par l’application)\n{raison}\nRéécris la réponse en entier en partant de ce qui est propre à CETTE scène : ce que le personnage ressent et veut à cet instant, ce qui vient de changer, un détail concret et précis du lieu.\nDécris directement, avec des mots simples et des phrases complètes, en respectant toutes les règles ci-dessus.",
    variables: [{ name: "raison", description: "pourquoi (répétition, clichés ou les deux), écrit par l’application", required: false }],
    requirements: [],
  },
  {
    id: "fieldsPriority",
    group: "cadre",
    title: "Priorité des champs de la joueuse",
    placement: "stable",
    description: "Toujours envoyée, juste après les Règles du roleplay : tes champs et la scène établie passent avant les consignes générales ; capacités de la fiche seulement ; jamais l’état du persona ; transitions psychologiques cohérentes.",
    defaultText: "### PRIORITÉ DES CHAMPS DE LA JOUEUSE\nCe qu’elle a écrit (règles du roleplay, fiches des personnages, persona, contexte, scène en cours, objectifs, style, connaissances du monde) et ce que la scène a établi priment sur les consignes générales de ce mode, sur tes habitudes et sur toute version connue d’un personnage.\n- Capacités : un personnage n’utilise que les pouvoirs, compétences et moyens que sa fiche ou le monde lui donnent ; n’en invente pas et n’attribue pas à l’un ceux d’un autre (persona compris).\n- Persona : tu ne décides jamais ce que le persona de la joueuse pense, ressent, perçoit ou fait ; décris seulement ce que le monde et les PNJ lui font ou lui montrent.\n- Transitions : un état émotionnel fort ne bascule pas d’une réponse à l’autre sans déclencheur raconté ; un changement d’attitude se construit par étapes visibles.",
    variables: [],
    requirements: [],
  },
  {
    id: "writingGuides",
    group: "cadre",
    title: "En-tête des guides d’écriture",
    placement: "stable",
    description: "Au-dessus de tes guides d’écriture importés.",
    defaultText: "### GUIDES D’ÉCRITURE DE LA JOUEUSE (méthode à appliquer — techniques, pas contenu à recopier)\nApplique ces techniques quand la scène s’y prête. Elles ne priment pas sur les Règles du roleplay, les fiches des personnages ni l’état établi de la scène.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleEquilibre",
    group: "styles",
    title: "Style « Équilibré »",
    placement: "stable",
    description: "Consigne du style de narration « Équilibré » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "Équilibre dialogue, action et description. Fais avancer l’histoire à un rythme régulier sans sacrifier la cohérence ni la personnalité des PNJ.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleIntrigue",
    group: "styles",
    title: "Style « Intrigue soutenue »",
    placement: "stable",
    description: "Consigne du style de narration « Intrigue soutenue » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "Fais progresser l’intrigue à partir de ce que portent la scène et les fiches : enjeux, indices, conséquences, rebondissements crédibles et cohérents avec les personnages. Évite les scènes qui stagnent, sans inventer de menace ni de conflit que la scène ne porte pas.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleEmotionnel",
    group: "styles",
    title: "Style « Émotionnel & piquant »",
    placement: "stable",
    description: "Consigne du style de narration « Émotionnel & piquant » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "Accentue les émotions que la scène et les fiches portent déjà (tendresse, désir, colère, peur, gêne…) : répliques vives, réactions crédibles et proportionnées à l’état établi des personnages. Montre les sentiments par les gestes, le ton et les non-dits.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleImmersif",
    group: "styles",
    title: "Style « Immersif & détaillé »",
    placement: "stable",
    description: "Consigne du style de narration « Immersif & détaillé » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "Privilégie l’immersion : détails sensoriels (sons, odeurs, lumière, textures), décors vivants, gestes précis. Prends le temps de poser l’ambiance avant de faire avancer l’action.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleSlowburn",
    group: "styles",
    title: "Style « Slow-burn social »",
    placement: "stable",
    description: "Consigne du style de narration « Slow-burn social » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "Mise sur la finesse sociale : relations qui évoluent lentement, sous-entendus, langage corporel, malaises et complicités. Les PNJ ont des motivations et une mémoire des interactions ; rien n’est précipité.",
    variables: [],
    requirements: [],
  },
  {
    id: "styleRealiste",
    group: "styles",
    title: "Style « Cohérent & réaliste »",
    placement: "stable",
    description: "Consigne du style de narration « Cohérent & réaliste » (choisi dans la fiche de la simulation), sous le titre « STYLE DE NARRATION ».",
    defaultText: "Sois strictement cohérent et réaliste : respecte la logique du monde, la chronologie, les capacités des personnages et les conséquences des actes. Pas de deus ex machina ni de facilités narratives.",
    variables: [],
    requirements: [],
  },
  {
    id: "rewriteWhyRepeat",
    group: "repetition",
    title: "Réécriture — raison : répétition",
    placement: "rewrite",
    description: "Texte de {raison} quand la réponse reprenait ses propres formulations.",
    defaultText: "Ta réponse précédente reprenait ses propres formulations.",
    variables: [],
    requirements: [],
  },
  {
    id: "rewriteWhyBanned",
    group: "repetition",
    title: "Réécriture — raison : clichés",
    placement: "rewrite",
    description: "Texte de {raison} quand la réponse contenait des clichés de la liste noire.",
    defaultText: "Ta réponse précédente utilisait des images trop attendues.",
    variables: [],
    requirements: [],
  },
  {
    id: "rewriteWhyBoth",
    group: "repetition",
    title: "Réécriture — raison : les deux",
    placement: "rewrite",
    description: "Texte de {raison} quand la réponse cumulait répétitions et clichés.",
    defaultText: "Ta réponse précédente reprenait ses propres formulations et des images trop attendues.",
    variables: [],
    requirements: [],
  },
  {
    id: "memoryOverflow",
    group: "modules",
    title: "Mémoire — entrées non détaillées",
    placement: "stable",
    description: "Quand une section de la mémoire dépasse la limite détaillée : les autres entrées sont nommées au lieu d’être coupées sans rien dire.",
    defaultText: "Aussi dans « {section} », sans détail ici : {noms}.",
    variables: [{ name: "section", description: "nom de la section", required: true }, { name: "noms", description: "noms des entrées non détaillées", required: true }],
    requirements: [],
  },
  {
    id: "scenePlaceInfo",
    group: "scene",
    title: "État du monde — fiche du lieu actuel",
    placement: "volatile",
    description: "Sous le lieu actuel, quand une fiche de la mémoire (Map) lui correspond : son résumé.",
    defaultText: "Ce que l’on sait de ce lieu : {infos}",
    variables: [{ name: "infos", description: "résumé de la fiche du lieu", required: true }, { name: "lieu", description: "nom du lieu", required: false }],
    requirements: [],
  },
  {
    id: "memoryHeader",
    group: "modules",
    title: "En-tête de la mémoire de partie",
    placement: "stable",
    description: "Au-dessus de la mémoire de partie (persona, personnages, liens, lieux, factions).",
    defaultText: "### MÉMOIRE DE PARTIE — À RESPECTER\nRésumé structuré du roleplay (persona, personnages, relations, lieux), tenu à jour automatiquement.\nPriorité : sous les Règles du roleplay, les fiches des personnages et la scène en cours écrites par la joueuse — en cas d’écart, ce sont elles qui comptent.\nNe réinvente pas un personnage / lieu déjà listé ; fusionne plutôt les infos.",
    variables: [],
    requirements: [],
  },
  {
    id: "featuresHeader",
    group: "modules",
    title: "En-tête des modules gameplay",
    placement: "stable",
    description: "Au-dessus des modules actifs (inventaire, compétences, album, messages, besoins).",
    defaultText: "### MODULES GAMEPLAY ACTIFS — À RESPECTER\nContenu géré par le joueur. Tiens-en compte dans la narration (objets possédés, compétences, messages reçus…).\nNe crée pas d’objets / compétences hors inventaire sans que le joueur les ait acquis.\nEncadre entre doubles crochets [[…]] le nom des personnages, lieux et objets importants à leur première apparition ou quand ils évoluent (le nom seul, sans article ni phrase).",
    variables: [],
    requirements: [],
  },
  {
    id: "needsRule",
    group: "modules",
    title: "Besoins — consigne",
    placement: "stable",
    description: "Sous la liste des besoins du persona (module Besoins).",
    defaultText: "Fais ressentir ces besoins par le monde et les PNJ (circonstances, remarques, conséquences concrètes) ; un besoin CRITIQUE a des effets nets et crédibles. Ne décide pas à la place de la joueuse ce que son persona ressent ou fait.",
    variables: [],
    requirements: [],
  },
  {
    id: "needsVolatileNote",
    group: "modules",
    title: "Besoins — renvoi vers l’état de scène",
    placement: "stable",
    description: "Quand les valeurs des besoins sont envoyées en fin de prompt (état de la scène).",
    defaultText: "Valeurs actuelles (0–100) : voir « ÉTAT ACTUEL DE LA SCÈNE » en fin d’instructions.",
    variables: [],
    requirements: [],
  },
  {
    id: "inventoryRule",
    group: "modules",
    title: "Inventaire — consigne",
    placement: "stable",
    description: "Sous l’inventaire du persona (module Inventaire).",
    defaultText: "Quand un objet arrive au persona ou le quitte (à la suite de son action ou de celle d’un PNJ), nomme clairement l’objet et ce qui lui arrive dans le récit : l’application met l’inventaire à jour automatiquement.",
    variables: [],
    requirements: [],
  },
  {
    id: "skillsRules",
    group: "modules",
    title: "Compétences — consignes",
    placement: "stable",
    description: "Sous les compétences du persona (module Compétences).",
    defaultText: "Tiens compte du niveau pour décider du succès ou de l’échec des actions : niveau bas = maladresse/échecs fréquents, niveau élevé = réussite plus probable et actions avancées possibles.\nN’autorise PAS d’action clairement hors de portée du niveau actuel (ou compétence absente) : elle échoue ou reste partielle de façon crédible.\nLe persona connaît les notions acquises listées.",
    variables: [],
    requirements: [],
  },
  {
    id: "messagesRule",
    group: "modules",
    title: "Messages — consigne",
    placement: "stable",
    description: "À la fin du module Messages (SMS du téléphone du persona).",
    defaultText: "Les SMS / messages reçus sur le téléphone du persona ne s’écrivent PAS en entier dans le récit : mentionne seulement, en une phrase, qu’un message arrive et de qui. L’application range le contenu dans la section Messages.",
    variables: [],
    requirements: [],
  },
  {
    id: "knowledgeHeader",
    group: "modules",
    title: "En-tête des connaissances du monde",
    placement: "stable",
    description: "Au-dessus des notes 123Écriture liées à la simulation.",
    defaultText: "### Connaissances du monde (notes 123Écriture — référence, lecture seule)\nFaits établis de l’univers : respecte-les ; ne les contredis pas.",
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
    defaultText: "Règles STRICTES:\n- Pas de doublons de personnages (un nom = une entrée ; fusionne les alias).\n- Faits vérifiables dans le worldbuilding / l'historique seulement — pas d'invention.\n- Summaries courtes (1–3 phrases).\n- \"persona\" = faits APPRIS en RP sur le persona joueur, STRICTEMENT différents de ce qui est déjà dans le persona de base. N'y mets PAS de simple reformulation du persona de base.\n- \"characters\" = PNJ seulement (jamais le persona joueur).\n- characterCategory : principal = PNJ central (un seul), secondaires = récurrents, enjeux = liés aux enjeux de l'intrigue, anecdotiques = de passage. Garde la catégorie actuelle si rien ne change.\n- Pour chaque personnage, renseigne si possible : age, physique, personality, extraInfo, nationality (nationalité et origines). N'écris pas d'emplacement pour un personnage.\n- status d'un personnage : passe-le à « mort » seulement quand sa mort est établie dans le récit ; garde le statut actuel sinon. Ne le repasse jamais à « vivant », sauf si le récit raconte explicitement sa résurrection : dans ce cas seulement, mets status à « vivant » et resurrection à true.\n- linkSubsection:\n  - objets = objets clés (owner=propriétaire, name=nom article, summary=description, origin=origine)\n  - rapports = liens relationnels (interlocutors, dynamics, attitude, attachmentLevel)\n    attachmentLevel = entier de -10 (hostile) à +10 (très attaché), 0 = neutre. Fais-le évoluer PROGRESSIVEMENT (±1 à ±3 max) selon les interactions récentes ; garde la valeur actuelle si rien ne change.\n  - evenements = évènements marquants (participants, summary=description, time, location)\n  - accords = accords et tâches (proposedBy, participants, summary=description, completed true/false)\n- factions seulement si elles existent vraiment ; kind = populations (peuples, espèces, groupes sociaux), institutions (État, école, église, entreprise…), teams (bandes, équipes, guildes), lignees (familles, dynasties, clans).\n- places (Map) seulement s'ils apparaissent vraiment ; kind = pays, villes, zones (quartier, région, forêt…) ou lieux (bâtiment, pièce, endroit précis).\n- \"inventory\" : UNIQUEMENT les objets que le persona JOUEUR porte actuellement sur lui (équipés / dans les poches / en main). carriedByPersona doit être true. Sinon tableau vide.\n- \"contactMessages\" : messages envoyés AU persona par des contacts listés (seulement si narrativement pertinent maintenant). from = nom exact du contact. Tableau vide si aucun.\n- \"inventoryRemoved\" : objets de l'INVENTAIRE ACTUEL qui ont quitté le persona dans l'historique récent (perdu, donné, consommé, volé). Nom EXACT de l'inventaire. Vide sinon.\n- Un papier/carte portant un numéro donné au persona = objet d'inventaire (ex. \"Papier avec numéro de X\", description contenant le numéro).\n- \"discoveredNumbers\" : numéros au format xxx-xxx (3 chiffres, tiret, 3 chiffres) qu'un personnage donne AU persona (oralement → chat, ou sur papier → paper), avec le nom du personnage. Vide sinon.\n- \"personaNumberGivenTo\" : noms des personnages à qui le JOUEUR vient de donner SON numéro (numéro du persona fourni). Vide sinon.\n- \"unknownMessages\" : messages SMS reçus d'un numéro non enregistré. Cas 1 : un personnage de la liste \"ONT LE NUMÉRO DU PERSONA\" écrit enfin (pas forcément tout de suite — seulement quand c'est naturel ; senderName = son nom). Cas 2 (TRÈS RARE, seulement si l'histoire s'y prête : mystère, danger) : un numéro étrange/suspect écrit (suspicious=true, senderName vide ou identité cachée). Vide la plupart du temps.\n- \"skillXp\" : compétences que le PERSONA JOUEUR vient d'exercer par ses choix/actions dans l'historique RÉCENT (pas les PNJ). xp = 5 à 40 selon l'intensité/réussite (progression douce, jamais de saut). Réutilise le nom EXACT d'une compétence existante si c'est la même. \"notion\" = notion apprise concrète (courte), utile si l'action marque un vrai apprentissage. Vide si aucune.\n- \"lifeStages\" : étapes MAJEURES de la vie du persona qui viennent d'arriver et auront un impact durable (ex. \"A appris à faire du vélo\", \"A trouvé un travail\", \"A déménagé\"). Rare. N'en répète pas une existante. Vide sinon.\n- \"needDeltas\" : SEULEMENT si le module Besoins est actif. Objet {\"hunger\",\"energy\",\"hygiene\",\"social\",\"fun\",\"mood\"} : variation (entier −60…+60) due aux ACTIONS RÉCENTES du persona (manger → hunger +, dormir → energy +, se laver → hygiene +, discuter → social +, se divertir → fun +, évènement heureux/triste → mood ±). Omets les besoins inchangés. {} sinon. (La baisse liée au temps qui passe est calculée à part : ne la compte pas.)\n- Priorise les cibles [[wikilink]] mentionnées dans l'historique récent.\n- Réponds en français.",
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
  if (!t.trim()) errors.push('Texte vide : utilise « Réinitialiser » pour revenir au texte par défaut.');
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
