# IA locale (Ollama / LM Studio)

## Première étape conseillée : Ollama

1. Installer Ollama sur le PC, puis télécharger un modèle de chat adapté à la RAM :
   `ollama pull qwen3:8b` (exemple, pas un téléchargement automatique).
2. Redémarrer le serveur avec les variables d’environnement
   `OLLAMA_HOST=0.0.0.0` et `OLLAMA_ORIGINS=*`. Pour un lancement shell Unix :
   `OLLAMA_HOST=0.0.0.0 OLLAMA_ORIGINS='*' ollama serve`.
   Sous Windows, définir les variables utilisateur, quitter puis relancer Ollama.
   Ne pas lancer un deuxième serveur si l’application Ollama tourne déjà.
3. Réglages → Assistant → IA locale : activer, choisir Ollama, URL par défaut
   `http://localhost:11434`. Tester la connexion lit `/api/tags`.
4. Sélectionner séparément le modèle du récit et de la passe mémoire.

LM Studio : charger un modèle chat, démarrer son serveur (souvent port 1234),
activer CORS et l’écoute réseau si nécessaire, puis choisir « OpenAI / LM Studio ».
Liste via `/v1/models`, génération via `/v1/chat/completions`. URL avec ou sans `/v1`.
Pas de prise en charge de clés d’authentification locales dans cette version.

## Android et réseau

Sur Android, localhost = téléphone. Utiliser `http://IP_DU_PC:11434` (ou IP
Tailscale), avec PC joignable et pare-feu autorisant le port. Le plugin Expo
`withLocalAIHttp` active `android:usesCleartextTraffic=true` à la compilation.
Une nouvelle APK sera nécessaire, aucune release n’est faite dans cette PR.
L’autorisation Android concerne tous les hôtes HTTP (les IP LAN/Tailscale sont
configurables) ; les appels cloud restent HTTPS. Pas de désactivation TLS/CORS.

Le Web HTTPS peut bloquer le contenu mixte et/ou demander l’accès au réseau
privé. Préférer Electron ou un serveur local HTTPS sécurisé. Ne pas exposer Ollama
sur Internet : HOST=0.0.0.0 et ORIGINS=* doivent être limités par le pare-feu à un
réseau de confiance (préférer ensuite des origines précises).

## Transport / confidentialité

- Génération locale directe du client : Ollama `/api/chat`, NDJSON ; OpenAI
  compatible : SSE. Android demande explicitement `stream:false`, sans le piège
  du SSE brut rencontré dans #153. Repli de lecture bufferisée si pas de getReader.
- Mémoire : modèle distinct, `format:'json'` Ollama ou
  `response_format:{type:'json_object'}` OpenAI, non-streaming. Le parseur tolérant,
  la relance et la préservation de la mémoire existante restent appliqués.
- Délai de connexion/liste 15 s, génération 5 min ; annulation du chat propagée.
- Repli Gemini **off par défaut** : opt-in explicite (historique/mémoire envoyés à
  Google via Supabase si erreur locale, nécessite la clé Gemini enregistrée).
  Modèle de repli : gemini-2.5-flash-lite. Une erreur n’active jamais cette option.
- Ce n’est pas un mode entièrement hors ligne : authentification, synchronisation
  et outils externes de l’app restent inchangés. Le serveur local ne passe jamais
  par la fonction Edge ; seule la génération de repli optionnelle y passe.
- La capacité du modèle (contexte, JSON, français, marqueurs RP) et sa vitesse
  dépendent du matériel ; aucune installation ou gestion de modèles automatique.

## Vérifications

`npx tsx scripts/test-local-ai.ts` : mocks sans réseau, couvre liste, URLs, NDJSON,
SSE, Android sans streaming, modes JSON, choix de modèles, erreurs HTTP et absence
d’appels Supabase. `expo config --type introspect` : manifeste Android clair activé.
TypeScript + ESLint. Pas de test physique Android ni d’inférence réelle sur PC local.

## Repli cloud (Gemini)

`services/localFallback.ts` (testé dans `tests/localFallback.test.ts`). Le repli part sur
toute erreur locale sauf un arrêt demandé : erreur réseau (`TypeError: Failed to fetch`,
contenu mixte, CORS, serveur éteint), délai dépassé, erreur HTTP, réponse vide. Il couvre
`sendChatMessage` (chat et roleplay) et `completeOnce` (mémoire, résumés). Conditions :
interrupteur « Repli Gemini » activé et clé dans Paramètres ▸ Config IA ; sans clé, l'erreur
l'explique (sur le site web, la clé n'est gardée que pour la session de l'onglet). Depuis le
site HTTPS, un serveur HTTP du réseau local (hors localhost) est bloqué par le navigateur :
l'appli le détecte avant l'appel (`isMixedContentBlocked`) et passe directement au repli.

## Délais et streaming (1.7.20)

Avant : un seul minuteur de 5 minutes coupait TOUTE la requête, même quand le modèle
répondait (message « délai dépassé (signal is aborted without reason) », enrobé deux fois).
Maintenant (`services/localTimeouts.ts`, réglable dans Paramètres ▸ Config IA ▸ IA locale ▸
« Délais ») :

| Délai | Défaut | Rôle |
|---|---|---|
| Attente du premier mot | 10 min | traitement d'un long prompt, rechargement du modèle (streaming) |
| Silence maximal | 2 min | remis à zéro à CHAQUE morceau reçu : une génération vivante n'est jamais coupée |
| Durée totale maximale | 30 min | plafond de sécurité ; seul délai appliqué SANS streaming |

- Chaque délai produit son propre message d'erreur, écrit une seule fois, qui dit quoi régler.
- **Sans streaming** (réglage « streaming » désactivé, ou Android sans lecture en continu), le
  serveur n'envoie rien avant la fin : seule la durée totale s'applique et le message l'explique.
  La passe mémoire est toujours sans streaming (JSON complet) : mêmes règles.
- **Android** : le fetch de React Native ne fournit pas de flux ; l'appli utilise `expo/fetch`
  (OkHttp, flux lisible) pour streamer. Si ce module est indisponible, retour à la réponse
  complète (comportement d'avant). Non testé sur un vrai téléphone.
- **Open WebUI** (protocole « OpenAI / LM Studio », URL `http://IP:3000/api` → l'appli appelle
  `/api/v1/chat/completions`, alias de `/api/chat/completions`). Si le modèle d'Open WebUI a
  « Stream Chat Response » désactivé, il renvoie un JSON complet malgré `stream: true` : l'appli
  le lit maintenant au lieu de signaler une « réponse vide ».

## Délais et streaming (1.7.20)

Avant : un seul minuteur de 5 minutes coupait TOUTE la requête, même quand le modèle
répondait (message « délai dépassé (signal is aborted without reason) », enrobé deux fois).
Maintenant (`services/localTimeouts.ts`, réglable dans Paramètres ▸ Config IA ▸ IA locale ▸
« Délais ») :

| Délai | Défaut | Rôle |
|---|---|---|
| Attente du premier mot | 10 min | traitement d'un long prompt, rechargement du modèle (streaming) |
| Silence maximal | 2 min | remis à zéro à CHAQUE morceau reçu : une génération vivante n'est jamais coupée |
| Durée totale maximale | 30 min | plafond de sécurité ; seul délai appliqué SANS streaming |

- Chaque délai produit son propre message d'erreur, écrit une seule fois, qui dit quoi régler.
- **Sans streaming** (réglage « streaming » désactivé, ou Android sans lecture en continu), le
  serveur n'envoie rien avant la fin : seule la durée totale s'applique et le message l'explique.
  La passe mémoire est toujours sans streaming (JSON complet) : mêmes règles.
- **Android** : le fetch de React Native ne fournit pas de flux ; l'appli utilise `expo/fetch`
  (OkHttp, flux lisible) pour streamer. Si ce module est indisponible, retour à la réponse
  complète (comportement d'avant). Non testé sur un vrai téléphone.
- **Open WebUI** (protocole « OpenAI / LM Studio », URL `http://IP:3000/api` → l'appli appelle
  `/api/v1/chat/completions`, alias de `/api/chat/completions`). Si le modèle d'Open WebUI a
  « Stream Chat Response » désactivé, il renvoie un JSON complet malgré `stream: true` : l'appli
  le lit maintenant au lieu de signaler une « réponse vide ».

## keep_alive et num_ctx (1.7.20)

- **Protocole Ollama** (`POST {url}/api/chat`) : `keep_alive: "30m"` est envoyé à chaque appel (récit ET
  mémoire) : le modèle reste chargé entre deux tours (sans cela, Ollama le décharge après 5 min et
  le recharge, parfois pendant plusieurs minutes). `num_ctx` n'est envoyé QUE si la joueuse l'a
  renseigné (Paramètres ▸ Config IA ▸ IA locale ▸ « Taille du contexte »), toujours à la même valeur.
  Vide = valeur du serveur : aucun risque de saturer le GPU ni de différer d'un autre client.
- **Protocole OpenAI** (LM Studio, Open WebUI, xAI : `POST {url}/v1/chat/completions`) : ni
  `keep_alive` ni `num_ctx` ne sont envoyés. Open WebUI documente que la requête prime sur les
  paramètres du modèle et ne remplit que ce qu'elle omet ; en les omettant, ce sont les réglages du
  modèle côté Open WebUI (Paramètres avancés : keep_alive, num_ctx) qui s'appliquent, donc les mêmes
  que quand Marianne l'utilise directement. Les envoyer risquerait aussi un refus (400) chez xAI / OpenAI.
- **Open WebUI** : URL `http://IP:3000/api` + protocole « OpenAI / LM Studio » → `/api/v1/chat/completions`
  (alias de `/api/chat/completions`). En protocole « Ollama », l'URL doit être celle d'Ollama lui-même
  (`http://IP:11434`), pas celle d'Open WebUI (dont le proxy Ollama est sous `/ollama`).
- Les réglages affichent l'adresse réellement appelée.

## Délai dépassé sans repli Gemini (1.7.20)

Quand le repli Gemini est désactivé (réglage par défaut, inchangé) et qu'un délai est dépassé, le
message d'erreur propose d'activer « Repli Gemini en cas d'échec » (Paramètres ▸ Config IA ▸ IA
locale) en précisant qu'il faut la clé Gemini et que le texte est alors envoyé à Google. Rien n'est
activé automatiquement ; les autres erreurs et l'arrêt demandé par l'utilisatrice ne changent pas
(`GEMINI_FALLBACK_HINT` dans `services/localFallback.ts`).

## Mémoire automatique et récit : jamais en même temps (1.7.20)

Un serveur local traite les requêtes à la suite. Avant 1.7.20, la passe mémoire d'un tour pouvait encore
tourner quand le message suivant partait : le récit attendait derrière (→ « délai dépassé »).
Désormais (`services/localQueue.ts`), par serveur (URL normalisée) :

- le **récit est prioritaire** : quand un message part, toute passe de fond en cours (mémoire auto ou
  manuelle, résumé de partie) est **annulée** — sans repli Gemini — et la mémoire auto sera retentée
  au tour suivant (le compteur de la dernière mise à jour n'a pas bougé) ; une passe manuelle
  (« Rafraîchir ») affiche un message d'information ;
- une passe de fond **attend en file** la fin du récit en cours avant de partir ;
- deux serveurs différents ont des files indépendantes ; xAI (cloud) n'est pas mis en file ;
- Réglages ▸ IA locale : un avertissement s'affiche si le modèle de mémoire diffère du modèle du récit
  (le serveur doit décharger l'un pour charger l'autre) ; le plus sûr est le même modèle pour les deux.

