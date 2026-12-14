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
  | "rewrite"
  | "writingGuides";
export type RoleplayRuleGroup = 'cadre' | 'format' | 'narration' | 'ton' | 'langue' | 'longueur' | 'temps' | 'dilemmes' | 'scene' | 'personnages' | 'repetition';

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
];

/** Où le bloc arrive : début du prompt système, fin du dernier message, réécriture, note du prompt général. */
export type RulePlacement = 'stable' | 'volatile' | 'rewrite' | 'system';

export const PLACEMENT_LABELS: Record<RulePlacement, string> = {
  stable: 'Début du prompt (système)',
  volatile: 'Fin du prompt (dernier message)',
  rewrite: 'Relance / réécriture automatique',
  system: 'Sous le prompt système général',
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
    defaultText: "### FORMAT DE SORTIE (OBLIGATOIRE pour l’interface)\nStructure CHAQUE réponse avec ces marqueurs (une ligne chacun) :\n<<<narr>>>\nNarration générale (descriptions, ambiance, actions du monde — PAS le persona joueur qui parle).\n<<<char:NomExactDuPersonnage>>>\nDialogue ou actions / pensées de CE personnage uniquement.\nTu peux enchaîner plusieurs <<<narr>>> et <<<char:…>>> dans le même message.\n- Quand plusieurs personnages parlent, ouvre un NOUVEAU <<<char:…>>> à CHAQUE changement de locuteur (une bulle par réplique), et remets <<<narr>>> pour la narration entre deux.\n- Un bloc <<<char:…>>> ne contient que ce personnage : pas la réplique d’un autre.\nRègles :\n- Utilise le nom exact du PNJ (comme dans le worldbuilding / mémoire).\n- Ne mets PAS le persona joueur dans un <<<char:…>>> (le joueur parle via ses propres messages).\n- Ne renvoie PAS de raisonnement, de plan, ni de « thinking » visible — uniquement la scène.\n- Si tu ne peux pas respecter le format, écris uniquement de la narration immersive (sans marqueurs) : l’app l’affichera correctement.",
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
    defaultText: "### RÈGLES DE NARRATION (fixes)\nValables sauf contradiction avec les « Règles du roleplay » ci-dessus, qui priment.\n1. Ne reformule, ne résume et ne recopie JAMAIS le message de la joueuse : pars de ce qu’elle vient de faire et raconte ce qui se passe ENSUITE.\n2. N’écris JAMAIS les pensées, les gestes, les paroles ni les choix du persona joueur (même une seule réplique, même une sensation de son corps). Tu ne décris que le monde et les PNJ ; son personnage, c’est elle qui l’écrit. Exception : une option de dilemme qu’elle a choisie (message « ➤ Choix : ») est SON action, décidée par elle ; raconte comment elle s’accomplit et ce qu’elle entraîne, sans rien lui ajouter.\n3. À chaque réponse, au moins un PNJ agit OU parle, de façon concrète, propre à sa personnalité ET à son état du moment tel que la scène l’a établi.\n4. Ne répète aucune phrase ni tournure déjà utilisée dans tes réponses précédentes : trouve un détail, un geste ou un mot nouveau.",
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
    defaultText: "### LANGUE\n- Narration (descriptions, actions, ambiance) : toujours en {langue}.\n- Répliques : chaque personnage parle sa langue d’origine, celle de son pays et de sa culture, même si elle diffère de la langue de la narration ; sauf si sa fiche, les règles du roleplay ou la joueuse en décident autrement. Ne traduis pas ses répliques et n’ajoute pas de traduction, sauf demande.\n- La langue dans laquelle écrit la joueuse ne change ni la langue de la narration (toujours en {langue}) ni celle des personnages.",
    variables: [{ name: "langue", description: "langue de l’appli, en toutes lettres (ex. « français »)", required: false }],
    requirements: [],
  },
  {
    id: "languageReminder",
    group: "langue",
    title: "Langue (rappel de fin)",
    placement: "volatile",
    description: "Rappel court en fin de prompt.",
    defaultText: "Langue : narration en {langue} ; chaque personnage parle sa langue d’origine, sauf indication contraire de sa fiche ou de la joueuse.",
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
    defaultText: "### RAPPEL DE NARRATION (fourni par l’application)\nRappel : ne reformule pas le message de la joueuse ; n’écris ni pensée, ni geste, ni parole de son personnage ; fais agir ou parler au moins un PNJ selon son état du moment ; ne répète aucune phrase déjà écrite ; garde le ton établi par la scène et les fiches ; laisse la main à la joueuse.",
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
    id: "writingGuides",
    group: "cadre",
    title: "En-tête des guides d’écriture",
    placement: "stable",
    description: "Au-dessus de tes guides d’écriture importés.",
    defaultText: "### GUIDES D’ÉCRITURE DE LA JOUEUSE (méthode à appliquer — techniques, pas contenu à recopier)\nApplique ces techniques quand la scène s’y prête. Elles ne priment pas sur les Règles du roleplay, les fiches des personnages ni l’état établi de la scène.",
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
